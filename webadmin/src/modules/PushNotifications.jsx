import { useState, useMemo } from "react";
import { useCollection } from "../hooks/useCollection";
import { COLLECTIONS } from "../services/collections";
import {
  sendPushNotification,
  createScheduledPush,
  toggleScheduledPush,
  deleteScheduledPush
} from "../services/pushService";
import DataTable from "../components/DataTable";
import { Loading, ErrorState, Badge, formatDate } from "../components/ui";

const TEMPLATES = [
  {
    label: "⚡ Happy Hour",
    title: "⚡ Happy Hour la Laborator Emanuela!",
    body: "Profită acum de reducerea de seară la prăjiturile proaspete din vitrină.",
    category: "happy_hour",
    destination: "Offers:happy"
  },
  {
    label: "🍰 Ultima oră",
    title: "🍰 Ultima oră a prăjiturii — până la -40%!",
    body: "Au mai rămas câteva bucăți proaspete azi. Salvează-le acum din aplicație!",
    category: "last_hour",
    destination: "Offers:last_hour"
  },
  {
    label: "🎄 Campanie sezon",
    title: "✨ Precomenzile de sezon sunt deschise!",
    body: "Rezervă din timp cozonacii și platourile de sărbătoare direct din aplicație.",
    category: "campaign",
    destination: "Home"
  },
  {
    label: "💌 Ne e dor de tine",
    title: "🎂 Ne e dor de tine la Laborator Emanuela!",
    body: "Te așteptăm cu o prăjitură proaspătă și oferte speciale în aplicație.",
    category: "retention",
    destination: "Offers"
  }
];

const DESTINATIONS = [
  { value: "Home", label: "🏠 Acasă / Meniu principal" },
  { value: "Offers", label: "🏷️ Oferte & Promoții" },
  { value: "Offers:happy", label: "⚡ Tab Happy Hour" },
  { value: "Offers:last_hour", label: "🍰 Tab Prăjitura de Ultimă Oră" },
  { value: "Loyalty", label: "🎁 Club Fidelitate & Golden Ticket" },
  { value: "Profile", label: "👤 Profil & Istoric Comenzi" },
  { value: "Product", label: "🧁 Un produs specific din meniu" },
  { value: "Category", label: "📂 O categorie / campanie specifică" }
];

const SEGMENTS = [
  { value: "all", label: "🌍 Toți utilizatorii cu aplicația" },
  { value: "city", label: "📍 După oraș / locație" },
  { value: "inactive_30d", label: "💤 Clienți inactivi (nu au mai comandat)" },
  { value: "active_customers", label: "⭐ Clienți activi (au comandat recent)" },
  { value: "role", label: "👥 După rol (Client / Staff / Bucătar)" }
];

const DAYS = [
  { id: 1, label: "Lun" },
  { id: 2, label: "Mar" },
  { id: 3, label: "Mie" },
  { id: 4, label: "Joi" },
  { id: 5, label: "Vin" },
  { id: 6, label: "Sâm" },
  { id: 0, label: "Dum" }
];

function parseDestination(value) {
  if (value.includes(":")) {
    const [screen, tab] = value.split(":");
    return { targetScreen: screen, targetTab: tab };
  }
  if (value === "Product" || value === "Category") {
    return { targetScreen: "Home", targetTab: "" };
  }
  return { targetScreen: value || "Offers", targetTab: "" };
}

export default function PushNotifications() {
  const { rows: notifications, loading, error, refresh } = useCollection(COLLECTIONS.NOTIFICATIONS);
  const { rows: scheduledPushes, refresh: refreshScheduled } = useCollection(COLLECTIONS.SCHEDULED_PUSHES);
  const { rows: tokens } = useCollection(COLLECTIONS.PUSH_TOKENS);
  const { rows: products } = useCollection(COLLECTIONS.PRODUCTS, { orderByField: "sortOrder" });
  const { rows: categories } = useCollection(COLLECTIONS.CATEGORIES, { orderByField: "sortOrder" });
  const { rows: locations } = useCollection(COLLECTIONS.LOCATIONS);

  const [mode, setMode] = useState("now"); // 'now' | 'once' | 'recurring'
  const [scheduleName, setScheduleName] = useState("");
  const [scheduledAt, setScheduledAt] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [sendTime, setSendTime] = useState("10:30");
  const [daysOfWeek, setDaysOfWeek] = useState([1, 2, 3, 4, 5]);

  const [messages, setMessages] = useState([{ title: "", body: "" }]);
  const [category, setCategory] = useState("campaign");
  const [destination, setDestination] = useState("Offers");
  const [targetProductId, setTargetProductId] = useState("");
  const [targetCategoryId, setTargetCategoryId] = useState("");

  const [segmentType, setSegmentType] = useState("all");
  const [segmentCity, setSegmentCity] = useState("Târgu Mureș");
  const [segmentRole, setSegmentRole] = useState("customer");
  const [inactiveDays, setInactiveDays] = useState(30);

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const activeTokensCount = useMemo(
    () => tokens.filter((t) => t.active !== false && String(t.token || "").startsWith("ExponentPushToken")).length,
    [tokens]
  );

  const uniqueCities = useMemo(() => {
    const base = ["Târgu Mureș", "Câmpia Turzii", "Cluj-Napoca"];
    locations.forEach((loc) => {
      if (loc.city && !base.includes(loc.city)) base.push(loc.city);
    });
    return base;
  }, [locations]);

  if (loading) return <Loading />;
  if (error) return <ErrorState message={error} />;

  const updateMessage = (index, field, value) => {
    setMessages((prev) => prev.map((item, i) => (i === index ? { ...item, [field]: value } : item)));
  };

  const addMessageVariant = () => {
    setMessages((prev) => [...prev, { title: "", body: "" }]);
  };

  const removeMessageVariant = (index) => {
    setMessages((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== index) : prev));
  };

  const toggleDay = (dayId) => {
    setDaysOfWeek((prev) => (prev.includes(dayId) ? prev.filter((d) => d !== dayId) : [...prev, dayId]));
  };

  const applyTemplate = (tpl) => {
    setMessages([{ title: tpl.title, body: tpl.body }]);
    setCategory(tpl.category);
    setDestination(tpl.destination);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const validMessages = messages.filter((m) => m.title.trim() && m.body.trim());
    if (!validMessages.length) {
      setFeedback({ type: "error", msg: "Completează cel puțin un titlu și un mesaj." });
      return;
    }

    const { targetScreen, targetTab } = parseDestination(destination);
    const commonPayload = {
      category,
      targetScreen,
      targetTab,
      targetProductId: destination === "Product" ? targetProductId : "",
      targetCategoryId: destination === "Category" ? targetCategoryId : "",
      segmentType,
      segmentCity: segmentType === "city" ? segmentCity : "",
      segmentRole: segmentType === "role" ? segmentRole : "",
      inactiveDays: Number(inactiveDays) || 30
    };

    setSubmitting(true);
    setFeedback(null);

    try {
      if (mode === "now") {
        await sendPushNotification({
          ...commonPayload,
          title: validMessages[0].title,
          body: validMessages[0].body,
          sentBy: "Webadmin"
        });
        setFeedback({
          type: "success",
          msg: "Notificarea a fost pusă în coada serverului (Cloud Function) pentru trimitere instant!"
        });
        if (refresh) refresh();
      } else {
        if (mode === "once" && !scheduledAt) {
          throw new Error("Selectează data și ora pentru programare.");
        }
        await createScheduledPush({
          ...commonPayload,
          name: scheduleName || validMessages[0].title,
          scheduleType: mode,
          scheduledAt: mode === "once" ? scheduledAt : null,
          startsAt: mode === "recurring" ? startsAt : null,
          endsAt: mode === "recurring" ? endsAt : null,
          sendTime,
          daysOfWeek,
          messages: validMessages
        });
        setFeedback({
          type: "success",
          msg: mode === "recurring"
            ? `Programare recurentă salvată (${validMessages.length} ${validMessages.length === 1 ? "mesaj" : "mesaje în rotație"}) la ora ${sendTime}!`
            : "Notificarea programată a fost salvată!"
        });
        if (refreshScheduled) refreshScheduled();
      }

      setMessages([{ title: "", body: "" }]);
      setScheduleName("");
    } catch (err) {
      console.error(err);
      setFeedback({ type: "error", msg: err.message || "A apărut o eroare." });
    } finally {
      setSubmitting(false);
    }
  };

  const sortedNotifications = [...notifications].sort((a, b) => {
    const at = a.createdAt?.toMillis?.() ?? 0;
    const bt = b.createdAt?.toMillis?.() ?? 0;
    return bt - at;
  });

  const segmentLabel = (r) => {
    if (r.segmentType === "city") return `📍 ${r.segmentCity || "Oraș"}`;
    if (r.segmentType === "inactive_30d") return `💤 Inactivi (${r.inactiveDays || 30}z)`;
    if (r.segmentType === "active_customers") return "⭐ Activi";
    if (r.segmentType === "role") return `👥 Rol: ${r.segmentRole}`;
    return "🌍 Toți";
  };

  const notificationColumns = [
    { key: "title", label: "Titlu", sortable: true },
    { key: "body", label: "Mesaj" },
    { key: "segment", label: "Segment", render: (r) => segmentLabel(r) },
    {
      key: "targetScreen",
      label: "Destinație",
      render: (r) => {
        if (r.targetProductId) {
          const prod = products.find((p) => p.id === r.targetProductId);
          return `🧁 ${prod?.name || "Produs"}`;
        }
        if (r.targetTab === "last_hour") return "🍰 Ultima oră";
        if (r.targetTab === "happy") return "⚡ Happy Hour";
        return r.targetScreen || "Offers";
      }
    },
    { key: "sentBy", label: "Sursă", render: (r) => r.sentBy || "Webadmin" },
    {
      key: "recipientsCount",
      label: "Trimise",
      render: (r) => `${r.sentCount ?? r.recipientsCount ?? 0} / ${r.recipientsCount ?? 0}`
    },
    { key: "createdAt", label: "Data", render: (r) => formatDate(r.createdAt) },
    {
      key: "status",
      label: "Status",
      render: (r) => {
        if (r.status === "queued") return <Badge tone="info">În coadă ⏳</Badge>;
        if (r.status === "failed") return <Badge tone="warn">Eroare ⚠️</Badge>;
        return <Badge tone="ok">Trimisă 🟢</Badge>;
      }
    }
  ];

  const scheduledColumns = [
    { key: "name", label: "Campanie / Programare" },
    {
      key: "scheduleType",
      label: "Frecvență",
      render: (r) =>
        r.scheduleType === "recurring"
          ? `🔁 Zilnic/Săpt. la ${r.sendTime || "10:00"}`
          : `📅 O dată (${formatDate(r.scheduledAt)})`
    },
    {
      key: "messages",
      label: "Mesaje",
      render: (r) => `${Array.isArray(r.messages) ? r.messages.length : 1} var. (rulat ${r.totalRuns || 0}×)`
    },
    { key: "segment", label: "Segment", render: (r) => segmentLabel(r) },
    {
      key: "active",
      label: "Stare",
      render: (r) => <Badge tone={r.active ? "ok" : "default"}>{r.active ? "Activă" : "Pauză"}</Badge>
    },
    {
      key: "_actions",
      label: "Acțiuni",
      render: (r) => (
        <div style={{ display: "flex", gap: 6 }}>
          <button
            type="button"
            className="btn btn-xs"
            onClick={async () => {
              await toggleScheduledPush(r.id, !r.active);
              if (refreshScheduled) refreshScheduled();
            }}
          >
            {r.active ? "Pauză" : "Activează"}
          </button>
          <button
            type="button"
            className="btn btn-xs"
            style={{ color: "#b91c1c" }}
            onClick={async () => {
              if (!window.confirm(`Ștergi programarea „${r.name}”?`)) return;
              await deleteScheduledPush(r.id);
              if (refreshScheduled) refreshScheduled();
            }}
          >
            Șterge
          </button>
        </div>
      )
    }
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {/* Header & Automation Status Strip */}
      <div className="card" style={{ padding: 20 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
          <div>
            <h2 style={{ margin: 0 }}>🔔 Centru Notificări Push & Automatizări</h2>
            <p className="muted" style={{ margin: "4px 0 0" }}>
              Dispozitive înregistrate activ: <strong>{activeTokensCount}</strong> · Trimitere securizată prin Firebase Cloud Functions (fus orar Europe/Bucharest).
            </p>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Badge tone="ok">⚡ Auto Happy Hour (-15m)</Badge>
            <Badge tone="ok">🎂 Reminder Precomenzi (-24h)</Badge>
            <Badge tone="ok">👩‍🍳 Push Status KDS</Badge>
          </div>
        </div>
      </div>

      {/* Composer Card */}
      <form className="card" style={{ padding: 20, display: "flex", flexDirection: "column", gap: 16 }} onSubmit={handleSubmit}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {[
              { id: "now", label: "⚡ Trimite acum" },
              { id: "once", label: "📅 Programează o dată" },
              { id: "recurring", label: "🔁 Recurent pe campanie" }
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                className={`btn ${mode === m.id ? "btn-primary" : ""}`}
                onClick={() => setMode(m.id)}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {TEMPLATES.map((tpl) => (
              <button
                key={tpl.label}
                type="button"
                className="btn btn-xs"
                onClick={() => applyTemplate(tpl)}
              >
                {tpl.label}
              </button>
            ))}
          </div>
        </div>

        {/* Scheduling fields */}
        {mode !== "now" && (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12, padding: 14, background: "#f8fafc", borderRadius: 10, border: "1px solid #e2e8f0" }}>
            <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span style={{ fontWeight: 600, fontSize: "0.85rem" }}>Nume programare</span>
              <input
                type="text"
                placeholder="ex. Campanie Paște zilnic 10:30"
                value={scheduleName}
                onChange={(e) => setScheduleName(e.target.value)}
              />
            </label>

            {mode === "once" ? (
              <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <span style={{ fontWeight: 600, fontSize: "0.85rem" }}>Data și ora trimiterii</span>
                <input
                  type="datetime-local"
                  value={scheduledAt}
                  onChange={(e) => setScheduledAt(e.target.value)}
                  required
                />
              </label>
            ) : (
              <>
                <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  <span style={{ fontWeight: 600, fontSize: "0.85rem" }}>Ora trimiterii (RO)</span>
                  <input type="time" value={sendTime} onChange={(e) => setSendTime(e.target.value)} required />
                </label>
                <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  <span style={{ fontWeight: 600, fontSize: "0.85rem" }}>Începe din (opțional)</span>
                  <input type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
                </label>
                <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  <span style={{ fontWeight: 600, fontSize: "0.85rem" }}>Se oprește la (opțional)</span>
                  <input type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} />
                </label>
                <div style={{ gridColumn: "1 / -1", display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <span style={{ fontWeight: 600, fontSize: "0.85rem" }}>Zile active:</span>
                  {DAYS.map((d) => {
                    const active = daysOfWeek.includes(d.id);
                    return (
                      <button
                        key={d.id}
                        type="button"
                        className={`btn btn-xs ${active ? "btn-primary" : ""}`}
                        onClick={() => toggleDay(d.id)}
                      >
                        {d.label}
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}

        {/* Messages (single or rotation list for recurring) */}
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {messages.map((msg, idx) => (
            <div
              key={idx}
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1.6fr auto",
                gap: 10,
                alignItems: "end",
                padding: 12,
                borderRadius: 8,
                border: "1px solid #e5e7eb",
                background: "#fff"
              }}
            >
              <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <span style={{ fontWeight: 600, fontSize: "0.85rem" }}>
                  Titlu {messages.length > 1 ? `#${idx + 1}` : ""}
                </span>
                <input
                  type="text"
                  placeholder="ex. 🍰 Prăjituri proaspete la -40%!"
                  value={msg.title}
                  onChange={(e) => updateMessage(idx, "title", e.target.value)}
                  required={idx === 0}
                />
              </label>

              <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <span style={{ fontWeight: 600, fontSize: "0.85rem" }}>Mesaj notificare</span>
                <input
                  type="text"
                  placeholder="Textul scurt care apare pe ecranul telefonului..."
                  value={msg.body}
                  onChange={(e) => updateMessage(idx, "body", e.target.value)}
                  required={idx === 0}
                />
              </label>

              {messages.length > 1 && (
                <button type="button" className="btn btn-xs" onClick={() => removeMessageVariant(idx)}>
                  ✕
                </button>
              )}
            </div>
          ))}

          {mode === "recurring" && (
            <div>
              <button type="button" className="btn btn-xs" onClick={addMessageVariant}>
                + Adaugă încă o variantă de mesaj (rotație automată zilnică)
              </button>
            </div>
          )}
        </div>

        {/* Destination & Smart Segmentation */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
          <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <span style={{ fontWeight: 600, fontSize: "0.85rem" }}>🎯 Unde se deschide la tap</span>
            <select value={destination} onChange={(e) => setDestination(e.target.value)}>
              {DESTINATIONS.map((d) => (
                <option key={d.value} value={d.value}>{d.label}</option>
              ))}
            </select>
          </label>

          {destination === "Product" && (
            <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span style={{ fontWeight: 600, fontSize: "0.85rem" }}>Alege produsul</span>
              <select value={targetProductId} onChange={(e) => setTargetProductId(e.target.value)} required>
                <option value="">— Selectează produs —</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} ({p.price} RON)</option>
                ))}
              </select>
            </label>
          )}

          {destination === "Category" && (
            <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span style={{ fontWeight: 600, fontSize: "0.85rem" }}>Alege categoria</span>
              <select value={targetCategoryId} onChange={(e) => setTargetCategoryId(e.target.value)} required>
                <option value="">— Selectează categorie —</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.emoji ? `${c.emoji} ` : ""}{c.name}</option>
                ))}
              </select>
            </label>
          )}

          <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <span style={{ fontWeight: 600, fontSize: "0.85rem" }}>🧠 Segmentare inteligentă</span>
            <select value={segmentType} onChange={(e) => setSegmentType(e.target.value)}>
              {SEGMENTS.map((s) => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </select>
          </label>

          {segmentType === "city" && (
            <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span style={{ fontWeight: 600, fontSize: "0.85rem" }}>Oraș țintă</span>
              <select value={segmentCity} onChange={(e) => setSegmentCity(e.target.value)}>
                {uniqueCities.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </label>
          )}

          {segmentType === "inactive_30d" && (
            <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span style={{ fontWeight: 600, fontSize: "0.85rem" }}>Inactivi de cel puțin (zile)</span>
              <input
                type="number"
                min="7"
                max="365"
                value={inactiveDays}
                onChange={(e) => setInactiveDays(Number(e.target.value) || 30)}
              />
            </label>
          )}

          {segmentType === "role" && (
            <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span style={{ fontWeight: 600, fontSize: "0.85rem" }}>Rol țintă</span>
              <select value={segmentRole} onChange={(e) => setSegmentRole(e.target.value)}>
                <option value="customer">Client</option>
                <option value="staff">Staff / Ospătar</option>
                <option value="kitchen">Bucătar / Laborator</option>
                <option value="delivery">Curier</option>
                <option value="admin">Admin</option>
              </select>
            </label>
          )}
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
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting
              ? "Se salvează..."
              : mode === "now"
                ? "🚀 Trimite Notificarea Acum"
                : mode === "once"
                  ? "📅 Salvează Programarea"
                  : "🔁 Salvează Campania Recurentă"}
          </button>
        </div>
      </form>

      {/* Scheduled & Recurring Campaigns Table */}
      <div className="card" style={{ padding: 20 }}>
        <h3 style={{ marginTop: 0 }}>⏰ Programări & Campanii Recurente ({scheduledPushes.length})</h3>
        <DataTable rows={scheduledPushes} columns={scheduledColumns} emptyText="Nu există notificări programate încă." />
      </div>

      {/* History Table */}
      <div className="card" style={{ padding: 20 }}>
        <h3 style={{ marginTop: 0 }}>📜 Istoric Notificări ({sortedNotifications.length})</h3>
        <DataTable rows={sortedNotifications} columns={notificationColumns} emptyText="Nu a fost trimisă nicio notificare încă." />
      </div>
    </div>
  );
}
