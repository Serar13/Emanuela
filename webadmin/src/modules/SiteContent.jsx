import { useEffect, useState } from "react";
import ImageInput from "../components/ImageInput";
import SettingsCard, { SettingField } from "../components/SettingsCard";
import { fetchDocument, saveDocument } from "../services/firestore";
import { COLLECTIONS } from "../services/collections";

const HOME_DEFAULTS = {
  heroImage: "/images/hero-events-wide.jpeg",
  collection1Image: "/images/editorial/cake-square-02.jpeg",
  collection2Image: "/images/candy-bar-01.png",
  collection3Image: "/images/editorial/event-wide.jpeg",
  storyImage: "/images/editorial/atelier-seasonal.jpg",
  eventImage: "/images/candy-bar-01.png",
  eventDetailImage: "/images/wedding-cake-flowers.jpg"
};

const GLOBAL_DEFAULTS = {
  brandDescription: "Laborator de prăjituri din Târgu Mureș — torturi, candy bar și deserturi fine pentru fiecare moment special.",
  eventsPhone: "0755 047 191",
  contactEmail: "",
  facebookUrl: "https://www.facebook.com/laboratoremanuela/",
  instagramUrl: "https://www.instagram.com/laboratoremanuela/",
  appStoreUrl: "https://apps.apple.com/ro/app/laborator-emanuela",
  playStoreUrl: "https://play.google.com/store/apps/details?id=ro.laboratoremanuela.app",
  appStorePublished: false,
  playStorePublished: false
};

function useSettings(id, defaults) {
  const [values, setValues] = useState(defaults);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    fetchDocument(COLLECTIONS.SITE_CONTENT, id)
      .then((row) => row && setValues((current) => ({ ...current, ...row })))
      .catch(console.error);
  }, [id]);
  const set = (name, value) => setValues((current) => ({ ...current, [name]: value }));
  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setSaved(false);
    try {
      await saveDocument(COLLECTIONS.SITE_CONTENT, id, values);
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2500);
    } finally {
      setBusy(false);
    }
  };
  return { values, set, busy, saved, submit };
}

function Text({ model, name, label, wide, multiline, help }) {
  const Tag = multiline ? "textarea" : "input";
  return (
    <SettingField label={label} wide={wide} help={help}>
      <Tag value={model.values[name] || ""} rows={multiline ? 4 : undefined} onChange={(e) => model.set(name, e.target.value)} />
    </SettingField>
  );
}

function Image({ model, name, label }) {
  return (
    <SettingField label={label} wide>
      <ImageInput folder="site-content" value={model.values[name]} onChange={(value) => model.set(name, value)} />
    </SettingField>
  );
}

export default function SiteContent() {
  const home = useSettings("home", HOME_DEFAULTS);
  const global = useSettings("global", GLOBAL_DEFAULTS);
  return (
    <div className="settings-stack">
      <SettingsCard title="Imagini homepage" description="Schimbă fotografiile site-ului. Textele sunt traduse automat în română, engleză și maghiară." onSubmit={home.submit} busy={home.busy} saved={home.saved}>
        <Image model={home} name="heroImage" label="Imagine hero principală" />
        {[1, 2, 3].map((index) => <div className="setting-group" key={index}><h3>Colecția {index}</h3><Image model={home} name={`collection${index}Image`} label="Imagine" /></div>)}
        <div className="setting-group"><h3>Povestea laboratorului</h3><Image model={home} name="storyImage" label="Imagine" /></div>
        <div className="setting-group"><h3>Secțiunea evenimente</h3><Image model={home} name="eventImage" label="Imagine principală" /><Image model={home} name="eventDetailImage" label="Imagine secundară" /></div>
      </SettingsCard>

      <SettingsCard title="Date globale" description="Contact, social media și linkurile aplicației." onSubmit={global.submit} busy={global.busy} saved={global.saved}>
        <Text model={global} name="brandDescription" label="Descriere brand" wide multiline />
        <Text model={global} name="eventsPhone" label="Telefon evenimente" />
        <Text model={global} name="contactEmail" label="Email contact" />
        <Text model={global} name="facebookUrl" label="Facebook" wide />
        <Text model={global} name="instagramUrl" label="Instagram" wide />
        <Text model={global} name="appStoreUrl" label="App Store" wide />
        <SettingField label="Publicare App Store" wide help="Activează numai după ce pagina aplicației este publică și linkul a fost verificat.">
          <label className="checkbox-row">
            <input type="checkbox" checked={Boolean(global.values.appStorePublished)} onChange={(event) => global.set("appStorePublished", event.target.checked)} />
            Afișează butonul activ App Store pe site
          </label>
        </SettingField>
        <Text model={global} name="playStoreUrl" label="Google Play" wide />
        <SettingField label="Publicare Google Play" wide help="Activează numai după ce pagina aplicației este publică și linkul a fost verificat.">
          <label className="checkbox-row">
            <input type="checkbox" checked={Boolean(global.values.playStorePublished)} onChange={(event) => global.set("playStorePublished", event.target.checked)} />
            Afișează butonul activ Google Play pe site
          </label>
        </SettingField>
      </SettingsCard>
    </div>
  );
}
