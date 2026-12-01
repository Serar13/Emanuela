import { collection, addDoc, doc, updateDoc, deleteDoc, serverTimestamp } from "firebase/firestore";
import { db } from "../firebase";
import { COLLECTIONS } from "./collections";

/**
 * Queues a push notification in Firestore (`status: 'queued'`).
 * The Firebase Cloud Function `dispatchQueuedNotification` resolves the target
 * audience server-side and dispatches via Expo Push API (avoiding browser CORS
 * and keeping device tokens private).
 */
export const sendPushNotification = async ({
  title,
  body,
  category = "general",
  targetScreen = "Offers",
  targetTab = "",
  targetProductId = "",
  targetCategoryId = "",
  targetCampaignId = "",
  segmentType = "all",
  segmentCity = "",
  segmentRole = "",
  inactiveDays = 30,
  sentBy = "Webadmin"
}) => {
  if (!title?.trim() || !body?.trim()) {
    throw new Error("Titlul și mesajul sunt obligatorii.");
  }

  const docRef = await addDoc(collection(db, COLLECTIONS.NOTIFICATIONS), {
    title: title.trim(),
    body: body.trim(),
    category,
    targetScreen,
    targetTab: targetTab || "",
    targetProductId: targetProductId || "",
    targetCategoryId: targetCategoryId || "",
    targetCampaignId: targetCampaignId || "",
    segmentType,
    segmentCity: segmentCity || "",
    segmentRole: segmentRole || "",
    inactiveDays: Number(inactiveDays) || 30,
    target: segmentType === "all" ? "all" : segmentType,
    sentBy,
    recipientsCount: 0,
    sentCount: 0,
    failedCount: 0,
    status: "queued",
    createdAt: serverTimestamp()
  });

  return { id: docRef.id, status: "queued" };
};

/**
 * Creates a one-time or recurring scheduled push campaign in `scheduledPushes`.
 * Executed automatically by Cloud Function `runScheduledPushes`.
 */
export const createScheduledPush = async ({
  name,
  scheduleType = "once", // 'once' | 'recurring'
  scheduledAt = null,
  startsAt = null,
  endsAt = null,
  sendTime = "10:00",
  daysOfWeek = [1, 2, 3, 4, 5],
  messages = [],
  category = "campaign",
  targetScreen = "Offers",
  targetTab = "",
  targetProductId = "",
  targetCategoryId = "",
  targetCampaignId = "",
  segmentType = "all",
  segmentCity = "",
  segmentRole = "",
  inactiveDays = 30
}) => {
  const cleanMessages = (messages || [])
    .map((m) => ({ title: String(m.title || "").trim(), body: String(m.body || "").trim() }))
    .filter((m) => m.title && m.body);

  if (!cleanMessages.length) {
    throw new Error("Adaugă cel puțin un mesaj (titlu și text).");
  }

  const payload = {
    name: String(name || cleanMessages[0].title).trim(),
    scheduleType,
    scheduledAt: scheduleType === "once" && scheduledAt ? new Date(scheduledAt) : null,
    startsAt: scheduleType === "recurring" && startsAt ? new Date(startsAt) : null,
    endsAt: scheduleType === "recurring" && endsAt ? new Date(endsAt) : null,
    sendTime: scheduleType === "recurring" ? (sendTime || "10:00") : "",
    daysOfWeek: scheduleType === "recurring" ? daysOfWeek : [],
    messages: cleanMessages,
    title: cleanMessages[0].title,
    body: cleanMessages[0].body,
    nextMessageIndex: 0,
    totalRuns: 0,
    lastRunDate: "",
    category,
    targetScreen,
    targetTab: targetTab || "",
    targetProductId: targetProductId || "",
    targetCategoryId: targetCategoryId || "",
    targetCampaignId: targetCampaignId || "",
    segmentType,
    segmentCity: segmentCity || "",
    segmentRole: segmentRole || "",
    inactiveDays: Number(inactiveDays) || 30,
    active: true,
    status: "scheduled",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  };

  const docRef = await addDoc(collection(db, COLLECTIONS.SCHEDULED_PUSHES), payload);
  return { id: docRef.id };
};

export const toggleScheduledPush = async (id, active) => {
  await updateDoc(doc(db, COLLECTIONS.SCHEDULED_PUSHES, id), {
    active: Boolean(active),
    status: active ? "scheduled" : "paused",
    updatedAt: serverTimestamp()
  });
};

export const deleteScheduledPush = async (id) => {
  await deleteDoc(doc(db, COLLECTIONS.SCHEDULED_PUSHES, id));
};
