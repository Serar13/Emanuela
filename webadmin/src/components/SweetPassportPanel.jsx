import { useState, useEffect, useMemo } from "react";
import { doc, getDoc, setDoc, serverTimestamp } from "firebase/firestore";
import { db } from "../firebase";
import { COLLECTIONS } from "../services/collections";
import { Badge } from "./ui";

const DEFAULT_CONFIG = {
  title: "Pașaportul Dulce Emanuela",
  subtitle: "Colecționează toate aromele alese de laborator și câștigă premiul complet!",
  rewardTitle: "1 Prăjitură Cadou din vitrină + Badge Connoisseur 👑",
  rewardDescription: "Se deblochează automat când ai bifate toate aromele din Pașaportul Dulce (din comenzi finalizate sau prin scanarea QR-ului la casă).",
  stampsForFree: 9, // 9 ștampile -> a 10-a gratis
  stampsRewardLabel: "A 10-a cafea / prăjitură GRATIS",
  productIds: []
};

export default function SweetPassportPanel({ products = [], categories = [] }) {
  const [config, setConfig] = useState(DEFAULT_CONFIG);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    let active = true;
    getDoc(doc(db, COLLECTIONS.SITE_CONTENT, "sweetPassport"))
      .then((snap) => {
        if (!active) return;
        if (snap.exists()) {
          const data = snap.data() || {};
          setConfig({
            ...DEFAULT_CONFIG,
            ...data,
            productIds: Array.isArray(data.productIds) ? data.productIds : []
          });
        }
      })
      .catch((err) => console.error("Failed to load sweetPassport config:", err))
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const toggleProduct = (productId) => {
    setConfig((prev) => {
      const exists = prev.productIds.includes(productId);
      const nextIds = exists
        ? prev.productIds.filter((id) => id !== productId)
        : [...prev.productIds, productId];
      return { ...prev, productIds: nextIds };
    });
  };

  const filteredProducts = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return products.filter((p) => {
      const catId = p.categoryId || p.category || "other";
      if (selectedCategory !== "all" && catId !== selectedCategory) return false;
      if (needle && !String(p.name || "").toLowerCase().includes(needle)) return false;
      return true;
    });
  }, [products, selectedCategory, search]);

  const selectedProducts = useMemo(() => {
    const byId = new Map(products.map((p) => [p.id, p]));
    return config.productIds.map((id) => byId.get(id)).filter(Boolean);
  }, [products, config.productIds]);

  const handleSave = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      const itemsSnapshot = selectedProducts.map((p) => ({
        id: p.id,
        name: p.name || "",
        price: Number(p.price) || 0,
        categoryId: p.categoryId || p.category || "",
        image: p.image || p.imageUrl || ""
      }));

      await setDoc(
        doc(db, COLLECTIONS.SITE_CONTENT, "sweetPassport"),
        {
          title: config.title.trim() || DEFAULT_CONFIG.title,
          subtitle: config.subtitle.trim() || DEFAULT_CONFIG.subtitle,
          rewardTitle: config.rewardTitle.trim() || DEFAULT_CONFIG.rewardTitle,
          rewardDescription: config.rewardDescription.trim() || DEFAULT_CONFIG.rewardDescription,
          stampsForFree: Math.max(1, Number(config.stampsForFree) || 9),
          stampsRewardLabel: config.stampsRewardLabel.trim() || DEFAULT_CONFIG.stampsRewardLabel,
          productIds: selectedProducts.map((p) => p.id),
          items: itemsSnapshot,
          updatedAt: serverTimestamp()
        },
        { merge: true }
      );

      setFeedback({
        type: "success",
        msg: `Pașaportul Dulce a fost salvat! (${selectedProducts.length} produse active · premiul se deblochează la completarea tuturor.)`
      });
    } catch (err) {
      console.error(err);
      setFeedback({ type: "error", msg: `Eroare la salvare: ${err.message}` });
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="card" style={{ padding: 20 }}>Se încarcă configurația Pașaportului Dulce...</div>;

  return (
    <div className="card" style={{ padding: 20, display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 12 }}>
        <div>
          <h3 style={{ margin: 0 }}>🛂 Pașaportul Dulce & Cardul de Fidelitate</h3>
          <p className="muted" style={{ margin: "4px 0 0" }}>
            Alege produsele reale din catalog care intră în Pașaportul Dulce. Clienții le deblochează <strong>automat</strong> la finalizarea comenzilor sau prin <strong>scanarea QR-ului la casă</strong> (nu le pot bifa singuri).
          </p>
        </div>
        <Badge tone={selectedProducts.length > 0 ? "ok" : "warn"}>
          {selectedProducts.length} produse în Pașaport · 9+1 gratis
        </Badge>
      </div>

      {/* Reward & Stamps Settings */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))",
          gap: 12,
          padding: 14,
          background: "#fdf2f8",
          border: "1px solid #fbcfe8",
          borderRadius: 10
        }}
      >
        <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span style={{ fontWeight: 600, fontSize: "0.85rem" }}>🏆 Premiu Pașaport Complet (100%)</span>
          <input
            type="text"
            value={config.rewardTitle}
            onChange={(e) => setConfig((prev) => ({ ...prev, rewardTitle: e.target.value }))}
            placeholder="ex. 1 Prăjitură Cadou din vitrină"
          />
        </label>

        <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span style={{ fontWeight: 600, fontSize: "0.85rem" }}>☕ Prag Card Ștampile (plătite → următoarea gratis)</span>
          <input
            type="number"
            min="1"
            max="20"
            value={config.stampsForFree}
            onChange={(e) => setConfig((prev) => ({ ...prev, stampsForFree: Number(e.target.value) || 9 }))}
          />
          <small className="muted">9 ștampile = a 10-a gratis</small>
        </label>

        <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span style={{ fontWeight: 600, fontSize: "0.85rem" }}>🎁 Text premiu Card Ștampile</span>
          <input
            type="text"
            value={config.stampsRewardLabel}
            onChange={(e) => setConfig((prev) => ({ ...prev, stampsRewardLabel: e.target.value }))}
            placeholder="A 10-a cafea / prăjitură GRATIS"
          />
        </label>
      </div>

      {/* Selected Passport Preview */}
      {selectedProducts.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
          <strong style={{ fontSize: "0.85rem" }}>Selectate ({selectedProducts.length}):</strong>
          {selectedProducts.map((p) => (
            <button
              key={p.id}
              type="button"
              className="btn btn-xs btn-primary"
              onClick={() => toggleProduct(p.id)}
              title="Click pentru a scoate din Pașaport"
            >
              ✓ {p.name} ✕
            </button>
          ))}
        </div>
      )}

      {/* Filter & Search */}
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
          placeholder="Caută produs pentru Pașaport..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{ minWidth: 220 }}
        />
      </div>

      {/* Product Selector Grid */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))", gap: 10, maxHeight: 400, overflowY: "auto", paddingRight: 4 }}>
        {filteredProducts.map((p) => {
          const isSelected = config.productIds.includes(p.id);
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => toggleProduct(p.id)}
              style={{
                textAlign: "left",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 8,
                padding: "10px 12px",
                borderRadius: 10,
                border: isSelected ? "2px solid #e92d79" : "1px solid #e5e7eb",
                background: isSelected ? "#fdf2f8" : "#ffffff",
                cursor: "pointer"
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: "0.9rem", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {p.name}
                </div>
                <div style={{ fontSize: "0.8rem", color: "#6b7280" }}>
                  {Number(p.price || 0).toFixed(0)} RON
                </div>
              </div>
              <span style={{ fontSize: "1.1rem" }}>{isSelected ? "✅" : "➕"}</span>
            </button>
          );
        })}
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

      <div>
        <button type="button" className="btn btn-primary" onClick={handleSave} disabled={saving}>
          {saving ? "Se salvează..." : `💾 Salvează Pașaportul Dulce (${selectedProducts.length} produse)`}
        </button>
      </div>
    </div>
  );
}
