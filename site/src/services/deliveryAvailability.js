export const DEFAULT_ORDER_SETTINGS = {
  deliveryEnabled: true,
  deliveryCutoffTime: '12:00',
  deliveryTimezone: 'Europe/Bucharest',
  deliveryFee: 15,
  freeDeliveryThreshold: 250,
  deliveryClosedMessage: 'Comenzile cu livrare la domiciliu se preiau zilnic până la ora 12:00. Poți comanda în continuare cu ridicare din locație.'
};

function getTimeParts(date, timeZone) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(date);
  return Object.fromEntries(parts.map((part) => [part.type, part.value]));
}

export function getDeliveryAvailability(settings = DEFAULT_ORDER_SETTINGS, now = new Date()) {
  const config = { ...DEFAULT_ORDER_SETTINGS, ...settings };
  const cutoffMatch = /^(\d{2}):(\d{2})$/.exec(config.deliveryCutoffTime || '12:00');
  const cutoffMinutes = cutoffMatch
    ? Number(cutoffMatch[1]) * 60 + Number(cutoffMatch[2])
    : 12 * 60;
  const parts = getTimeParts(now, config.deliveryTimezone || 'Europe/Bucharest');
  const currentMinutes = Number(parts.hour) * 60 + Number(parts.minute);
  const isAvailable = config.deliveryEnabled !== false && currentMinutes < cutoffMinutes;

  return {
    isAvailable,
    cutoffTime: config.deliveryCutoffTime,
    message: config.deliveryClosedMessage,
    reason: config.deliveryEnabled === false ? 'manual' : 'cutoff'
  };
}
