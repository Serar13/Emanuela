import { useState, useMemo } from "react";
import { collection, addDoc, doc, updateDoc, serverTimestamp } from "firebase/firestore";
import { db } from "../firebase";
import { COLLECTIONS } from "../services/collections";
import { sendPushNotification } from "../services/pushService";
import { Badge } from "./ui";

function getTodayAt(hour = 20, minute = 0) {
  const d = new Date();
  d.setHours(hour, minute, 0, 0);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function LastHourRescuePanel({ products = [], categories = [], promotions = [], onSaved }) {
  // Map existing active last_hour promotions by targetProductId
  const existingByProduct = useMemo(() => {
    const map = {};
    promotions.forEach((p) => {
      if (p.promotionKind === "last_hour" && p.targetProductId) {
        if (!map[p.targetProductId] || p.active) {
          map[p.targetProductId] = p;
        }
      }
    });
    return map;
  }, [promotions]);

  // Initial quantities from currently active last_hour promotions
  const initialQuantities = useMemo(() => {
    const q = {};
    Object.entries(existingByProduct).forEach(([prodId, promo]) => {
      if (promo.active && Number(promo.remainingQuantity) > 0) {
        q[prodId] = Number(promo.remainingQuantity);
      }
    });
    return q;
  }, [existingByProduct]);

  const [quantities, setQuantities] = useState(initialQuantities);
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [search, setSearch] = useState("");
  const [discountPercent, setDiscountPercent] = useState(40);
  const [dailyStartTime, setDailyStartTime] = useState("17:00");
  const [dailyEndTime, setDailyEndTime] = useState("20:00");
  const [expiryAt, setExpiryAt] = useState(() => getTodayAt(20, 0));
  const [sendPush, setSendPush] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const setQty = (productId, nextVal) => {
    const clean = Math.max(0, Math.min(200, Number(nextVal) || 0));
    setQuantities((prev) => ({ ...prev, [productId]: clean }));
  };

  // Group products by category
  const grouped = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const catMap = new Map(categories.map((c) => [c.id, c]));

    const filteredProducts = products.filter((p) => {
      const catId = p.categoryId || p.category || "other";
      if (selectedCategory !== "all" && catId !== selectedCategory) return false;
      if (needle && !String(p.name || "").toLowerCase().includes(needle)) return false;
      return true;
    });

    const groups = new Map();
    filteredProducts.forEach((p) => {
      const catId = p.categoryId || p.category || "other";
      if (!groups.has(catId)) {
        const cat = catMap.get(catId);
        groups.set(catId, {
          id: catId,
          name: cat ? `${cat.emoji ? `${cat.emoji} ` : ""}${cat.name}` : "Alte produse",
          items: []
        });
      }
      groups.get(catId).items.push(p);
    });

    return Array.from(groups.values());
  }, [products, categories, selectedCategory, search]);

  const selectedEntries = useMemo(() => {
    return products
      .map((p) => ({ product: p, qty: Number(quantities[p.id]) || 0 }))
      .filter((entry) => entry.qty > 0);
  }, [products, quantities]);

  const totalPieces = useMemo(
    () => selectedEntries.reduce((sum, entry) => sum + entry.qty, 0),
    [selectedEntries]
  );

  const handleClearAll = () => {
    setQuantities({});
  };

  const handleSaveBatch = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      const expiryDate = expiryAt ? new Date(expiryAt) : null;
      const now = new Date();
      let updatedCount = 0;
      let deactivatedCount = 0;

      // 1. Create or update promotions for every product with qty > 0
      for (const { product, qty } of selectedEntries) {
        const existing = existingByProduct[product.id];
        const payload = {
          title: `Ultima oră: ${product.name}`,
          description: `Lot proaspăt de ultimă oră (${qty} buc. disponibile) cu -${discountPercent}% reducere.`,
          code: "",
          promotionKind: "last_hour",
          requiresCode: false,
          discountType: "percent",
          discountValue: Number(discountPercent) || 30,
          minimumOrder: 0,
          maximumDiscount: 0,
          maxUses: 0,
          activeDays: [0, 1, 2, 3, 4, 5, 6],
          dailyStartTime: dailyStartTime || "17:00",
          dailyEndTime: dailyEndTime || "20:00",
          startsAt: now,
          endsAt: expiryDate,
          productExpiryAt: expiryDate,
          targetProductId: product.id,
          targetCategoryId: product.categoryId || product.category || null,
          remainingQuantity: qty,
          active: true,
          exclusive: false,
          updatedAt: serverTimestamp()
        };

        if (existing?.id) {
          await updateDoc(doc(db, COLLECTIONS.PROMOTIONS, existing.id), payload);
        } else {
          await addDoc(collection(db, COLLECTIONS.PROMOTIONS), {
            ...payload,
            usedCount: 0,
            createdAt: serverTimestamp()
          });
        }
        updatedCount += 1;
      }

      // 2. Deactivate previously active last_hour promotions whose quantity was set to 0
      for (const [prodId, promo] of Object.entries(existingByProduct)) {
        if (promo.active && !(Number(quantities[prodId]) > 0)) {
          await updateDoc(doc(db, COLLECTIONS.PROMOTIONS, promo.id), {
            active: false,
            remainingQuantity: 0,
            updatedAt: serverTimestamp()
          });
          deactivatedCount += 1;
        }
      }

      // 3. Optionally queue an instant Push Notification summarizing the saved pastries
      if (sendPush && selectedEntries.length > 0) {
        const previewList = selectedEntries
          .slice(0, 4)
          .map((e) => `${e.qty}× ${e.product.name}`)
          .join(", ");
        const extra = selectedEntries.length > 4 ? ` și încă ${selectedEntries.length - 4} sortimente` : "";

        await sendPushNotification({
          title: `🍰 Ultima oră a prăjiturii (-${discountPercent}%)!`,
          body: `Salvează azi: ${previewList}${extra}. Valabil între ${dailyStartTime}–${dailyEndTime}, în limita stocului!`,
          category: "last_hour",
          targetScreen: "Offers",
          targetTab: "last_hour",
          segmentType: "all",
          sentBy: "Auto · Ultima Oră"
        });
      }

      setFeedback({
        type: "success",
        msg: `Lot salvat! ${updatedCount} sortimente (${totalPieces} buc. total) active în „Ultima oră”${deactivatedCount ? `, ${deactivatedCount} dezactivate` : ""}${sendPush && selectedEntries.length ? " + notificare Push pusă în coadă!" : "."}`
      });

      if (onSaved) onSaved();
    } catch (err) {
      console.error(err);
      setFeedback({ type: "error", msg: `Eroare la salvare: ${err.message}` });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="card" style={{ padding: 20, display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 12 }}>
        <div>
          <h3 style={{ margin: 0 }}>🍰 Prăjitura de Ultimă Oră — Vitrină Anti-Risipă</h3>
          <p className="muted" style={{ margin: "4px 0 0" }}>
            Alege prăjiturile care urmează să expire, setează exact <strong>câte bucăți</strong> ai din fiecare și publică reducerea instant pe site și în aplicație.
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <Badge tone={totalPieces > 0 ? "ok" : "default"}>
            {selectedEntries.length} sortimente · {totalPieces} buc.
          </Badge>
          {totalPieces > 0 && (
            <button type="button" className="btn btn-xs" onClick={handleClearAll}>
              Resetează tot la 0
            </button>
          )}
        </div>
      </div>

      {/* Batch Discount & Time Bar */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
          gap: 12,
          padding: 14,
          background: "#fff7ed",
          border: "1px solid #fed7aa",
          borderRadius: 10
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <span style={{ fontWeight: 600, fontSize: "0.85rem" }}>Reducere (%)</span>
          <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
            {[20, 30, 40, 50].map((pct) => (
              <button
                key={pct}
                type="button"
                className={`btn btn-xs ${discountPercent === pct ? "btn-primary" : ""}`}
                onClick={() => setDiscountPercent(pct)}
              >
                -{pct}%
              </button>
            ))}
            <input
              type="number"
              min="5"
              max="90"
              value={discountPercent}
              onChange={(e) => setDiscountPercent(Number(e.target.value) || 0)}
              style={{ width: 62, padding: "2px 6px" }}
            />
          </div>
        </div>

        <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span style={{ fontWeight: 600, fontSize: "0.85rem" }}>Începe la (ora)</span>
          <input type="time" value={dailyStartTime} onChange={(e) => setDailyStartTime(e.target.value)} />
        </label>

        <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span style={{ fontWeight: 600, fontSize: "0.85rem" }}>Se termină la (ora)</span>
          <input type="time" value={dailyEndTime} onChange={(e) => setDailyEndTime(e.target.value)} />
        </label>

        <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span style={{ fontWeight: 600, fontSize: "0.85rem" }}>Valabil până la (termen)</span>
          <input type="datetime-local" value={expiryAt} onChange={(e) => setExpiryAt(e.target.value)} />
        </label>
      </div>

      {/* Category Filter & Search */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <button
            type="button"
            className={`btn btn-xs ${selectedCategory === "all" ? "btn-primary" : ""}`}
            onClick={() => setSelectedCategory("all")}
          >
            Toate categoriile
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              className={`btn btn-xs ${selectedCategory === cat.id ? "btn-primary" : ""}`}
              onClick={() => setSelectedCategory(cat.id)}
            >
              {cat.emoji ? `${cat.emoji} ` : ""}{cat.name}
            </button>
          ))}
        </div>

        <input
          type="search"
          placeholder="Caută prăjitură..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{ minWidth: 200 }}
        />
      </div>

      {/* Categorized Product Quantity Grid */}
      <div style={{ display: "flex", flexDirection: "column", gap: 16, maxHeight: 460, overflowY: "auto", paddingRight: 4 }}>
        {grouped.map((group) => (
          <div key={group.id}>
            <h4 style={{ margin: "0 0 8px", fontSize: "0.95rem", color: "#374151" }}>
              {group.name} ({group.items.length})
            </h4>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 10 }}>
              {group.items.map((p) => {
                const qty = Number(quantities[p.id]) || 0;
                const price = Number(p.price) || 0;
                const reduced = Math.max(0, price * (1 - (Number(discountPercent) || 0) / 100));
                return (
                  <div
                    key={p.id}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 10,
                      padding: "10px 12px",
                      borderRadius: 10,
                      border: qty > 0 ? "2px solid #e92d79" : "1px solid #e5e7eb",
                      background: qty > 0 ? "#fdf2f8" : "#ffffff"
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: "0.9rem", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                        {p.name}
                      </div>
                      <div style={{ fontSize: "0.8rem", color: "#6b7280" }}>
                        {qty > 0 ? (
                          <>
                            <span style={{ textDecoration: "line-through", marginRight: 6 }}>{price.toFixed(0)} RON</span>
                            <strong style={{ color: "#e92d79" }}>{reduced.toFixed(2)} RON</strong>
                          </>
                        ) : (
                          <span>{price.toFixed(0)} RON</span>
                        )}
                      </div>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                      <button type="button" className="btn btn-xs" onClick={() => setQty(p.id, qty - 1)} disabled={qty <= 0}>
                        −
                      </button>
                      <input
                        type="number"
                        min="0"
                        max="200"
                        value={qty}
                        onChange={(e) => setQty(p.id, e.target.value)}
                        style={{ width: 48, textAlign: "center", padding: "3px 4px", fontWeight: 700 }}
                      />
                      <button type="button" className="btn btn-xs" onClick={() => setQty(p.id, qty + 1)}>
                        +
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Summary & Publish Bar */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12, borderTop: "1px solid #e5e7eb", paddingTop: 14 }}>
        <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer", fontWeight: 600, fontSize: "0.9rem" }}>
          <input type="checkbox" checked={sendPush} onChange={(e) => setSendPush(e.target.checked)} />
          🔔 Trimite automat notificare Push către clienți când salvez lotul
        </label>

        <button type="button" className="btn btn-primary" onClick={handleSaveBatch} disabled={saving}>
          {saving ? "Se salvează..." : `💾 Publică Lotul de Ultimă Oră (${totalPieces} buc.)`}
        </button>
      </div>

      {feedback && (
        <div
          style={{
            padding: "10px 14px",
            borderRadius: 8,
            background: feedback.type === "error" ? "#fef2f2" : "#ecfdf5",
            color: feedback.type === "error" ? "#991b1b" : "#065f46",
            fontWeight: 600
          }}
        >
          {feedback.msg}
        </div>
      )}
    </div>
  );
}
