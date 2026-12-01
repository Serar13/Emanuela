// Autentificare falsă: contul rolului ales e deja logat; nimic nu iese din browser.
import { demoWorld } from './world.js';

const listeners = new Set();
const emit = () => listeners.forEach((cb) => cb(demoWorld.auth.currentUser));

export const getAuth = () => demoWorld.auth;
export const initializeAuth = () => demoWorld.auth;
export const getReactNativePersistence = () => ({});
export const browserLocalPersistence = {};
export const setPersistence = async () => {};

export function onAuthStateChanged(auth, cb) {
  listeners.add(cb);
  Promise.resolve().then(() => cb(demoWorld.auth.currentUser));
  return () => listeners.delete(cb);
}

const signInAs = (email) => {
  const p = Object.values(demoWorld.people).find((x) => x.email === email) || demoWorld.people.client;
  demoWorld.auth.currentUser = { uid: p.uid, email: p.email, displayName: p.name, getIdToken: async () => 'demo-token' };
  emit();
  return { user: demoWorld.auth.currentUser };
};

export const signInWithEmailAndPassword = async (auth, email) => signInAs(email);
export const createUserWithEmailAndPassword = async (auth, email) => {
  demoWorld.auth.currentUser = { uid: `demo-new-${Date.now()}`, email, displayName: null, getIdToken: async () => 'demo-token' };
  emit();
  return { user: demoWorld.auth.currentUser };
};
export const updateProfile = async (user, patch) => { Object.assign(user, patch); };
export const sendPasswordResetEmail = async () => {};
export const signInWithPopup = async () => signInAs(demoWorld.people.client.email);
export const signInWithCredential = signInWithPopup;
export async function signOut() {
  demoWorld.auth.currentUser = null;
  emit();
}
export class GoogleAuthProvider { static credential() { return {}; } }
export class FacebookAuthProvider { static credential() { return {}; } }
export class OAuthProvider { constructor() {} credential() { return {}; } }
export const verifyPasswordResetCode = async () => demoWorld.people.client.email;
export const confirmPasswordReset = async () => {};
export const EmailAuthProvider = { credential: () => ({}) };
export const reauthenticateWithCredential = async () => {};
export const updatePassword = async () => {};
