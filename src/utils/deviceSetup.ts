export const FACILITY_DEVICE_PATH = '管理者メニュー／児発管メニュー → 職員・権限・端末管理 → 端末・アクセス';
export const SAME_BROWSER_NOTE = '登録したときと同じブラウザー・同じ開き方で使ってください。iPadのSafariとホーム画面のアイコンは、端末登録が別になることがあります。';

export function deviceLoginIssue(message: string) {
  // These are exact strings returned by the existing staff login handler
  // after verifying the password. Do not infer approval status from a generic error.
  if (message === 'この端末は管理者または児発管の承認待ちです。承認後にもう一度ログインしてください。') return 'pending';
  if (message === 'この端末の利用許可は取り消されています。') return 'revoked';
  if (message === 'この個人端末は別の職員に登録されています。管理者へ確認してください。') return 'different_owner';
  return null;
}

export function isFacilitySetupManager(role: string) {
  return role === 'admin' || role === 'manager';
}
