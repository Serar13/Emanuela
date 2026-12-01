// Stocare falsă: încărcările reușesc, pozele sunt un chenar gol.
const PLACEHOLDER =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="400"><rect width="300" height="400" fill="#E5E7EB"/><circle cx="150" cy="150" r="60" fill="#9CA3AF"/><rect x="60" y="240" width="180" height="120" rx="60" fill="#9CA3AF"/></svg>');
export const getStorage = () => ({});
export const ref = (storage, path) => ({ fullPath: path });
export const uploadBytes = async (r) => ({ ref: r });
export const getDownloadURL = async () => PLACEHOLDER;
