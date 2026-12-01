import * as Crypto from 'expo-crypto';

const QR_PREFIX = 'emanuela://pickup/';

export async function createPickupCredentials() {
  const bytes = await Crypto.getRandomBytesAsync(4);
  const numericValue = bytes.reduce((value, byte) => ((value * 256) + byte) >>> 0, 0);
  return {
    pickupCode: String(numericValue % 1000000).padStart(6, '0'),
    verificationToken: Crypto.randomUUID()
  };
}

export function buildPickupQrPayload(orderId, verificationToken) {
  return `${QR_PREFIX}${encodeURIComponent(orderId)}?token=${encodeURIComponent(verificationToken)}`;
}

export function parsePickupQrPayload(value) {
  if (typeof value !== 'string' || !value.startsWith(QR_PREFIX)) return null;
  const payload = value.slice(QR_PREFIX.length);
  const [encodedOrderId, query = ''] = payload.split('?');
  const token = query
    .split('&')
    .map((part) => part.split('='))
    .find(([key]) => key === 'token')?.[1];

  if (!encodedOrderId || !token) return null;
  try {
    return {
      orderId: decodeURIComponent(encodedOrderId),
      verificationToken: decodeURIComponent(token)
    };
  } catch {
    return null;
  }
}
