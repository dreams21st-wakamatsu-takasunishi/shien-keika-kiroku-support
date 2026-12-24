import assert from 'node:assert/strict';
import test from 'node:test';
import { STANDARD_HOLIDAY_TEMPLATE } from '../data/holidayTemplate';
import { mealDetailsHelpText, MEAL_DETAILS_HELP, readMealPortion, updateMealDetails } from './mealDetails';

test('lunch accepts an amount and optional note without creating a duration', () => {
  for (const portion of ['完食', '食べていない']) {
    const result = updateMealDetails({ value: '' }, portion, '食事中の様子');
    assert.deepEqual(result, { value: `食事量：${portion}`, note: '食事中の様子', nestedDetails: { portion } });
    assert.equal(readMealPortion(result), portion);
  }
  assert.equal(readMealPortion(updateMealDetails({ value: '' }, '', '食事中の様子')), '');
});

test('editing a legacy lunch answer preserves the recorded duration and memo', () => {
  const legacy = { value: '食事時間：25分／食事量：完食', note: '旧備考', nestedDetails: { minutes: '25', portion: '完食' } };
  assert.equal(updateMealDetails(legacy, '完食', '追記').value, legacy.value);
  assert.deepEqual(updateMealDetails(legacy, '半量食べた'), {
    value: '食事時間：25分／食事量：半量食べた', note: '旧備考', nestedDetails: { minutes: '25', portion: '半量食べた' },
  });
  assert.equal(legacy.nestedDetails.portion, '完食');
  assert.equal(readMealPortion({ value: legacy.value }), '完食');
});

test('default lunch help no longer asks for a duration and custom help is preserved', () => {
  const field = STANDARD_HOLIDAY_TEMPLATE.sections.find(section => section.id === 'lunch')?.fields[0];
  assert.equal(field?.helpText, MEAL_DETAILS_HELP);
  assert.equal(mealDetailsHelpText('食事にかかった時間と食べた量を選び、必要に応じて様子を入力してください。「食べていない」の場合、時間入力は不要です。'), MEAL_DETAILS_HELP);
  assert.equal(mealDetailsHelpText('必要だった声掛けを記録してください。'), '必要だった声掛けを記録してください。');
});
