import { Platform } from 'react-native';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { collection, doc, getDocs, query, serverTimestamp, setDoc, where, addDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { COLLECTIONS } from './collections';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true
  })
});

const getProjectId = () => Constants.expoConfig?.extra?.eas?.projectId || Constants.easConfig?.projectId || null;

export async function registerForPushNotifications(userId) {
  if (!Device.isDevice) return { ok: false, reason: 'Push-ul necesită un telefon fizic.' };

  const current = await Notifications.getPermissionsAsync();
  let status = current.status;
  if (status !== 'granted') {
    status = (await Notifications.requestPermissionsAsync()).status;
  }
  if (status !== 'granted') return { ok: false, reason: 'Permisiunea pentru notificări nu a fost acordată.' };

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('orders', {
      name: 'Comenzi Emanuela',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 150, 250],
      lightColor: '#E92D79'
    });
  }

  const projectId = getProjectId();
  if (!projectId) {
    return { ok: false, reason: 'Proiectul EAS trebuie conectat înainte de activarea push-ului extern.' };
  }

  const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  const tokenId = token.replace(/[^a-zA-Z0-9_-]/g, '_');
  await setDoc(doc(db, COLLECTIONS.PUSH_TOKENS, tokenId), {
    token,
    userId: userId || null,
    platform: Platform.OS,
    active: true,
    updatedAt: serverTimestamp()
  }, { merge: true });

  return { ok: true, token };
}

async function fetchTargetTokens(targetUserId = null) {
  const ref = targetUserId
    ? query(collection(db, COLLECTIONS.PUSH_TOKENS), where('userId', '==', targetUserId))
    : collection(db, COLLECTIONS.PUSH_TOKENS);
  const snapshot = await getDocs(ref);
  return [...new Set(snapshot.docs
    .map((item) => item.data()?.token)
    .filter((token) => typeof token === 'string' && token.startsWith('ExponentPushToken')))];
}

export async function sendAdminPush({ title, body, category = 'general', targetScreen = 'Offers', sentBy, targetUserId = null }) {
  if (!title?.trim() || !body?.trim()) throw new Error('Titlul și mesajul sunt obligatorii.');
  const tokens = await fetchTargetTokens(targetUserId);
  const chunks = [];
  for (let index = 0; index < tokens.length; index += 100) chunks.push(tokens.slice(index, index + 100));

  const receipts = [];
  for (const chunk of chunks) {
    const response = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify(chunk.map((to) => ({
        to,
        sound: 'default',
        channelId: 'orders',
        title: title.trim(),
        body: body.trim(),
        data: { screen: targetScreen, category }
      })))
    });
    if (!response.ok) throw new Error(`Expo Push a răspuns cu ${response.status}.`);
    receipts.push(await response.json());
  }

  const notification = await addDoc(collection(db, COLLECTIONS.NOTIFICATIONS), {
    title: title.trim(),
    body: body.trim(),
    category,
    targetScreen,
    target: targetUserId ? 'user' : 'all',
    userId: targetUserId,
    sentBy: sentBy || 'Mobile admin',
    recipientsCount: tokens.length,
    expoResult: JSON.stringify(receipts),
    status: tokens.length ? 'sent' : 'no_tokens',
    createdAt: serverTimestamp()
  });

  return { id: notification.id, recipientsCount: tokens.length };
}
