import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deviceLoginIssue, isFacilitySetupManager } from './deviceSetup';

test('guides only a known device approval state, not a generic login failure', () => {
  assert.equal(deviceLoginIssue('この端末は管理者または児発管の承認待ちです。承認後にもう一度ログインしてください。'), 'pending');
  assert.equal(deviceLoginIssue('この端末の利用許可は取り消されています。'), 'revoked');
  assert.equal(deviceLoginIssue('この個人端末は別の職員に登録されています。管理者へ確認してください。'), 'different_owner');
  assert.equal(deviceLoginIssue('ログインID・パスワード・事業所設定と端末承認を確認してください。'), null);
  assert.equal(deviceLoginIssue('この端末は管理者の承認待ちと表示された'), null);
});

test('only the existing kiosk registration roles see the setup form', () => {
  assert.equal(isFacilitySetupManager('admin'), true);
  assert.equal(isFacilitySetupManager('manager'), true);
  for (const role of ['staff', 'classroom_manager', '']) assert.equal(isFacilitySetupManager(role), false);
});
