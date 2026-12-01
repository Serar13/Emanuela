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

export function validateNewPassword(password) {
  if (password.length < 10) return 'Parola trebuie să aibă cel puțin 10 caractere.';
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password)) {
    return 'Folosește cel puțin o literă mică și una mare.';
  }
  if (!/\d/.test(password)) return 'Adaugă cel puțin o cifră.';
  return '';
}
