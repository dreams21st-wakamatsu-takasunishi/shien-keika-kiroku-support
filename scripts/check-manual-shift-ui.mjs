// Manual shift UI and the real client mutations; only fixture data reaches the mock API.
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const cli = args[args.indexOf('--cli') + 1];
if (!args.includes('--cli') || !cli) throw Error('--cli required');
const url = 'http://127.0.0.1:3014/tests/fixtures/manual-shifts.html';
const session = 'manual-shifts-' + Date.now();
function command(...parts) {
  const run = spawnSync(process.execPath, [resolve(cli), '-s=' + session, ...parts], { encoding: 'utf8', timeout: 120000 });
  if (run.status !== 0 || run.stdout.includes('### Error')) throw Error(run.stdout + run.stderr);
  return run.stdout;
}

async function check(page, url) {
  page.setDefaultTimeout(10000);
  let checks = 0, writes = 0, race = false;
  const org = '11111111-1111-4111-8111-111111111111', date = '2026-12-08', stamp = '2026-12-07T01:00:00Z';
  const assert = (value, why) => { if (!value) throw Error(why); checks++; };
  const rows = new Map([
    ['shift-a', { id:'shift-a', organization_id:org, recorder_profile_id:'staff-a', work_date:date, status:'勤務予定', scheduled_start_time:'09:00', scheduled_end_time:'18:00', scheduled_break_minutes:45, break_periods:[], updated_at:stamp, created_at:stamp }],
    ['hidden-shift', { id:'hidden-shift', organization_id:org, recorder_profile_id:'staff-b', work_date:'2026-12-11', status:'勤務予定', updated_at:stamp }],
  ]);
  const external = [], pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.addInitScript(() => {
    window.__confirmShiftDeletion = false;
    window.confirm = (message) => {
      window.__shiftDeletionPrompt = message;
      return window.__confirmShiftDeletion;
    };
  });
  await page.context().route('**/*', route => {
    const request = route.request(), target = new URL(request.url());
    if (target.origin === new URL(url).origin) return route.continue();
    if (target.pathname !== '/rest/v1/attendance_records') { external.push(target.pathname); return route.abort(); }
    if (request.method() === 'OPTIONS') return route.fulfill({ status:204, headers:{
      'access-control-allow-origin':'*', 'access-control-allow-headers':'*', 'access-control-allow-methods':'POST,PATCH,DELETE,OPTIONS',
    } });
    const body = request.method() === 'DELETE' ? null : request.postDataJSON();
    if (request.method() === 'POST') {
      assert(!target.searchParams.has('on_conflict') && !/resolution=merge-duplicates/.test(request.headers().prefer || ''), 'new shifts must be insert-only');
      assert(body.organization_id === org && !('clock_in_at' in body), 'insert retains org scope and cannot add punches');
      if ([...rows.values()].some(row => row.recorder_profile_id === body.recorder_profile_id && row.work_date === body.work_date)) {
        return route.fulfill({ status:409, json:{ code:'23505', message:'Synthetic duplicate' } });
      }
      writes++;
      const row = { ...body, break_periods:[], created_at:stamp, updated_at:stamp };
      rows.set(row.id, row);
      return route.fulfill({ status:201, json:row });
    }
    const filter = target.searchParams, id = filter.get('id')?.slice(3), row = rows.get(id);
    assert(filter.get('organization_id') === 'eq.' + org && filter.has('updated_at') && filter.has('work_date') && filter.has('recorder_profile_id'), 'mutations scoped to a dated staff row and expected revision');
    assert(filter.get('clock_in_at') === 'is.null' && filter.get('clock_out_at') === 'is.null'
      && filter.get('confirmed_break_minutes') === 'is.null' && filter.get('break_periods') === 'eq.[]'
      && filter.get('status') === 'not.in.(出勤中,休憩中,退勤済み)', 'atomic mutation requires no actual attendance');
    if (race && request.method() === 'DELETE') {
      row.clock_in_at = '2026-12-08T01:00:00Z';
      row.updated_at = '2026-12-08T01:00:00Z';
      return route.fulfill({ json:null });
    }
    if (!row || filter.get('updated_at') !== 'eq.' + row.updated_at || row.clock_in_at) return route.fulfill({json:null});
    writes++;
    if (request.method() === 'DELETE') { rows.delete(id); return route.fulfill({json:{ id }}); }
    assert(!('clock_in_at' in body) && !('device_id' in body) && !('work_date' in body), 'editing sends only schedule fields');
    Object.assign(row, body, { updated_at:'2026-12-07T01:02:00Z' });
    return route.fulfill({ json:row });
  });

  const button = (name) => page.getByRole('button', { name, exact:true });
  const modal = (name) => page.getByRole('dialog', { name, exact:true });
  const cell = (person, day, state) => button(person + ' ' + day + '：' + state);
  await page.goto(url);
  await button('シフトを手動追加').click();
  const add = modal('シフトを手動追加');
  await add.getByRole('combobox',{name:'職員',exact:true}).selectOption('staff-a');
  await add.getByText(/すでにシフトがあります/).waitFor();
  assert(await add.getByRole('button',{name:'シフトを登録',exact:true}).isDisabled() && writes === 0, 'known duplicate cannot be submitted');
  await add.getByRole('button',{name:'既存のシフトを開く',exact:true}).click();
  const edit = modal('シフトを編集');
  await edit.getByRole('button',{name:'閉じる',exact:true}).click();

  await cell('架空職員A', date, 'シフトを編集').click();
  assert(await edit.getByText('この日のシフト希望を確認（申請中）').isVisible(), 'the registered cell opens edit without hiding the linked request');
  await edit.getByLabel('開始時刻',{exact:true}).fill('10:15');
  await edit.getByLabel('終了時刻',{exact:true}).fill('10:00');
  await edit.getByRole('button',{name:'変更を保存',exact:true}).click();
  await edit.getByRole('alert').filter({hasText:'終了時刻は開始時刻より後'}).waitFor();
  assert(writes === 0, 'invalid time change never reaches storage');
  await edit.getByLabel('終了時刻',{exact:true}).fill('18:00');
  await edit.getByLabel('備考',{exact:true}).fill('架空の編集メモ');
  await edit.getByRole('button',{name:'変更を保存',exact:true}).click();
  await page.getByRole('status').filter({hasText:'シフトを更新しました'}).waitFor();
  assert(rows.get('shift-a').scheduled_start_time === '10:15' && rows.get('shift-a').note === '架空の編集メモ', 'edit updates only the selected schedule');

  await cell('架空職員B', date, '打刻済みのシフトを確認').click();
  const locked = modal('打刻済みのシフトを確認');
  await locked.getByText(/打刻済みのため閲覧のみ/).waitFor();
  assert(!(await locked.getByRole('button',{name:/変更を保存|シフトを削除/}).count()), 'locked shift has no mutation buttons');
  await locked.getByRole('button',{name:'閉じる',exact:true}).click();

  await page.setViewportSize({width:390,height:844});
  await button('シフトを手動追加').click();
  await add.getByRole('combobox',{name:'職員',exact:true}).selectOption('staff-b');
  await add.getByLabel('勤務日',{exact:true}).fill('2026-12-11');
  await add.getByLabel('開始時刻',{exact:true}).fill('11:00');
  await add.getByLabel('終了時刻',{exact:true}).fill('15:00');
  await add.getByRole('button',{name:'シフトを登録',exact:true}).click();
  await add.getByRole('alert').filter({hasText:'すでに勤務予定があります'}).waitFor();
  assert(writes === 1 && rows.get('hidden-shift').scheduled_start_time === undefined, 'server duplicate stays unchanged even if not loaded');
  await add.getByLabel('勤務日',{exact:true}).fill('2026-12-09');
  await add.getByLabel('休憩（分）',{exact:true}).fill('15');
  await add.getByRole('button',{name:'シフトを登録',exact:true}).click();
  await page.getByRole('status').filter({hasText:'シフトを追加しました'}).waitFor();
  const created = [...rows.values()].find(row=>row.work_date==='2026-12-09');
  assert(created?.scheduled_start_time==='11:00' && created?.scheduled_break_minutes===15, 'free schedule saved, with entered times and break');
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth), 'mobile width remains contained');
  await button('週別').click();
  await cell('架空職員B','2026-12-09','シフトを編集').click();
  assert(await edit.getByLabel('開始時刻',{exact:true}).inputValue()==='11:00', 'week view opens the new scheduled entry');
  await edit.getByRole('button',{name:'シフトを削除',exact:true}).click();
  assert(rows.has(created.id) && await page.evaluate(()=>window.__shiftDeletionPrompt.includes('勤務予定のみ削除')), 'cancel keeps the shift and the prompt explains what is deleted');
  await page.evaluate(()=>{window.__confirmShiftDeletion=true;});
  await edit.getByRole('button',{name:'シフトを削除',exact:true}).click();
  await page.getByRole('status').filter({hasText:'勤務予定を削除しました'}).waitFor();
  assert(!rows.has(created.id), 'confirmed delete removes exactly the chosen shift');

  await cell('架空職員A', date, 'シフトを編集').click();
  race = true;
  await edit.getByRole('button',{name:'シフトを削除',exact:true}).click();
  await edit.getByRole('alert').filter({hasText:'打刻済みになりました'}).waitFor();
  assert(rows.get('shift-a').clock_in_at && writes === 3, 'a race with a punch cannot delete the shift');
  assert(!external.length && !pageErrors.length, 'no production access or uncaught errors');
  return { passed: true, checks, productionAccess: false };
}

try {
  command('open',url);
  command('snapshot');
  const result = command('run-code','async(page)=>await (' + check.toString() + ')(page,' + JSON.stringify(url) + ')');
  const match = result.match(/### Result\s+([\s\S]*?)\s+### Ran/);
  if (!match || !JSON.parse(match[1]).passed) throw Error(result);
  console.log(match[1]);
} finally { command('close'); }
