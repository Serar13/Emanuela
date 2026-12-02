import { useState } from "react";
import CrudModule from "../components/CrudModule";
import LastHourRescuePanel from "../components/LastHourRescuePanel";
import SweetPassportPanel from "../components/SweetPassportPanel";
import { COLLECTIONS, DISCOUNT_TYPES } from "../services/collections";
import { useCollection } from "../hooks/useCollection";
import { Loading, Badge } from "../components/ui";

// Firestore Timestamp -> value for <input type=datetime-local>
const tsToLocal = (ts) => {
  if (!ts) return "";
  const d = typeof ts?.toDate === "function" ? ts.toDate() : new Date(ts);
  if (isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export default function Promotions() {
  const { rows: products, loading: lp } = useCollection(COLLECTIONS.PRODUCTS, { orderByField: "sortOrder" });
  const { rows: categories, loading: lc } = useCollection(COLLECTIONS.CATEGORIES, { orderByField: "sortOrder" });
  const { rows: promotions, loading: lpr, refresh: refreshPromos } = useCollection(COLLECTIONS.PROMOTIONS);
  const [viewMode, setViewMode] = useState("last_hour"); // 'last_hour' | 'all'
  if (lp || lc || lpr) return <Loading />;

  return (
    <div className="promotion-workspace">
      <section className="promotion-intro">
        <div>
          <span className="promotion-kicker">Motor promoțional live</span>
          <h2>Campanii care apar automat în site și aplicație</h2>
          <p>Configurează lotul zilnic „Ultima oră a prăjiturii” pe categorii și bucăți, alertele Happy Hour sau coduri promoționale.</p>
          <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
            <button
              type="button"
              className={`btn ${viewMode === "last_hour" ? "btn-primary" : ""}`}
              onClick={() => setViewMode("last_hour")}
            >
              🍰 Ultima Oră a Prăjiturii
            </button>
            <button
              type="button"
              className={`btn ${viewMode === "passport" ? "btn-primary" : ""}`}
              onClick={() => setViewMode("passport")}
            >
              🛂 Pașaportul Dulce & Ștampile
            </button>
            <button
              type="button"
              className={`btn ${viewMode === "all" ? "btn-primary" : ""}`}
              onClick={() => setViewMode("all")}
            >
              ⚙️ Toate Promoțiile
            </button>
          </div>
        </div>
        <div className="promotion-type-guide">
          <div><strong>⚡ Happy Hour</strong><span>Reducere automată + alertă Push cu 15 min înainte.</span></div>
          <div><strong>🍰 Ultima oră</strong><span>Selectezi prăjiturile și exact câte bucăți ai din fiecare.</span></div>
          <div><strong>🏷️ Cod promo</strong><span>Reducere activată de client în coș.</span></div>
        </div>
      </section>

      {viewMode === "last_hour" ? (
        <LastHourRescuePanel
          products={products}
          categories={categories}
          promotions={promotions}
          onSaved={refreshPromos}
        />
      ) : viewMode === "passport" ? (
        <SweetPassportPanel products={products} categories={categories} />
      ) : (
      <CrudModule
      collectionName={COLLECTIONS.PROMOTIONS}
      title="Promoții"
      searchKeys={["title", "code"]}
      defaults={{
        title: "",
        description: "",
        code: "",
        promotionKind: "coupon",
        requiresCode: true,
        discountType: "percent",
        discountValue: 0,
        minimumOrder: 0,
        maximumDiscount: 0,
        maxUses: 0,
        usedCount: 0,
        active: true,
        startsAt: "",
        endsAt: "",
        activeDays: "1,2,3,4,5",
        dailyStartTime: "15:00",
        dailyEndTime: "18:00",
        targetProductId: "",
        targetCategoryId: "",
        remainingQuantity: 0,
        productExpiryAt: "",
        autoPushEnabled: true,
        exclusive: false
      }}
      fields={[
        { name: "title", label: "Titlu", type: "text", required: true },
        { name: "description", label: "Descriere", type: "textarea" },
        { name: "promotionKind", label: "Tip campanie", type: "select", options: [
          { value: "coupon", label: "Cod de reducere" },
          { value: "happy_hour", label: "Happy Hour automat" },
          { value: "last_hour", label: "Prăjitura de ultimă oră" }
        ] },
        { name: "code", label: "Cod promoțional", type: "text", help: "Exemplu: EMANUELA20.", showWhen: (v) => v.promotionKind === "coupon" },
        { name: "requiresCode", label: "Necesită introducerea codului", type: "checkbox", showWhen: (v) => v.promotionKind === "coupon" },
        { name: "discountType", label: "Tip reducere", type: "select", options: DISCOUNT_TYPES.map((d) => ({ value: d, label: d === "percent" ? "Procent (%)" : "Sumă fixă (RON)" })) },
        { name: "discountValue", label: "Valoare reducere", type: "number" },
        { name: "minimumOrder", label: "Comandă minimă (RON)", type: "number" },
        { name: "maximumDiscount", label: "Reducere maximă (RON, 0 = fără limită)", type: "number" },
        { name: "maxUses", label: "Limită totală utilizări (0 = nelimitat)", type: "number" },
        { name: "usedCount", label: "Utilizări înregistrate", type: "number" },
        { name: "startsAt", label: "Începe la", type: "datetime" },
        { name: "endsAt", label: "Se termină la", type: "datetime" },
        { name: "activeDays", label: "Zile active", type: "text", help: "0=Duminică, 1=Luni ... 6=Sâmbătă. Exemplu: 1,2,3,4,5", showWhen: (v) => ["happy_hour", "last_hour"].includes(v.promotionKind) },
        { name: "dailyStartTime", label: "Ora de început zilnică", type: "text", help: "Format 24h, de exemplu 15:00", showWhen: (v) => ["happy_hour", "last_hour"].includes(v.promotionKind) },
        { name: "dailyEndTime", label: "Ora de final zilnică", type: "text", help: "Format 24h, de exemplu 18:00", showWhen: (v) => ["happy_hour", "last_hour"].includes(v.promotionKind) },
        { name: "targetProductId", label: "Produs țintă", type: "select", options: products.map((p) => ({ value: p.id, label: p.name })) },
        { name: "targetCategoryId", label: "Categorie țintă", type: "select", options: categories.map((c) => ({ value: c.id, label: c.name })) },
        { name: "remainingQuantity", label: "Cantitate promoțională disponibilă", type: "number", help: "Numărul de bucăți rămase. 0 înseamnă epuizat.", showWhen: (v) => v.promotionKind === "last_hour" },
        { name: "productExpiryAt", label: "Termenul lotului", type: "datetime", help: "Data până la care lotul trebuie vândut. Este afișată transparent clientului.", showWhen: (v) => v.promotionKind === "last_hour" },
        { name: "autoPushEnabled", label: "Alertă Push automată cu 15 min înainte", type: "checkbox", showWhen: (v) => v.promotionKind === "happy_hour" },
        { name: "active", label: "Activă", type: "checkbox" },
        { name: "exclusive", label: "Ofertă exclusivă (VIP)", type: "checkbox" }
      ]}
      toForm={(row) => ({
        ...row,
        startsAt: tsToLocal(row.startsAt),
        endsAt: tsToLocal(row.endsAt),
        productExpiryAt: tsToLocal(row.productExpiryAt),
        activeDays: Array.isArray(row.activeDays) ? row.activeDays.join(",") : (row.activeDays || "")
      })}
      fromForm={(v) => ({
        title: v.title,
        description: v.description || "",
        code: (v.code || "").trim().toUpperCase(),
        promotionKind: v.promotionKind || "coupon",
        requiresCode: ["happy_hour", "last_hour"].includes(v.promotionKind) ? false : true,
        discountType: v.discountType || "percent",
        discountValue: Number(v.discountValue) || 0,
        minimumOrder: Math.max(0, Number(v.minimumOrder) || 0),
        maximumDiscount: Math.max(0, Number(v.maximumDiscount) || 0),
        maxUses: Math.max(0, Number(v.maxUses) || 0),
        usedCount: Math.max(0, Number(v.usedCount) || 0),
        startsAt: v.startsAt ? new Date(v.startsAt) : null,
        endsAt: v.endsAt ? new Date(v.endsAt) : null,
        activeDays: String(v.activeDays || "").split(",").map((day) => Number(day.trim())).filter((day) => day >= 0 && day <= 6),
        dailyStartTime: v.dailyStartTime || "",
        dailyEndTime: v.dailyEndTime || "",
        targetProductId: v.targetProductId || null,
        targetCategoryId: v.targetCategoryId || null,
        remainingQuantity: Math.max(0, Number(v.remainingQuantity) || 0),
        productExpiryAt: v.productExpiryAt ? new Date(v.productExpiryAt) : null,
        autoPushEnabled: v.autoPushEnabled !== false,
        active: !!v.active,
        exclusive: !!v.exclusive
      })}
      inlineToggles={[
        { field: "active", kind: "bool", onLabel: "Activă", offLabel: "Inactivă" },
        { field: "exclusive", kind: "bool", onLabel: "Exclusivă", offLabel: "Publică" }
      ]}
      columns={[
        { key: "title", label: "Titlu", sortable: true },
        { key: "code", label: "Cod", render: (r) => r.code || (["happy_hour", "last_hour"].includes(r.promotionKind) ? "Automat" : "—") },
        { key: "promotionKind", label: "Campanie", render: (r) => r.promotionKind === "happy_hour" ? <Badge tone="info">⚡ Happy Hour</Badge> : r.promotionKind === "last_hour" ? <Badge tone="warn">🍰 Ultima oră</Badge> : "Cupon" },
        {
          key: "discountValue",
          label: "Reducere",
          render: (r) => (r.discountType === "percent" ? `${r.discountValue}%` : `${r.discountValue} RON`)
        },
        {
          key: "exclusive",
          label: "Tip",
          render: (r) => (r.exclusive ? <Badge tone="info">Exclusivă</Badge> : "Publică")
        },
        {
          key: "active",
          label: "Stare",
          render: (r) => <Badge tone={r.active ? "ok" : "default"}>{r.active ? "Activă" : "Inactivă"}</Badge>
        },
        { key: "usage", label: "Disponibilitate", render: (r) => r.promotionKind === "last_hour" ? `${Number(r.remainingQuantity) || 0} buc.` : `${Number(r.usedCount) || 0}${Number(r.maxUses) > 0 ? ` / ${r.maxUses}` : " / ∞"}` }
      ]}
      />
      )}
    </div>
  );
}
