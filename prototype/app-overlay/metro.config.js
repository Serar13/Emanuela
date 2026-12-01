// Doar pentru prototip: aplicația mobilă reală, dar Firebase-ul e cel fals din
// fakes/ (nimic nu ajunge în proiectul de producție emanuela-da572).
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.resolver.useWatchman = false;

const FAKES = {
  'firebase/app': 'firebase-app.js',
  'firebase/auth': 'firebase-auth.js',
  'firebase/firestore': 'firebase-firestore.js',
  'firebase/functions': 'firebase-functions.js',
  'firebase/storage': 'firebase-storage.js',
  'expo-camera': 'expo-camera.js',
};
const upstream = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, name, platform) => {
  // Alert din react-native-web nu face nimic pe web: în prototip arată un dialog.
  const isAlert = /react-native-web\/dist\/(cjs\/)?exports\/Alert(\/index(\.js)?)?$/.test(name)
    || (/exports[\/]Alert(\/index(\.js)?)?$/.test(name) && /react-native-web/.test(context.originModulePath));
  if (isAlert) {
    return { type: 'sourceFile', filePath: path.join(__dirname, 'demo-fakes', 'Alert.js') };
  }
  if (FAKES[name] && !/demo-fakes/.test(context.originModulePath)) return { type: 'sourceFile', filePath: path.join(__dirname, 'demo-fakes', FAKES[name]) };
  if (name === 'firebase' || name.startsWith('firebase/') || name.startsWith('@firebase/')) {
    throw new Error(`Prototip: importul ${name} ar ajunge la Firebase-ul real`);
  }
  return upstream ? upstream(context, name, platform) : context.resolveRequest(context, name, platform);
};
module.exports = config;
