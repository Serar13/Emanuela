import { useEffect, useMemo, useState } from "react";
import SettingsCard, { SettingField } from "../components/SettingsCard";
import { useCollection } from "../hooks/useCollection";
import { createDoc, fetchDocument, saveDocument, updateDocById } from "../services/firestore";
import { COLLECTIONS } from "../services/collections";
import { Loading } from "../components/ui";
import "./Campaigns.css";

// Campaniile de sezon. Documentul siteContent/seasonalCampaign e citit live de
// aplicația mobilă și de site: temă (zăpadă / ouă de Paște), ecran de pornire,
// banner, zile de ridicare și, la Crăciun, Golden Ticket.
const PRESETS = {
  craciun: {
    label: "Crăciun", emoji: "🎄", effect: "Ninsoare peste aplicație și site, ecran de pornire de iarnă",
    categoryId: "oferta-craciun", categoryName: "Crăciun", categoryIcon: "🎄",
    title: "Oferta de Crăciun",
    orderFrom: "2026-11-29", orderUntil: "2026-12-18",
    pickupDates: "2026-12-22, 2026-12-23, 2026-12-24"
  },
  paste: {
    label: "Paște", emoji: "🐣", effect: "Ouă pictate, lalele și pui care plutesc; ecran de pornire de primăvară",
    categoryId: "oferta-paste", categoryName: "Paște", categoryIcon: "🐣",
    title: "Oferta de Paște",
    // Paștele ortodox 2027: 2 mai. Date de exemplu: confirmă cu echipa.
    orderFrom: "2027-04-12", orderUntil: "2027-04-28",
    pickupDates: "2027-04-29, 2027-04-30, 2027-05-01"
  }
};

const GOLDEN_DEFAULTS = {
  enabled: true,
  appOrdersEligible: true,
  productIds: [],
  prizes: "5.000 · 2.500 · 1.000 lei",
  claimUntil: "2027-01-31",
  whatsapp: "+40 755 047 191",
  email: "officeemalab@gmail.com",
  hashtag: "#GoldenTicketEmanuela",
  rulesUrl: "https://laboratoremanuela.ro/golden-ticket/"
};

const DEFAULTS = {
  active: false,
  theme: "craciun",
  id: "craciun-2026",
  ...PRESETS.craciun,
  showFrom: "",
  showUntil: "",
  goldenTicket: GOLDEN_DEFAULTS
};

const parseDates = (text) =>
  String(text || "").split(/[,\s]+/).map((d) => d.trim()).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d));

// Zilele de ridicare: calendar + etichete, nu text „AAAA-LL-ZZ, separate prin virgulă”
// (ușor de greșit). Valoarea rămâne textul cu virgule, ca la salvare (parseDates).
const ZILE_SCURT = ["Dum", "Lun", "Mar", "Mie", "Joi", "Vin", "Sâm"];
const LUNI_SCURT = ["ian", "feb", "mar", "apr", "mai", "iun", "iul", "aug", "sep", "oct", "noi", "dec"];
const labelForDate = (key) => {
  const [y, m, d] = key.split("-").map(Number);
  const wd = new Date(Date.UTC(y, m - 1, d, 12)).getUTCDay();
  return `${ZILE_SCURT[wd]}, ${d} ${LUNI_SCURT[m - 1]} ${y}`;
};
function DateListField({ value, onChange }) {
  const [draft, setDraft] = useState("");
  const dates = parseDates(value);
  const write = (list) => onChange([...new Set(list)].sort().join(", "));
  return (
    <div className="camp-dates">
      <div className="camp-date-chips">
        {dates.length === 0 && <span className="camp-date-empty">Nicio zi aleasă încă.</span>}
        {dates.map((d) => (
          <span key={d} className="camp-date-chip">
            {labelForDate(d)}
            <button type="button" aria-label={`Scoate ${d}`} onClick={() => write(dates.filter((x) => x !== d))}>×</button>
          </span>
        ))}
      </div>
      <div className="camp-date-add">
        <input type="date" value={draft} onChange={(e) => setDraft(e.target.value)} />
        <button type="button" className="btn" disabled={!draft} onClick={() => { write([...dates, draft]); setDraft(""); }}>
          + Adaugă ziua
        </button>
      </div>
    </div>
  );
}

// Idei de promoții pentru campanie: se creează ca ciorne INACTIVE, adminul le
// verifică și le pornește din „Promoții”.
function promoIdeas(theme, v) {
  const p = PRESETS[theme];
  const start = v.orderFrom ? new Date(`${v.orderFrom}T00:00:00`) : null;
  const end = v.orderUntil ? new Date(`${v.orderUntil}T23:59:59`) : null;
  const base = {
    code: "", requiresCode: false, discountType: "percent", minimumOrder: 0, maximumDiscount: 0,
    maxUses: 0, usedCount: 0, startsAt: start, endsAt: end, activeDays: [1, 2, 3, 4, 5],
    dailyStartTime: "", dailyEndTime: "", targetProductId: null, targetCategoryId: v.categoryId || null,
    remainingQuantity: 0, productExpiryAt: null, active: false, exclusive: false
  };
  return [
    {
      key: `${theme}-happy`, icon: "⚡", name: `Happy Hour de ${p.label.toLowerCase()}`,
      desc: "-15% la produsele campaniei, în zilele lucrătoare, 15:00–18:00. Se aplică automat.",
      doc: { ...base, title: `Happy Hour ${p.label}`, description: `-15% la produsele din ${p.label}, în zilele lucrătoare între 15:00 și 18:00.`, promotionKind: "happy_hour", discountValue: 15, dailyStartTime: "15:00", dailyEndTime: "18:00" }
    },
    {
      key: `${theme}-cod`, icon: "🏷️", name: `Cod ${p.label.toUpperCase().replace("Ă", "A").replace("Ș", "S")}10`,
      desc: "-10% la comenzile de minim 100 lei din campanie, cu cod introdus în coș.",
      doc: { ...base, title: `${p.label}: -10% cu cod`, description: `Cod de reducere pentru comenzile din ${p.label}, minim 100 lei.`, promotionKind: "coupon", requiresCode: true, code: `${p.label.toUpperCase().replace("Ă", "A").replace("Ș", "S")}10`, discountValue: 10, minimumOrder: 100, activeDays: [] }
    },
    {
      key: `${theme}-ultima`, icon: "🍰", name: "Prăjitura de ultimă oră",
      desc: "Lot limitat (10 bucăți) -25% la produsele care expiră curând. Alegi produsul în Promoții.",
      doc: { ...base, title: `${p.label}: ultima oră`, description: "Lot limitat la preț redus, pentru produse cu termen apropiat.", promotionKind: "last_hour", discountValue: 25, remainingQuantity: 10, activeDays: [0, 1, 2, 3, 4, 5, 6], dailyStartTime: "17:00", dailyEndTime: "20:00" }
    },
    {
      key: `${theme}-cadou`, icon: "🎁", name: "Cadou la comenzi mari",
      desc: "-50 lei la comenzile de minim 300 lei din campanie (reducere fixă).",
      doc: { ...base, title: `${p.label}: -50 lei la 300 lei`, description: "Reducere fixă pentru comenzile mari din campanie.", promotionKind: "coupon", requiresCode: true, code: `${theme === "paste" ? "PASTE" : "CRACIUN"}50`, discountType: "fixed", discountValue: 50, minimumOrder: 300, activeDays: [] }
    }
  ];
}

export default function Campaigns() {
  const [values, setValues] = useState(DEFAULTS);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [made, setMade] = useState({});
  const [activeCategory, setActiveCategory] = useState(null); // categoria campaniei pornite acum (ca să o oprim la schimbare)
  const { rows: categories } = useCollection(COLLECTIONS.CATEGORIES, { orderByField: "sortOrder" });
  const { rows: products } = useCollection(COLLECTIONS.PRODUCTS, { orderByField: "sortOrder" });

  useEffect(() => {
    fetchDocument(COLLECTIONS.SITE_CONTENT, "seasonalCampaign")
      .then((row) => {
        if (row && row.active) setActiveCategory(row.categoryId || null);
        if (row) {
          setValues((cur) => ({
            ...cur, ...row,
            pickupDates: Array.isArray(row.pickupDates) ? row.pickupDates.join(", ") : (row.pickupDates || ""),
            goldenTicket: { ...GOLDEN_DEFAULTS, ...(row.goldenTicket || {}) }
          }));
        }
      })
      .catch(console.error)
      .finally(() => setLoaded(true));
  }, []);

  const set = (name, value) => setValues((cur) => ({ ...cur, [name]: value }));
  const setGolden = (name, value) => setValues((cur) => ({ ...cur, goldenTicket: { ...cur.goldenTicket, [name]: value } }));
  const theme = values.theme === "paste" ? "paste" : "craciun";
  const preset = PRESETS[theme];

  const pickTheme = (key) => {
    const p = PRESETS[key];
    setValues((cur) => ({
      ...cur, theme: key, id: `${key}-${(p.orderFrom || "").slice(0, 4)}`, ...p,
      pickupDates: p.pickupDates,
      goldenTicket: key === "craciun" ? { ...cur.goldenTicket } : { ...cur.goldenTicket, enabled: false }
    }));
  };

  const categoryMissing = values.categoryId && !categories.some((c) => c.id === values.categoryId);
  const campaignProducts = useMemo(
    () => products.filter((p) => p.categoryId === values.categoryId),
    [products, values.categoryId]
  );

  // Doar câmpurile pe care le citesc aplicația și site-ul (fără textele de prezentare ale temei).
  const buildDoc = (v) => ({
    active: !!v.active,
    theme: v.theme === "paste" ? "paste" : "craciun",
    id: v.id,
    title: v.title,
    categoryId: v.categoryId,
    orderFrom: v.orderFrom || "",
    orderUntil: v.orderUntil || "",
    pickupDates: parseDates(v.pickupDates),
    showFrom: v.showFrom || "",
    showUntil: v.showUntil || "",
    goldenTicket: v.theme === "paste" ? { ...v.goldenTicket, enabled: false } : v.goldenTicket
  });

  const submit = async (event) => {
    event?.preventDefault();
    setBusy(true);
    setSaved(false);
    try {
      await saveDocument(COLLECTIONS.SITE_CONTENT, "seasonalCampaign", buildDoc(values));
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2500);
    } finally {
      setBusy(false);
    }
  };

  // Categoria și produsele ei apar împreună doar cât campania este pornită.
  const syncCampaignVisibility = async (categoryId, active) => {
    if (!categoryId) return;
    const rows = products.filter((p) => p.categoryId === categoryId && p.active !== active);
    const category = categories.find((item) => item.id === categoryId);
    await Promise.all([
      ...rows.map((p) => updateDocById(COLLECTIONS.PRODUCTS, p.id, { active })),
      ...(category && category.active !== active
        ? [updateDocById(COLLECTIONS.CATEGORIES, categoryId, { active })]
        : [])
    ]);
  };

  const toggleActive = async (next) => {
    const merged = { ...values, active: next };
    setValues(merged);
    setBusy(true);
    try {
      if (next) {
        // Pornești Paștele: scoți din catalog produsele campaniei precedente și le arăți pe ale acesteia.
        if (activeCategory && activeCategory !== merged.categoryId) await syncCampaignVisibility(activeCategory, false);
        await syncCampaignVisibility(merged.categoryId, true);
        setActiveCategory(merged.categoryId);
      } else {
        await syncCampaignVisibility(merged.categoryId, false);
        setActiveCategory(null);
      }
      await saveDocument(COLLECTIONS.SITE_CONTENT, "seasonalCampaign", buildDoc(merged));
    } finally {
      setBusy(false);
    }
  };

  const createCategory = async () => {
    await createDoc(COLLECTIONS.CATEGORIES, {
      name: preset.categoryName, slug: values.categoryId, icon: preset.categoryIcon, sortOrder: 0, active: true
    }, values.categoryId);
  };

  const makeIdea = async (idea) => {
    await createDoc(COLLECTIONS.PROMOTIONS, idea.doc);
    setMade((m) => ({ ...m, [idea.key]: true }));
  };

  if (!loaded) return <Loading />;

  const live = values.active;
  return (
    <div className="settings-stack">
      <SettingsCard
        title="Campanii de sezon"
        description="Alege tema: aplicația și site-ul se îmbracă singure (ninsoare la Crăciun, ouă de Paște), cu ecran de pornire, banner și zile de ridicare. Pornești și oprești când vrei."
        onSubmit={submit}
        busy={busy}
        saved={saved}
      >
        <div className="camp-presets">
          {Object.entries(PRESETS).map(([key, p]) => (
            <button type="button" key={key} className={`camp-preset ${theme === key ? "on" : ""}`} onClick={() => pickTheme(key)}>
              <span className="emoji">{p.emoji}</span>
              <strong>{p.label}</strong>
              <span>{p.effect}</span>
            </button>
          ))}
        </div>

        <div className={`camp-status ${live ? "live" : ""}`}>
          <span className="dot" />
          <div>
            <strong>{live ? `Campania „${values.title}” este ACTIVĂ` : "Nicio campanie activă"}</strong>
            <small>{live ? "Clienții văd tema, bannerul și produsele campaniei acum, în aplicație și pe site." : "Aplicația și site-ul arată normal. Pornirea arată și produsele din categoria campaniei."}</small>
          </div>
          <button
            type="button"
            className={`camp-switch-btn ${live ? "stop" : "go"}`}
            disabled={busy}
            onClick={() => toggleActive(!live)}
          >
            {live ? "⏸ Oprește campania" : "▶ Pornește campania"}
          </button>
        </div>

        <SettingField label="Titlul campaniei" help="Apare în banner și pe ecranul din coș.">
          <input value={values.title || ""} onChange={(e) => set("title", e.target.value)} required />
        </SettingField>
        <SettingField label="Categoria produselor de campanie" help="Produsele din această categorie sunt cele cu zi de ridicare fixă.">
          <select value={values.categoryId || ""} onChange={(e) => set("categoryId", e.target.value)}>
            <option value={preset.categoryId}>{preset.categoryName} ({preset.categoryId})</option>
            {categories.filter((c) => c.id !== preset.categoryId).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </SettingField>
        {categoryMissing && (
          <div className="camp-note">
            Categoria <code>{values.categoryId}</code> nu există încă. <button type="button" className="btn" onClick={createCategory}>Creează categoria „{preset.categoryName}”</button>
            {" "}Apoi adaugă produsele în ea din „Produse”.
          </div>
        )}

        <SettingField label="Comenzi de la" help="Prima zi în care se primesc comenzi pentru campanie.">
          <input type="date" value={values.orderFrom || ""} onChange={(e) => set("orderFrom", e.target.value)} />
        </SettingField>
        <SettingField label="Comenzi până la (inclusiv)" help="După această zi, produsele campaniei nu se mai pot comanda.">
          <input type="date" value={values.orderUntil || ""} onChange={(e) => set("orderUntil", e.target.value)} />
        </SettingField>
        <SettingField label="Zile de ridicare / livrare" help="Alege din calendar zilele în care se pot ridica comenzile campaniei. Clientul alege una dintre ele la coș." wide>
          <DateListField value={values.pickupDates || ""} onChange={(v) => set("pickupDates", v)} />
        </SettingField>
        <SettingField label="Afișează automat de la (opțional)" help="Dacă o completezi, tema apare singură de la această zi, cât timp campania e pornită.">
          <input type="date" value={values.showFrom || ""} onChange={(e) => set("showFrom", e.target.value)} />
        </SettingField>
        <SettingField label="Ascunde automat după (opțional)" help="Tema dispare singură după această zi.">
          <input type="date" value={values.showUntil || ""} onChange={(e) => set("showUntil", e.target.value)} />
        </SettingField>
        {theme === "paste" && (
          <div className="camp-note">Datele propuse pentru Paște sunt un exemplu (Paștele ortodox 2027 cade pe 2 mai). Confirmă perioada reală cu echipa Emanuela.</div>
        )}
      </SettingsCard>

      {theme === "craciun" && (
        <SettingsCard
          title="Golden Ticket de Crăciun"
          description="Campania cu 3 tichete câștigătoare în cutiile asortate Premium și Deluxe. Reguli din regulamentul oficial."
          onSubmit={submit}
          busy={busy}
          saved={saved}
        >
          <label className="order-setting-toggle wide">
            <input type="checkbox" checked={!!values.goldenTicket.enabled} onChange={(e) => setGolden("enabled", e.target.checked)} />
            <span><strong>Arată Golden Ticket în aplicație</strong><small>Cardul din „Oferte” și tabul „Ticket” pentru staff.</small></span>
          </label>
          <label className="order-setting-toggle wide">
            <input type="checkbox" checked={!!values.goldenTicket.appOrdersEligible} onChange={(e) => setGolden("appOrdersEligible", e.target.checked)} />
            <span>
              <strong>Comenzile din aplicație participă la tragere</strong>
              <small>Tichetele sunt și în comenzile din aplicație. Regulamentul de pe site numește site-ul și locațiile, deci publică un act adițional pe laboratoremanuela.ro înainte să pornești campania.</small>
            </span>
          </label>
          <SettingField label="Produse cu tichet" help="Cutiile care pot ascunde un Golden Ticket." wide>
            <div className="camp-checks">
              {campaignProducts.length === 0 && <small>Nu există produse în categoria campaniei.</small>}
              {campaignProducts.map((p) => (
                <label key={p.id}>
                  <input
                    type="checkbox"
                    checked={values.goldenTicket.productIds.includes(p.id)}
                    onChange={(e) => setGolden("productIds", e.target.checked
                      ? [...values.goldenTicket.productIds, p.id]
                      : values.goldenTicket.productIds.filter((x) => x !== p.id))}
                  />
                  {p.name}
                </label>
              ))}
            </div>
          </SettingField>
          <SettingField label="Premii (text afișat)"><input value={values.goldenTicket.prizes} onChange={(e) => setGolden("prizes", e.target.value)} /></SettingField>
          <SettingField label="Termen de revendicare"><input type="date" value={values.goldenTicket.claimUntil} onChange={(e) => setGolden("claimUntil", e.target.value)} /></SettingField>
          <SettingField label="WhatsApp"><input value={values.goldenTicket.whatsapp} onChange={(e) => setGolden("whatsapp", e.target.value)} /></SettingField>
          <SettingField label="E-mail"><input value={values.goldenTicket.email} onChange={(e) => setGolden("email", e.target.value)} /></SettingField>
          <SettingField label="Hashtag"><input value={values.goldenTicket.hashtag} onChange={(e) => setGolden("hashtag", e.target.value)} /></SettingField>
          <SettingField label="Link regulament"><input value={values.goldenTicket.rulesUrl} onChange={(e) => setGolden("rulesUrl", e.target.value)} /></SettingField>
        </SettingsCard>
      )}

      <SettingsCard
        title={`Idei de promoții pentru ${preset.label}`}
        description="Un click creează promoția ca ciornă INACTIVĂ, cu datele campaniei. O verifici și o pornești din „Promoții”."
        onSubmit={(e) => e.preventDefault()}
        busy={false}
        saved={false}
      >
        <div className="camp-ideas">
          {promoIdeas(theme, values).map((idea) => (
            <div className="camp-idea" key={idea.key}>
              <div>
                <h4>{idea.icon} {idea.name}</h4>
                <p>{idea.desc}</p>
              </div>
              {made[idea.key]
                ? <span className="made">✓ Creată (inactivă)</span>
                : <button type="button" className="btn" onClick={() => makeIdea(idea)}>Creează ciornă</button>}
            </div>
          ))}
        </div>
      </SettingsCard>
    </div>
  );
}
