// Messages for a failed Discord login. The backend sends the user to /login?auth=<result>,
// with <result> from a fixed list (backend/src/utils/auth-redirect.ts).
export interface LoginMessage { en: string; ar: string; }

export const GENERAL_LOGIN_ERROR: LoginMessage = { en: 'Login failed, please try again.', ar: 'فشل تسجيل الدخول، يرجى المحاولة مرة أخرى.' };

const LOGIN_MESSAGES = new Map<string, LoginMessage>([
  ['discord_denied', { en: 'You cancelled the Discord login.', ar: 'لقد ألغيت تسجيل الدخول عبر ديسكورد.' }],
  ['discord_failed', { en: 'Discord login failed. Please try again.', ar: 'فشل تسجيل الدخول عبر ديسكورد. يرجى المحاولة مرة أخرى.' }],
  ['invalid_state', { en: 'Your login link expired. Please start again.', ar: 'انتهت صلاحية رابط تسجيل الدخول. يرجى البدء من جديد.' }],
  ['invalid_issuer', { en: 'Your login link expired. Please start again.', ar: 'انتهت صلاحية رابط تسجيل الدخول. يرجى البدء من جديد.' }],
  ['account_inactive', { en: 'This account cannot log in. Contact staff if you think this is a mistake.', ar: 'لا يمكن لهذا الحساب تسجيل الدخول. تواصل مع الإدارة إذا كنت تعتقد أن هذا خطأ.' }],
  ['too_many_attempts', { en: 'Too many attempts. Wait a few minutes and try again.', ar: 'محاولات كثيرة جدًا. انتظر بضع دقائق ثم حاول مرة أخرى.' }]
]);

// Only a known value has its own message; anything else gets the general one.
// The raw value from the URL is never shown.
export function loginMessageFor(result: string): LoginMessage {
  return LOGIN_MESSAGES.get(result) ?? GENERAL_LOGIN_ERROR;
}
