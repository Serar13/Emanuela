export const PASSWORD_RESET_URL = 'https://laborator-emanuela.web.app/resetare-parola';

export const PASSWORD_RESET_ACTION_SETTINGS = {
  url: PASSWORD_RESET_URL,
  handleCodeInApp: true,
  iOS: { bundleId: 'ro.laboratoremanuela.app' },
  android: {
    packageName: 'ro.laboratoremanuela.app',
    installApp: false,
  },
  linkDomain: 'laborator-emanuela.web.app',
};

const NESTED_LINK_KEYS = ['link', 'continueUrl', 'deep_link_id'];

export function extractPasswordResetRequest(rawUrl, depth = 0) {
  if (!rawUrl || depth > 2) return null;

  try {
    const url = new URL(rawUrl);
    const mode = url.searchParams.get('mode');
    const oobCode = url.searchParams.get('oobCode');

    if (mode === 'resetPassword' && oobCode) return { mode, oobCode };

    for (const key of NESTED_LINK_KEYS) {
      const request = extractPasswordResetRequest(url.searchParams.get(key), depth + 1);
      if (request) return request;
    }
  } catch {
    return null;
  }

  return null;
}

export function validateNewPassword(password) {
  if (password.length < 10) return 'Parola trebuie să aibă cel puțin 10 caractere.';
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password)) {
    return 'Folosește cel puțin o literă mică și una mare.';
  }
  if (!/\d/.test(password)) return 'Adaugă cel puțin o cifră.';
  return '';
}
