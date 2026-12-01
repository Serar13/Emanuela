// Funcțiile de pe server, simulate: fiecare e un răspuns scris de mână
// (vezi `handlers` în world.js).
import { demoWorld } from './world.js';

export const getFunctions = () => ({});
export const httpsCallable = (fns, name) => async (data) => {
  const h = demoWorld.handlers[name];
  if (!h) {
    const err = new Error(`Funcția „${name}” nu e simulată în prototip.`);
    err.code = 'functions/unavailable';
    throw err;
  }
  await new Promise((r) => setTimeout(r, 350));
  return { data: await h(data) };
};
