const { onDocumentCreated, onDocumentUpdated } = require("firebase-functions/v2/firestore");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { setGlobalOptions } = require("firebase-functions/v2");
const admin = require("firebase-admin");
// Import modular: același FieldValue ca admin.firestore.FieldValue, dar funcționează
// și în emulatorul de Functions (care împachetează admin.firestore și pierde câmpurile statice).
const { FieldValue } = require("firebase-admin/firestore");

admin.initializeApp();
setGlobalOptions({ region: "europe-west1" });

const db = admin.firestore();
const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
const TIMEZONE = "Europe/Bucharest";

const COLLECTIONS = {
  USERS: "users",
  ORDERS: "orders",
  PROMOTIONS: "promotions",
  SITE_CONTENT: "siteContent",
  NOTIFICATIONS: "notifications",
  SCHEDULED_PUSHES: "scheduledPushes",
  PUSH_TOKENS: "pushTokens",
  LOYALTY_TRANSACTIONS: "loyaltyTransactions"
};

function getBucharestNow() {
  const now = new Date();
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    weekday: "short"
  }).formatToParts(now);

  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const weekdayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const hours = Number(map.hour) % 24;
  const minutes = Number(map.minute);

  return {
    raw: now,
    dateKey: `${map.year}-${map.month}-${map.day}`,
    dayOfWeek: weekdayMap[map.weekday] ?? now.getDay(),
    hours,
    minutes,
    totalMinutes: hours * 60 + minutes
  };
}

function getTomorrowBucharestKey() {
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(tomorrow);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

function parseTimeToMinutes(value) {
  if (!value || !/^\d{2}:\d{2}$/.test(String(value).trim())) return null;
  const [h, m] = String(value).trim().split(":").map(Number);
  return h * 60 + m;
}

function toDate(value) {
  if (!value) return null;
  if (typeof value.toDate === "function") return value.toDate();
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

function normalizeText(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/**
 * Resolves eligible Expo push tokens based on smart segmentation rules:
 * - segmentType: 'all' | 'city' | 'inactive_30d' | 'active_customers' | 'role' | 'user'
 */
async function resolveSegmentedTokens({
  segmentType = "all",
  segmentCity = "",
  segmentRole = "",
  targetUserId = null,
  inactiveDays = 30
} = {}) {
  // Un singur client (status comandă, recompensă de fidelitate): citim doar tokenurile
  // lui și profilul lui, nu toată colecția users. La 10.000 de conturi, varianta veche
  // citea 10.000+ documente la fiecare „în preparare”/„gata” (~300 ms și cost pe citiri).
  if (segmentType === "user") {
    if (!targetUserId) return []; // fără destinatar nu trimitem nimănui (nu „tuturor”)
    const [ownTokens, userDoc] = await Promise.all([
      db.collection(COLLECTIONS.PUSH_TOKENS).where("userId", "==", targetUserId).get(),
      db.collection(COLLECTIONS.USERS).doc(targetUserId).get()
    ]);
    const records = ownTokens.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((d) => d.active !== false && typeof d.token === "string" && d.token.startsWith("ExponentPushToken"));
    const legacy = userDoc.exists ? userDoc.get("pushToken") : null;
    if (typeof legacy === "string" && legacy.startsWith("ExponentPushToken") && !records.some((r) => r.token === legacy)) {
      records.push({ id: null, token: legacy, userId: targetUserId });
    }
    return records;
  }

  const tokenSnap = await db.collection(COLLECTIONS.PUSH_TOKENS).where("active", "!=", false).get();
  const tokenDocs = tokenSnap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((d) => typeof d.token === "string" && d.token.startsWith("ExponentPushToken"));

  // Also include legacy pushToken stored directly on user docs
  const userSnap = await db.collection(COLLECTIONS.USERS).get();
  const usersById = new Map();
  const allTokenRecords = [...tokenDocs];
  const seenTokens = new Set(tokenDocs.map((d) => d.token));

  userSnap.docs.forEach((docSnap) => {
    const data = docSnap.data() || {};
    usersById.set(docSnap.id, { id: docSnap.id, ...data });
    if (typeof data.pushToken === "string" && data.pushToken.startsWith("ExponentPushToken") && !seenTokens.has(data.pushToken)) {
      seenTokens.add(data.pushToken);
      allTokenRecords.push({ id: null, token: data.pushToken, userId: docSnap.id });
    }
  });

  if (segmentType === "all") {
    return allTokenRecords;
  }

  if (segmentType === "role" && segmentRole) {
    return allTokenRecords.filter((r) => {
      const u = r.userId ? usersById.get(r.userId) : null;
      return (u?.role || "customer") === segmentRole;
    });
  }

  if (segmentType === "city" && segmentCity) {
    const needle = normalizeText(segmentCity);
    return allTokenRecords.filter((r) => {
      const u = r.userId ? usersById.get(r.userId) : null;
      const city = normalizeText(u?.city || u?.preferredLocation || u?.address || "");
      return city.includes(needle);
    });
  }

  if (segmentType === "inactive_30d" || segmentType === "active_customers") {
    const cutoffMs = Date.now() - Math.max(1, Number(inactiveDays) || 30) * 24 * 60 * 60 * 1000;
    const ordersSnap = await db.collection(COLLECTIONS.ORDERS).get();
    const lastOrderByUser = new Map();

    ordersSnap.docs.forEach((docSnap) => {
      const data = docSnap.data() || {};
      if (!data.userId) return;
      const created = toDate(data.createdAt)?.getTime() || 0;
      const prev = lastOrderByUser.get(data.userId) || 0;
      if (created > prev) lastOrderByUser.set(data.userId, created);
    });

    return allTokenRecords.filter((r) => {
      if (!r.userId) return false;
      const lastOrderMs = lastOrderByUser.get(r.userId) || 0;
      if (segmentType === "active_customers") {
        return lastOrderMs >= cutoffMs;
      }
      // inactive_30d: users who ordered before OR never ordered recently
      return lastOrderMs > 0 && lastOrderMs < cutoffMs;
    });
  }

  return allTokenRecords;
}

/**
 * Dispatches messages in batches of 100 via Expo Push API and deactivates dead tokens.
 */
async function sendExpoPushBatch(tokenRecords, { title, body, data = {}, channelId = "orders" }) {
  if (!tokenRecords.length) {
    return { recipientsCount: 0, sentCount: 0, failedCount: 0, errors: [] };
  }

  const messages = tokenRecords.map((rec) => ({
    to: rec.token,
    sound: "default",
    channelId,
    title,
    body,
    data
  }));

  let sentCount = 0;
  let failedCount = 0;
  const errors = [];
  const invalidDocIds = [];

  for (let i = 0; i < messages.length; i += 100) {
    const chunkMessages = messages.slice(i, i + 100);
    const chunkRecords = tokenRecords.slice(i, i + 100);

    try {
      const response = await fetch(EXPO_PUSH_URL, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Accept-encoding": "gzip, deflate",
          "Content-Type": "application/json"
        },
        body: JSON.stringify(chunkMessages)
      });

      const payload = await response.json();
      const tickets = Array.isArray(payload?.data) ? payload.data : [];

      tickets.forEach((ticket, idx) => {
        if (ticket?.status === "ok") {
          sentCount += 1;
        } else {
          failedCount += 1;
          const errCode = ticket?.details?.error || ticket?.message || "unknown";
          errors.push(errCode);
          if (errCode === "DeviceNotRegistered" && chunkRecords[idx]?.id) {
            invalidDocIds.push(chunkRecords[idx].id);
          }
        }
      });
    } catch (err) {
      failedCount += chunkMessages.length;
      errors.push(err.message || "network_error");
    }
  }

  // Soft-deactivate invalid tokens so future batches stay fast
  if (invalidDocIds.length) {
    const batch = db.batch();
    invalidDocIds.forEach((docId) => {
      batch.set(db.collection(COLLECTIONS.PUSH_TOKENS).doc(docId), { active: false }, { merge: true });
    });
    await batch.commit().catch(() => {});
  }

  return {
    recipientsCount: tokenRecords.length,
    sentCount,
    failedCount,
    errors: errors.slice(0, 10)
  };
}

/**
 * 1. Immediate dispatch when WebAdmin queues a notification (status: 'queued').
 */
exports.dispatchQueuedNotification = onDocumentCreated(
  `${COLLECTIONS.NOTIFICATIONS}/{notificationId}`,
  async (event) => {
    const snap = event.data;
    if (!snap) return;
    const data = snap.data() || {};
    if (data.status !== "queued") return;

    const tokenRecords = await resolveSegmentedTokens({
      segmentType: data.segmentType || "all",
      segmentCity: data.segmentCity || "",
      segmentRole: data.segmentRole || "",
      targetUserId: data.targetUserId || null,
      inactiveDays: data.inactiveDays || 30
    });

    const result = await sendExpoPushBatch(tokenRecords, {
      title: data.title,
      body: data.body,
      data: {
        screen: data.targetScreen || "Offers",
        tab: data.targetTab || "",
        productId: data.targetProductId || "",
        categoryId: data.targetCategoryId || "",
        campaignId: data.targetCampaignId || "",
        category: data.category || "general"
      }
    });

    await snap.ref.update({
      status: result.failedCount > 0 && result.sentCount === 0 && result.recipientsCount > 0 ? "failed" : "sent",
      recipientsCount: result.recipientsCount,
      sentCount: result.sentCount,
      failedCount: result.failedCount,
      dispatchErrors: result.errors,
      dispatchedAt: FieldValue.serverTimestamp()
    });
  }
);

/**
 * 2. Scheduled & Recurring Campaign Push Runner (runs every 5 minutes in Europe/Bucharest).
 * Supports one-time schedules, recurring daily/weekly campaign schedules, and message rotation.
 */
exports.runScheduledPushes = onSchedule(
  { schedule: "every 5 minutes", timeZone: TIMEZONE },
  async () => {
    const nowInfo = getBucharestNow();
    const snap = await db.collection(COLLECTIONS.SCHEDULED_PUSHES).where("active", "==", true).get();
    if (snap.empty) return;

    for (const docSnap of snap.docs) {
      const job = docSnap.data() || {};
      const scheduleType = job.scheduleType || "once";
      let shouldRun = false;

      if (scheduleType === "once") {
        const scheduledAt = toDate(job.scheduledAt);
        if (scheduledAt && nowInfo.raw >= scheduledAt) {
          shouldRun = true;
        }
      } else if (scheduleType === "recurring") {
        const startsAt = toDate(job.startsAt);
        const endsAt = toDate(job.endsAt);
        if (startsAt && nowInfo.raw < startsAt) continue;
        if (endsAt && nowInfo.raw > endsAt) {
          await docSnap.ref.update({ active: false, status: "completed" });
          continue;
        }
        const days = Array.isArray(job.daysOfWeek) ? job.daysOfWeek.map(Number) : [];
        if (days.length && !days.includes(nowInfo.dayOfWeek)) continue;

        const targetMinutes = parseTimeToMinutes(job.sendTime);
        if (targetMinutes === null) continue;
        const diff = nowInfo.totalMinutes - targetMinutes;
        if (diff >= 0 && diff < 15 && job.lastRunDate !== nowInfo.dateKey) {
          shouldRun = true;
        }
      }

      if (!shouldRun) continue;

      const variants = Array.isArray(job.messages) && job.messages.length
        ? job.messages.filter((m) => m?.title && m?.body)
        : [{ title: job.title, body: job.body }];
      if (!variants.length) continue;

      const idx = Number(job.nextMessageIndex) || 0;
      const chosen = variants[idx % variants.length];

      const tokenRecords = await resolveSegmentedTokens({
        segmentType: job.segmentType || "all",
        segmentCity: job.segmentCity || "",
        segmentRole: job.segmentRole || "",
        inactiveDays: job.inactiveDays || 30
      });

      const result = await sendExpoPushBatch(tokenRecords, {
        title: chosen.title,
        body: chosen.body,
        data: {
          screen: job.targetScreen || "Offers",
          tab: job.targetTab || "",
          productId: job.targetProductId || "",
          categoryId: job.targetCategoryId || "",
          campaignId: job.targetCampaignId || "",
          category: job.category || "campaign"
        }
      });

      await db.collection(COLLECTIONS.NOTIFICATIONS).add({
        title: chosen.title,
        body: chosen.body,
        category: job.category || "campaign",
        targetScreen: job.targetScreen || "Offers",
        targetTab: job.targetTab || "",
        targetProductId: job.targetProductId || "",
        targetCampaignId: job.targetCampaignId || "",
        segmentType: job.segmentType || "all",
        segmentCity: job.segmentCity || "",
        sentBy: `Programat (${job.name || scheduleType})`,
        scheduledPushId: docSnap.id,
        recipientsCount: result.recipientsCount,
        sentCount: result.sentCount,
        failedCount: result.failedCount,
        status: "sent",
        createdAt: FieldValue.serverTimestamp(),
        dispatchedAt: FieldValue.serverTimestamp()
      });

      const updates = {
        lastRunDate: nowInfo.dateKey,
        lastRunAt: FieldValue.serverTimestamp(),
        nextMessageIndex: (idx + 1) % variants.length,
        totalRuns: FieldValue.increment(1)
      };
      if (scheduleType === "once") {
        updates.active = false;
        updates.status = "completed";
      }
      await docSnap.ref.update(updates);
    }
  }
);

/**
 * 3. Automatic Happy Hour Alert (fires 15 minutes before Happy Hour starts).
 */
exports.happyHourAutoAlert = onSchedule(
  { schedule: "every 15 minutes", timeZone: TIMEZONE },
  async () => {
    const nowInfo = getBucharestNow();
    const snap = await db
      .collection(COLLECTIONS.PROMOTIONS)
      .where("active", "==", true)
      .where("promotionKind", "==", "happy_hour")
      .get();

    if (snap.empty) return;

    for (const docSnap of snap.docs) {
      const promo = docSnap.data() || {};
      if (promo.autoPushEnabled === false) continue;
      if (promo.lastAutoAlertDate === nowInfo.dateKey) continue;

      const startsAt = toDate(promo.startsAt);
      const endsAt = toDate(promo.endsAt);
      if ((startsAt && nowInfo.raw < startsAt) || (endsAt && nowInfo.raw > endsAt)) continue;

      const days = Array.isArray(promo.activeDays) ? promo.activeDays.map(Number) : [];
      if (days.length && !days.includes(nowInfo.dayOfWeek)) continue;

      const startMinutes = parseTimeToMinutes(promo.dailyStartTime);
      if (startMinutes === null) continue;

      const minutesUntilStart = startMinutes - nowInfo.totalMinutes;
      if (minutesUntilStart < 0 || minutesUntilStart > 15) continue;

      const discountText = promo.discountType === "fixed"
        ? `-${promo.discountValue} RON`
        : `-${promo.discountValue}%`;

      const title = `⚡ Happy Hour începe la ${promo.dailyStartTime}!`;
      const body = `${promo.title || "Reduceri dulci"} (${discountText}) între ${promo.dailyStartTime} și ${promo.dailyEndTime}. Comandă rapid din aplicație!`;

      const tokenRecords = await resolveSegmentedTokens({ segmentType: "all" });
      const result = await sendExpoPushBatch(tokenRecords, {
        title,
        body,
        data: {
          screen: "Offers",
          tab: "happy",
          category: "happy_hour"
        }
      });

      await db.collection(COLLECTIONS.NOTIFICATIONS).add({
        title,
        body,
        category: "happy_hour",
        targetScreen: "Offers",
        targetTab: "happy",
        segmentType: "all",
        sentBy: "Auto · Happy Hour",
        recipientsCount: result.recipientsCount,
        sentCount: result.sentCount,
        failedCount: result.failedCount,
        status: "sent",
        createdAt: FieldValue.serverTimestamp(),
        dispatchedAt: FieldValue.serverTimestamp()
      });

      await docSnap.ref.update({ lastAutoAlertDate: nowInfo.dateKey });
    }
  }
);

/**
 * 4. Automatic Preorder Pickup Reminder (runs daily at 10:00 Europe/Bucharest for tomorrow's pickups).
 */
exports.preorderPickupReminder = onSchedule(
  { schedule: "every day 10:00", timeZone: TIMEZONE },
  async () => {
    const tomorrowKey = getTomorrowBucharestKey();
    const snap = await db
      .collection(COLLECTIONS.ORDERS)
      .where("scheduledPickupDate", "==", tomorrowKey)
      .get();

    if (snap.empty) return;

    for (const docSnap of snap.docs) {
      const order = docSnap.data() || {};
      if (!order.userId || order.pickupReminderSent === true) continue;
      if (["cancelled", "completed", "delivered"].includes(order.status)) continue;

      const tokenRecords = await resolveSegmentedTokens({
        segmentType: "user",
        targetUserId: order.userId
      });
      if (!tokenRecords.length) continue;

      const codePart = order.pickupCode ? ` Cod ridicare: ${order.pickupCode}.` : "";
      const locPart = order.locationName ? ` Locație: ${order.locationName}.` : "";
      const title = "🎂 Mâine ridici precomanda ta!";
      const body = `Nu uita de comanda ta de la Laborator Emanuela.${locPart}${codePart}`;

      await sendExpoPushBatch(tokenRecords, {
        title,
        body,
        data: {
          screen: "Profile",
          orderId: docSnap.id,
          category: "preorder_reminder"
        }
      });

      await docSnap.ref.update({
        pickupReminderSent: true,
        pickupReminderSentAt: FieldValue.serverTimestamp()
      });
    }
  }
);

/**
 * 5. Automatic Kitchen (KDS) Order Status Push + Automatic Loyalty / Sweet Passport Stamping.
 */
exports.onOrderStatusChanged = onDocumentUpdated(
  `${COLLECTIONS.ORDERS}/{orderId}`,
  async (event) => {
    const before = event.data?.before?.data();
    const after = event.data?.after?.data();
    if (!before || !after || !after.userId) return;
    if (before.status === after.status) return;

    // A. Auto-credit stamps (9 -> 10th free) & Sweet Passport when order is completed/delivered
    if (["completed", "delivered"].includes(after.status) && after.loyaltyProcessed !== true) {
      try {
        const userRef = db.collection(COLLECTIONS.USERS).doc(after.userId);
        const orderRef = event.data.after.ref;
        const passportSnap = await db.collection(COLLECTIONS.SITE_CONTENT).doc("sweetPassport").get();
        const passportCfg = passportSnap.exists ? (passportSnap.data() || {}) : {};
        const stampsForFree = Math.max(1, Number(passportCfg.stampsForFree) || 9);
        const requiredIds = Array.isArray(passportCfg.productIds) ? passportCfg.productIds : [];
        const earnedPoints = Math.max(0, Math.floor((Number(after.total) || 0) / 10));
        const orderProductIds = Array.isArray(after.items)
          ? after.items.map((it) => it?.productId || it?.id).filter(Boolean)
          : [];

        // Tranzacție: când același client are 2-3 comenzi închise în aceeași secundă
        // (sau casierul scanează QR-ul în paralel), citirea + scrierea profilului nu se
        // mai calcă una pe alta. Testul de 10.000 de clienți pierdea altfel ștampile.
        // Marcajul loyaltyProcessed e verificat ÎN tranzacție, ca un retry să nu dubleze.
        const outcome = await db.runTransaction(async (tx) => {
          const [orderSnap, userSnap] = await Promise.all([tx.get(orderRef), tx.get(userRef)]);
          if (!orderSnap.exists || orderSnap.get("loyaltyProcessed") === true || !userSnap.exists) return null;
          const userData = userSnap.data() || {};

          let nextStamps = (Number(userData.stamps) || 0) + 1;
          let nextFreeRewards = Number(userData.freeStampsRewards) || 0;
          let unlockedFreeStamp = false;
          if (nextStamps >= stampsForFree) {
            nextFreeRewards += Math.floor(nextStamps / stampsForFree);
            nextStamps = nextStamps % stampsForFree;
            unlockedFreeStamp = true;
          }

          const currentPassport = Array.isArray(userData.passportStamps) ? userData.passportStamps : [];
          const passportSet = new Set(currentPassport);
          const newlyStamped = [];
          orderProductIds.forEach((pid) => {
            if (requiredIds.includes(pid) && !passportSet.has(pid)) {
              passportSet.add(pid);
              newlyStamped.push(pid);
            }
          });

          let nextPassportStamps = Array.from(passportSet);
          let nextPassportRewards = Number(userData.passportRewards) || 0;
          let nextPassportCompleted = Number(userData.passportCompletedCount) || 0;
          let unlockedPassport = false;

          if (requiredIds.length > 0 && requiredIds.every((id) => passportSet.has(id))) {
            nextPassportRewards += 1;
            nextPassportCompleted += 1;
            nextPassportStamps = [];
            unlockedPassport = true;
          }

          tx.set(userRef, {
            stamps: nextStamps,
            freeStampsRewards: nextFreeRewards,
            vipPoints: (Number(userData.vipPoints) || 0) + earnedPoints,
            passportStamps: nextPassportStamps,
            passportRewards: nextPassportRewards,
            passportCompletedCount: nextPassportCompleted,
            updatedAt: FieldValue.serverTimestamp()
          }, { merge: true });

          tx.update(orderRef, {
            loyaltyProcessed: true,
            loyaltyProcessedAt: FieldValue.serverTimestamp()
          });

          tx.create(db.collection(COLLECTIONS.LOYALTY_TRANSACTIONS).doc(), {
            userId: after.userId,
            staffId: "system_order",
            source: "order_completed",
            orderId: event.params.orderId,
            stampsAdded: 1,
            pointsAdded: earnedPoints,
            passportItemsAdded: newlyStamped,
            unlockedFreeStamp,
            unlockedPassport,
            createdAt: FieldValue.serverTimestamp()
          });

          return { unlockedFreeStamp, unlockedPassport };
        });

        if (outcome) {
          const { unlockedFreeStamp, unlockedPassport } = outcome;

          // Send celebratory push if they unlocked a reward!
          if (unlockedPassport || unlockedFreeStamp) {
            const rewardTokens = await resolveSegmentedTokens({
              segmentType: "user",
              targetUserId: after.userId
            });
            if (rewardTokens.length) {
              const rewardTitle = unlockedPassport
                ? "👑 Pașaportul Dulce Complet! Ai câștigat premiul!"
                : "🎁 Ai deblocat a 10-a GRATIS!";
              const rewardBody = unlockedPassport
                ? `Felicitări! ${passportCfg.rewardTitle || "Ai deblocat premiul Pașaportului Dulce"}. Arată QR-ul din aplicație în cofetărie!`
                : "Ai adunat toate ștampilele! Arată QR-ul de fidelitate la casă pentru produsul tău gratuit.";

              await sendExpoPushBatch(rewardTokens, {
                title: rewardTitle,
                body: rewardBody,
                data: { screen: "Loyalty", category: "loyalty_reward" }
              });
            }
          }
        }
      } catch (err) {
        console.error("[onOrderStatusChanged] loyalty auto-stamp failed:", err);
      }
      return;
    }

    // B. KDS status push notifications for preparing / ready
    let title = "";
    let body = "";

    if (after.status === "preparing") {
      title = "👩‍🍳 Comanda ta este în preparare!";
      body = "Cofetarii Laborator Emanuela pregătesc comanda ta chiar acum.";
    } else if (after.status === "ready") {
      const codePart = after.pickupCode ? ` Cod ridicare: ${after.pickupCode}.` : "";
      title = after.fulfillmentType === "delivery"
        ? "🛵 Comanda ta este pe drum!"
        : "🎉 Comanda ta este gata de ridicare!";
      body = after.fulfillmentType === "delivery"
        ? "Curierul a preluat comanda ta de la Laborator Emanuela."
        : `Te așteptăm la ${after.locationName || "laborator"}!${codePart}`;
    } else {
      return;
    }

    const tokenRecords = await resolveSegmentedTokens({
      segmentType: "user",
      targetUserId: after.userId
    });
    if (!tokenRecords.length) return;

    await sendExpoPushBatch(tokenRecords, {
      title,
      body,
      data: {
        screen: "Profile",
        orderId: event.params.orderId,
        category: "order_status"
      }
    });
  }
);
