const DEVICE_TOKEN_KEY = 'support-access-device-token-v1';
export const DEVICE_STORAGE_UNAVAILABLE = 'このブラウザーに端末情報を保存できません。通常のブラウザーでサイトデータの保存が許可されているか確認してください。既存の下書きや端末登録を失うことがあるため、サイトデータはすぐに消去しないでください。';

function createDeviceToken() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes).map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function getAccessDeviceToken() {
  try {
    const saved = localStorage.getItem(DEVICE_TOKEN_KEY);
    if (saved && /^[a-f0-9]{64}$/i.test(saved)) return saved;
    const token = createDeviceToken();
    localStorage.setItem(DEVICE_TOKEN_KEY, token);
    return token;
  } catch {
    throw new Error(DEVICE_STORAGE_UNAVAILABLE);
  }
}

export function getAccessDeviceLabel() {
  const userAgent = navigator.userAgent;
  const platform = /iPad/i.test(userAgent) || (/Macintosh/i.test(userAgent) && navigator.maxTouchPoints > 1)
    ? 'iPad'
    : /iPhone/i.test(userAgent)
      ? 'iPhone'
      : /Android/i.test(userAgent)
        ? 'Android端末'
        : /Windows/i.test(userAgent)
          ? 'Windows PC'
          : /Macintosh|Mac OS/i.test(userAgent)
            ? 'Mac'
            : 'ブラウザー端末';
  const browser = /Edg\//i.test(userAgent)
    ? 'Edge'
    : /Chrome\//i.test(userAgent)
      ? 'Chrome'
      : /Safari\//i.test(userAgent)
        ? 'Safari'
        : 'ブラウザー';
  const deviceSuffix = getAccessDeviceToken().slice(-6).toUpperCase();
  return `${platform}・${browser}（${deviceSuffix}）`;
}

export function getAccessDevicePlatform() {
  return navigator.userAgent.slice(0, 500);
}
