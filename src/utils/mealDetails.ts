import type { SectionFieldAnswer } from '../types';

export const MEAL_DETAILS_HELP = '食べた量を選び、必要に応じて食事中の様子を入力してください。';

export function mealDetailsHelpText(helpText?: string) {
  const oldDefault = '食事にかかった時間と食べた量を選び、必要に応じて様子を入力してください。';
  return !helpText?.trim() || helpText.trim() === oldDefault
    || helpText.trim() === `${oldDefault}「食べていない」の場合、時間入力は不要です。` ? MEAL_DETAILS_HELP : helpText;
}

const mealPortionPrefix = /^食事量\s*[：:]/;

export function readMealPortion(answer?: SectionFieldAnswer) {
  const portion = answer?.nestedDetails?.portion;
  if (typeof portion === 'string' && portion.trim()) return portion.trim();
  const savedPortion = answer?.value.split('／').find(part => mealPortionPrefix.test(part.trim()));
  return savedPortion?.trim().replace(mealPortionPrefix, '').trim() ?? '';
}

export function updateMealDetails(answer: SectionFieldAnswer, portion: string, note = answer.note || ''): SectionFieldAnswer {
  // A previously entered duration is historical data, not part of the current input.
  const previousParts = answer.value.split('／').filter(part => part.trim() && !mealPortionPrefix.test(part.trim()));
  return {
    ...answer,
    value: portion === readMealPortion(answer) ? answer.value : [...previousParts, portion && `食事量：${portion}`].filter(Boolean).join('／'),
    note,
    nestedDetails: { ...answer.nestedDetails, portion },
  };
}
