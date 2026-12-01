// Importă strict datele campaniilor sezoniere. Implicit doar afișează planul;
// scrierea în Firestore se face explicit cu --apply.

import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectId = process.env.FIREBASE_PROJECT_ID || "emanuela-da572";
const apply = process.argv.includes("--apply");
const selectedTheme = process.env.CAMPAIGN_THEME || "craciun";
const data = JSON.parse(readFileSync(join(__dirname, "campaignData.json"), "utf8"));

if (!data[selectedTheme]) {
  throw new Error(`Campania ${selectedTheme} nu există în campaignData.json.`);
}

const operations = [];
const add = (collection, id, fields) => operations.push({ collection, id, fields });

for (const location of data.locations || []) {
  const { id, ...fields } = location;
  add("locations", id, { ...fields, active: true });
}

for (const theme of ["craciun", "paste"]) {
  const campaign = data[theme];
  if (!campaign) continue;
  const isSelected = theme === selectedTheme;
  const { id: categoryId, ...category } = campaign.category;
  add("categories", categoryId, { ...category, active: isSelected });

  for (const product of campaign.products || []) {
    const { id, ...fields } = product;
    add("products", id, { ...fields, active: isSelected });
  }

  // Ideile de promoție sunt importate ca ciorne; activarea rămâne o decizie de admin.
  for (const promotion of campaign.promotions || []) {
    const { id, ...fields } = promotion;
    add("promotions", id, { ...fields, active: false, usedCount: Number(fields.usedCount) || 0 });
  }
}

add("siteContent", "seasonalCampaign", {
  ...data[selectedTheme].campaign,
  active: true,
});

console.log(`Proiect: ${projectId}`);
console.log(`Campanie activă: ${selectedTheme}`);
console.log(`Operații: ${operations.length}`);
for (const operation of operations) {
  console.log(`- ${operation.collection}/${operation.id}`);
}

if (!apply) {
  console.log("\nDRY RUN: nu s-a scris nimic. Rulează npm run seed:campaigns:apply pentru import.");
  process.exit(0);
}

const token = execFileSync("gcloud", ["auth", "print-access-token"], { encoding: "utf8" }).trim();
const baseUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents`;

function toFirestoreValue(value) {
  if (value === null || value === undefined) return { nullValue: null };
  if (typeof value === "string") return { stringValue: value };
  if (typeof value === "boolean") return { booleanValue: value };
  if (typeof value === "number") {
    return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  }
  if (Array.isArray(value)) return { arrayValue: { values: value.map(toFirestoreValue) } };
  if (typeof value === "object") {
    return {
      mapValue: {
        fields: Object.fromEntries(Object.entries(value).map(([key, child]) => [key, toFirestoreValue(child)]))
      }
    };
  }
  return { stringValue: String(value) };
}

async function patchDocument({ collection, id, fields }) {
  const payload = { ...fields, updatedAt: new Date().toISOString() };
  const firestoreFields = Object.fromEntries(
    Object.entries(payload).map(([key, value]) => [key, toFirestoreValue(value)])
  );
  const updateMask = Object.keys(firestoreFields)
    .map((field) => `updateMask.fieldPaths=${encodeURIComponent(field)}`)
    .join("&");
  const url = `${baseUrl}/${collection}/${encodeURIComponent(id)}?${updateMask}`;
  const response = await fetch(url, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ fields: firestoreFields })
  });
  if (!response.ok) throw new Error(`${collection}/${id}: ${response.status} ${await response.text()}`);
}

for (const operation of operations) await patchDocument(operation);
console.log(`\nImport finalizat: ${operations.length} documente actualizate controlat.`);
