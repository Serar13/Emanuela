import { useEffect, useMemo, useState } from "react";
import SettingsCard, { SettingField } from "../components/SettingsCard";
import { fetchDocument, saveDocument } from "../services/firestore";
import { COLLECTIONS } from "../services/collections";

const closedMessageFor = (time) => `Comenzile cu livrare la domiciliu se preiau zilnic până la ora ${time}. Poți comanda în continuare cu ridicare din locație.`;

const DEFAULTS = {
  deliveryEnabled: true,
  deliveryCutoffTime: "12:00",
  deliveryTimezone: "Europe/Bucharest",
  deliveryFee: 15,
  freeDeliveryThreshold: 250,
  deliveryClosedMessage: closedMessageFor("12:00")
};

function getCurrentRomaniaTime() {
  return new Intl.DateTimeFormat("ro-RO", {
    timeZone: "Europe/Bucharest",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).format(new Date());
}

export default function OrderSettings() {
  const [values, setValues] = useState(DEFAULTS);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [currentTime, setCurrentTime] = useState(getCurrentRomaniaTime);

  useEffect(() => {
    fetchDocument(COLLECTIONS.SITE_CONTENT, "orderSettings")
      .then((row) => row && setValues((current) => ({ ...current, ...row })))
      .catch(console.error);
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setCurrentTime(getCurrentRomaniaTime()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const deliveryOpen = useMemo(
    () => values.deliveryEnabled && currentTime < values.deliveryCutoffTime,
    [currentTime, values.deliveryCutoffTime, values.deliveryEnabled]
  );

  const set = (name, value) => setValues((current) => ({ ...current, [name]: value }));
  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setSaved(false);
    try {
      await saveDocument(COLLECTIONS.SITE_CONTENT, "orderSettings", {
        ...values,
        deliveryTimezone: "Europe/Bucharest"
      });
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2500);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="settings-stack">
      <SettingsCard
        title="Livrare la domiciliu"
        description="Controlează până la ce oră pot clienții plasa comenzi pentru livrare. Ridicarea din locație rămâne disponibilă."
        onSubmit={submit}
        busy={busy}
        saved={saved}
      >
        <label className="order-setting-toggle wide">
          <input
            type="checkbox"
            checked={values.deliveryEnabled}
            onChange={(event) => set("deliveryEnabled", event.target.checked)}
          />
          <span>
            <strong>Acceptă livrări la domiciliu</strong>
            <small>Poți opri manual livrarea în orice moment, fără să afectezi comenzile cu ridicare.</small>
          </span>
        </label>

        <SettingField
          label="Ora-limită pentru comenzi cu livrare"
          help="Ora României. După această oră, site-ul și aplicația permit doar ridicarea din locație."
        >
          <input
            type="time"
            value={values.deliveryCutoffTime}
            onChange={(event) => {
              const nextTime = event.target.value;
              setValues((current) => ({
                ...current,
                deliveryCutoffTime: nextTime,
                deliveryClosedMessage: current.deliveryClosedMessage === closedMessageFor(current.deliveryCutoffTime)
                  ? closedMessageFor(nextTime)
                  : current.deliveryClosedMessage
              }));
            }}
            required
          />
        </SettingField>

        <div className={`delivery-status-preview ${deliveryOpen ? "open" : "closed"}`}>
          <span className="delivery-status-dot" />
          <div>
            <strong>{deliveryOpen ? "Livrarea este disponibilă acum" : "Livrarea este închisă acum"}</strong>
            <small>Ora curentă în România: {currentTime} · Limită: {values.deliveryCutoffTime}</small>
          </div>
        </div>

        <SettingField
          label="Mesaj afișat după ora-limită"
          help="Mesajul apare în coș, lângă opțiunea de ridicare."
          wide
        >
          <textarea
            rows="3"
            value={values.deliveryClosedMessage}
            onChange={(event) => set("deliveryClosedMessage", event.target.value)}
          />
        </SettingField>

        <SettingField label="Taxă de livrare (RON)" help="Se aplică sub pragul de livrare gratuită.">
          <input
            type="number"
            min="0"
            step="0.01"
            value={values.deliveryFee}
            onChange={(event) => set("deliveryFee", Number(event.target.value) || 0)}
          />
        </SettingField>

        <SettingField label="Livrare gratuită de la (RON)" help="Pragul este folosit identic pe site și în aplicație.">
          <input
            type="number"
            min="0"
            step="1"
            value={values.freeDeliveryThreshold}
            onChange={(event) => set("freeDeliveryThreshold", Number(event.target.value) || 0)}
          />
        </SettingField>
      </SettingsCard>
    </div>
  );
}
