import { useCallback, useEffect, useRef, useState } from 'react';
import { roles, cases, casesFor } from './cases.js';
import { PhoneDriver, StepFailed, Cancelled } from './driver.js';
import Icon from './icons.jsx';
import Snow from './Snow.jsx';

const BROWSER_W = 1280;
const BROWSER_H = 800;
const PHONE_W = 390;
const PHONE_H = 844;

const readHash = () => window.location.hash.replace(/^#/, '');
const filmMode = readHash().startsWith('film=');

// Adresa aplicației din telefon: rolul, tema și dacă lumea se păstrează.
// Ceasul telefonului e fixat: regulile pe oră (livrare până la 12:00) și pe
// dată (comenzile de Crăciun până pe 18 decembrie) arată la fel oricând.
// La fiecare deschidere a scenei, lumea de probă începe de la zero (nu rămân urmele altei vizionări).
try { sessionStorage.removeItem('emanuela-prototip-lume'); } catch (e) { /* ignorăm */ }

export const PHONE_CLOCK = '2026-12-10T09:30';
export const PASTE_CLOCK = '2027-04-20T16:00';
const clockFor = (campaign) => (campaign === 'paste' ? PASTE_CLOCK : PHONE_CLOCK);
const appUrl = (role, { theme, keep, clock, campaign }) =>
  `/app/?n=${Date.now()}#rol=${role}&tema=${theme}&lume=${keep ? 'pastreaza' : 'nou'}&campanie=${campaign}&ceas=${clock || clockFor(campaign)}`;

// Adresa site-ului / webadmin-ului demo: același „univers” de date ca telefonul (sessionStorage).
const browserUrl = (device, { campaign, keep, clock }) => {
  const role = device === 'admin' ? 'admin' : 'client';
  const section = device === 'admin' ? '&sectiune=campaigns' : '';
  return `/${device}/${device === 'site' ? '' : ''}#rol=${role}&campanie=${campaign}&lume=${keep ? 'pastreaza' : 'nou'}&ceas=${clock || clockFor(campaign)}${section}&n=${Date.now()}`;
};

const CLOCK_LABEL = {
  '2026-12-10T09:30': 'joi, 10 decembrie 2026, 09:30',
  '2026-12-19T10:00': 'sâmbătă, 19 decembrie 2026, 10:00',
  '2027-04-20T16:00': 'marți, 20 aprilie 2027, 16:00',
  '2027-04-22T10:00': 'joi, 22 aprilie 2027, 10:00',
  '2027-04-30T10:00': 'vineri, 30 aprilie 2027, 10:00',
};

function useBrowserFit(ref) {
  const [scale, setScale] = useState(0.7);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const fit = () => {
      const r = el.getBoundingClientRect();
      // Pe ecrane înguste fereastra nu se micșorează (ar fi ilizibilă): apare la mărimea ecranului.
      if (window.innerWidth <= 760) { setScale(0); return; }
      setScale(Math.max(0.3, Math.min((r.width - 32) / BROWSER_W, (r.height - 150) / (BROWSER_H + 44), 1)));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return scale;
}

function useFit(ref) {
  const [scale, setScale] = useState(0.8);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const fit = () => {
      const r = el.getBoundingClientRect();
      const film = readHash().startsWith('film=');
      const s = film
        ? Math.min((r.height - 40) / (PHONE_H + 54), (r.width - 32) / (PHONE_W + 28), 1.15)
        : Math.min((r.height - 168) / (PHONE_H + 54), (r.width - 32) / (PHONE_W + 28), 1);
      setScale(Math.max(0.42, s));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return scale;
}

export default function Stage() {
  const [view, setView] = useState('roles'); // roles | role | case
  const [roleId, setRoleId] = useState(null);
  const [caseId, setCaseId] = useState(null);
  const [theme, setTheme] = useState('light');
  const [campaign, setCampaign] = useState('craciun'); // campania pornită „din webadmin”
  const [device, setDevice] = useState('phone'); // phone | site | admin
  const [snow, setSnow] = useState(() => !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const [phoneRole, setPhoneRole] = useState(null);
  const [steps, setSteps] = useState([]); // {status: todo|now|done|fail, error}
  const [runState, setRunState] = useState('idle'); // idle | loading | running | paused | done | failed | stopped
  const [finger, setFinger] = useState({ x: 195, y: 640, down: false, visible: false });
  const [verify, setVerify] = useState(null); // rezultatele #verificare

  const frameRef = useRef(null);
  const browserRef = useRef(null);
  const areaRef = useRef(null);
  const driverRef = useRef(null);
  const scale = useFit(areaRef);
  const bscale = useBrowserFit(areaRef);

  const role = roles.find((r) => r.id === roleId);
  const current = cases.find((c) => c.id === caseId);
  // Un caz poate cere propria campanie (cele de Paște); altfel e cea aleasă în panou.
  const activeCampaign = (view === 'case' && current?.campaign) || campaign;

  const loadPhone = useCallback((role, opts) => {
    const frame = frameRef.current;
    setPhoneRole(role);
    return new Promise((resolve) => {
      const done = () => {
        frame.removeEventListener('load', done);
        resolve();
      };
      frame.addEventListener('load', done);
      frame.src = appUrl(role, opts);
    });
  }, []);

  const stopDriver = () => {
    if (driverRef.current) {
      driverRef.current.cancelled = true;
      driverRef.current = null;
    }
    setFinger((f) => ({ ...f, visible: false, down: false }));
  };

  /** Joacă un caz pe telefon. Întoarce null dacă a mers, altfel mesajul de eroare. */
  const play = useCallback(
    async (c, { fast = false } = {}) => {
      stopDriver();
      const d = new PhoneDriver({ frame: frameRef.current, onFinger: setFinger });
      d.fast = fast;
      driverRef.current = d;
      setSteps(c.steps.map(() => ({ status: 'todo' })));
      setRunState('loading');
      const startRole = c.as || c.role;
      const run = {
        switchRole: async (r, ready) => {
          d.hideFinger();
          await loadPhone(r, { theme, keep: true, clock: c.clock, campaign: c.campaign || campaign });
          await d.expect(ready, { timeout: 15000 });
          await d.wait(500);
        },
      };
      let i = 0;
      try {
        await loadPhone(startRole, { theme, keep: false, clock: c.clock, campaign: c.campaign || campaign });
        await d.expect(c.ready, { timeout: 15000 });
        await d.wait(600);
        setRunState('running');
        if (filmMode) console.log('FILM RUN');
        for (i = 0; i < c.steps.length; i++) {
          const step = c.steps[i];
          const idx = i;
          setSteps((s) => s.map((x, k) => (k === idx ? { status: 'now' } : x)));
          await step.act(d, run);
          d.hideFinger();
          // În video, fiecare pas stă mai mult pe ecran, ca textul să poată fi citit.
          await d.wait((step.hold ?? 2200) * (filmMode ? 1.7 : 1), { skippable: true });
          setSteps((s) => s.map((x, k) => (k === idx ? { status: 'done' } : x)));
        }
        d.hideFinger();
        setRunState('done');
        return null;
      } catch (e) {
        if (e instanceof Cancelled) return 'oprit';
        const msg = e instanceof StepFailed ? e.message : String(e && e.message ? e.message : e);
        const idx = i;
        setSteps((s) => s.map((x, k) => (k === idx ? { status: 'fail', error: msg } : x)));
        setRunState('failed');
        d.hideFinger();
        return `pasul ${i + 1}: ${msg}`;
      }
    },
    [loadPhone, theme],
  );

  // Pe ecrane înguste panoul e deasupra telefonului: după ce alegi ceva, ducem privirea la telefon.
  const showPhone = () => {
    if (window.innerWidth <= 760) setTimeout(() => areaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120);
  };

  const openCase = (c) => {
    showPhone();
    setDevice('phone');
    setCaseId(c.id);
    setView('case');
    play(c);
  };

  // Un rol poate porni telefonul ca alt cont (de ex. „Crăciun” pornește ca client).
  const phoneFor = (id) => roles.find((x) => x.id === id)?.phone || id;

  const explore = async (r) => {
    stopDriver();
    setCaseId(null);
    setRunState('idle');
    await loadPhone(phoneFor(r), { theme, keep: adminTouched.current, campaign });
  };

  const pickRole = (r) => {
    showPhone();
    setDevice('phone');
    setRoleId(r.id);
    setView('role');
    explore(r.id);
  };

  // Site / webadmin: se încarcă la schimbarea dispozitivului (păstrând lumea) sau a campaniei (lume nouă).
  const firstDevice = useRef(true);
  const phoneRoleRef = useRef(null);
  phoneRoleRef.current = phoneRole;
  const adminTouched = useRef(false); // adminul a schimbat ceva: telefonul și site-ul păstrează lumea
  const lastBrowserCampaign = useRef(campaign);
  useEffect(() => {
    const changed = lastBrowserCampaign.current !== campaign;
    lastBrowserCampaign.current = campaign;
    if (changed) adminTouched.current = false;
    if (device === 'admin') adminTouched.current = true;
    if (device === 'phone') {
      // Înapoi pe telefon: se reîncarcă cu lumea de acum (de ex. campania oprită din webadmin).
      if (phoneRoleRef.current && !firstDevice.current) loadPhone(phoneRoleRef.current, { theme, keep: adminTouched.current, campaign });
      firstDevice.current = false;
      return;
    }
    firstDevice.current = false;
    const f = browserRef.current;
    if (f) f.src = browserUrl(device, { campaign, keep: !changed });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [device, campaign]);

  // Tema se schimbă pe loc: reîncarcă telefonul (sau cazul de la capăt).
  const toggleTheme = () => setTheme((t) => (t === 'light' ? 'dark' : 'light'));
  const firstTheme = useRef(true);
  useEffect(() => {
    if (firstTheme.current) {
      firstTheme.current = false;
      return;
    }
    if (view === 'case' && current) play(current);
    else if (phoneRole) loadPhone(phoneRole, { theme, keep: false, campaign });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme, campaign]);

  // #film=<caz>: un singur caz, în ritm normal, pe scena curățată pentru filmare
  // (video-ul de prezentare). Scrie în consolă FILM START / FILM DONE / FILM FAIL.
  useEffect(() => {
    const h = readHash();
    if (!h.startsWith('film=')) return;
    const c = cases.find((x) => x.id === h.slice(5).split('&')[0]);
    if (!c) { console.log('FILM FAIL caz necunoscut'); return; }
    (async () => {
      setRoleId(c.role);
      setCaseId(c.id);
      setView('case');
      await new Promise((r) => setTimeout(r, 400));
      console.log('FILM START');
      const err = await play(c);
      await new Promise((r) => setTimeout(r, 1500));
      console.log(err ? `FILM FAIL ${err}` : 'FILM DONE');
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // #verificare: joacă toate cazurile repede și scrie în consolă VERIFY OK/FAIL.
  useEffect(() => {
    const h = readHash();
    if (!h.startsWith('verificare')) return;
    const only = h.split(':')[1]?.split(',');
    const list = cases.filter((c) => !only || only.includes(c.id));
    (async () => {
      const results = [];
      for (const c of list) {
        setRoleId(c.role);
        setCaseId(c.id);
        setView('case');
        const err = await play(c, { fast: true });
        results.push({ id: c.id, ok: !err, err });
        console.log(err ? `VERIFY FAIL ${c.id}: ${err}` : `VERIFY OK ${c.id}`);
        setVerify([...results]);
      }
      console.log(`VERIFY DONE ${results.filter((r) => r.ok).length}/${results.length}`);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const back = () => {
    stopDriver();
    if (view === 'case') {
      setView('role');
      setCaseId(null);
      setRunState('idle');
    } else {
      setView('roles');
      setRoleId(null);
    }
  };

  const togglePause = () => {
    const d = driverRef.current;
    if (!d) return;
    d.paused = !d.paused;
    setRunState(d.paused ? 'paused' : 'running');
  };
  const nextStep = () => driverRef.current?.skip?.();
  const stop = () => {
    stopDriver();
    setRunState('stopped');
  };

  const roleCases = roleId ? casesFor(roleId) : [];
  const running = runState === 'running' || runState === 'paused' || runState === 'loading';

  return (
    <div className={`stage ${snow && activeCampaign === 'craciun' ? 'winter' : ''} ${snow && activeCampaign === 'paste' ? 'spring' : ''} ${readHash().startsWith('film=') ? 'film' : ''}`}>
      <aside className="panel">
        <header className="panel-head">
          <img src="/images/logo-emanuela-light.png" alt="Laborator Emanuela" className="logo" />
          <h1>{(readHash().match(/capitol=([^&]+)/) || [])[1] ? decodeURIComponent(readHash().match(/capitol=([^&]+)/)[1]) : 'Prototip interactiv'}</h1>
          <p>
            Aplicația Laborator Emanuela, cea reală, pe date de probă. Alege cine ești: te plimbi singur prin
            aplicație sau urmărești un caz, pas cu pas. Nu se trimite și nu se plătește nimic.
          </p>
        </header>

        <div className="panel-body">
          {verify && (
            <div className="verify">
              <strong>Verificare:</strong> {verify.filter((r) => r.ok).length}/{verify.length} cazuri trec
              {verify.filter((r) => !r.ok).map((r) => (
                <div key={r.id} className="verify-fail">{r.id}: {r.err}</div>
              ))}
            </div>
          )}

          {view === 'roles' && (
            <>
              <div className="eyebrow">Alege cine ești</div>
              {roles.map((r) => {
                const n = casesFor(r.id).length;
                return (
                  <button key={r.id} className={`card ${r.season ? 'season' : ''} ${r.id === 'paste' ? 'paste' : ''}`} onClick={() => pickRole(r)}>
                    <span className="card-icon">{r.emoji ? <span className="card-emoji">{r.emoji}</span> : <Icon name={r.icon} />}</span>
                    <span className="card-text">
                      <span className="card-title">{r.title}</span>
                      <span className="card-sub">{r.who}</span>
                      <span className="card-meta">{n} {n === 1 ? 'caz' : 'cazuri'} · plimbare liberă</span>
                    </span>
                    <Icon name="chevron" size={18} className="card-go" />
                  </button>
                );
              })}
            </>
          )}

          {view === 'role' && role && (
            <>
              <button className="link-back" onClick={back}><Icon name="back" size={16} /> Toate rolurile</button>
              <div className="role-head">
                <span className="card-icon big"><Icon name={role.icon} size={22} /></span>
                <h2>{role.title}</h2>
              </div>
              <p className="muted">{role.who}</p>
              <button className="btn-primary wide" onClick={() => explore(role.id)}>
                <Icon name="compass" size={18} /> Explorează liber aplicația
              </button>
              <div className="eyebrow">Cazuri pentru {role.title.toLowerCase()}</div>
              {roleCases.map((c) => (
                <button key={c.id} className="card compact" onClick={() => openCase(c)}>
                  <span className="card-icon"><Icon name={c.icon} /></span>
                  <span className="card-text">
                    <span className="card-title">{c.title}</span>
                    <span className="card-sub">{c.who}</span>
                  </span>
                  <Icon name="play" size={22} className="card-play" />
                </button>
              ))}
            </>
          )}

          {view === 'case' && current && (
            <>
              <button className="link-back" onClick={back}>
                <Icon name="back" size={16} /> Cazurile pentru {roles.find((r) => r.id === current.role)?.title.toLowerCase()}
              </button>
              <h2 className="case-title">{current.title}</h2>
              <p className="muted">{current.who}</p>
              <div className="controls">
                {running ? (
                  <>
                    <button className="btn-primary" onClick={togglePause}>
                      <Icon name={runState === 'paused' ? 'play' : 'pause'} size={16} />
                      {runState === 'paused' ? 'Continuă' : 'Pauză'}
                    </button>
                    <button className="btn-ghost" onClick={nextStep}><Icon name="next" size={14} /> Pasul următor</button>
                    <button className="btn-ghost" onClick={stop}><Icon name="stop" size={14} /> Oprește</button>
                  </>
                ) : (
                  <button className="btn-primary" onClick={() => play(current)}>
                    <Icon name="restart" size={16} /> De la capăt
                  </button>
                )}
              </div>
              {runState === 'stopped' && <p className="hint">Oprit. Telefonul e al tău: continuă cu mâna ta.</p>}
              {runState === 'done' && <p className="hint ok">Gata. Poți continua singur pe telefon.</p>}
              <ol className="steps">
                {current.steps.map((s, i) => {
                  const st = steps[i]?.status || 'todo';
                  return (
                    <li key={s.title} className={`step ${st}`}>
                      <span className="step-n">
                        {st === 'done' ? <Icon name="check" size={14} stroke={2.6} /> : st === 'fail' ? <Icon name="x" size={14} stroke={2.6} /> : i + 1}
                      </span>
                      <span className="step-text">
                        <span className="step-title">{s.title}</span>
                        {(st === 'now' || st === 'fail') && <span className="step-body">{s.body}</span>}
                        {st === 'fail' && <span className="step-error">Nu a mers: {steps[i].error}</span>}
                      </span>
                    </li>
                  );
                })}
              </ol>
            </>
          )}

          <div className="settings seg-block">
            <div style={{ width: '100%' }}>
              <div className="seg-title">Campania pornită din webadmin</div>
              <div className="seg-sub">Telefonul și site-ul se îmbracă singure: ninsoare, ouă de Paște sau normal.</div>
              <div className="seg" role="group" aria-label="Campania activă">
                {[['craciun', '🎄 Crăciun'], ['paste', '🐣 Paște'], ['nimic', 'Niciuna']].map(([id, label]) => (
                  <button key={id} className={campaign === id ? 'on' : ''} onClick={() => setCampaign(id)}>{label}</button>
                ))}
              </div>
            </div>
          </div>
          <div className="settings settings-tight">
            <div>
              <div className="settings-title">Decor de sezon ❄️🐣</div>
              <div className="settings-sub">Zăpadă (Crăciun) sau ouă (Paște) în jurul telefonului; nu atinge aplicația.</div>
            </div>
            <button
              className={`switch ${snow ? 'on' : ''}`}
              role="switch"
              aria-checked={snow}
              aria-label="Decor de sezon"
              onClick={() => setSnow((v) => !v)}
            />
          </div>
          <div className="settings settings-tight">
            <div>
              <div className="settings-title">Mod întunecat</div>
              <div className="settings-sub">Cum arată aplicația când telefonul e setat pe dark.</div>
            </div>
            <button
              className={`switch ${theme === 'dark' ? 'on' : ''}`}
              role="switch"
              aria-checked={theme === 'dark'}
              aria-label="Mod întunecat"
              onClick={toggleTheme}
            />
          </div>
          <p className="fineprint">
            Ora telefonului e fixată: {CLOCK_LABEL[current?.clock || clockFor(activeCampaign)]}.
          </p>
          <p className="fineprint">
            Datele sunt de probă și stau doar în această pagină: catalogul, locațiile și prețurile vin din
            datele inițiale ale proiectului; clienții, comenzile și mesele sunt fictive.
          </p>
        </div>
      </aside>

      <main className="area" ref={areaRef}>
        {snow && activeCampaign !== 'nimic' && <Snow mode={activeCampaign === 'paste' ? 'eggs' : 'snow'} />}
        <div className="device-tabs" role="tablist" aria-label="Alege ce vezi">
          {[['phone', '📱 Aplicația'], ['site', '🌐 Site-ul'], ['admin', '🛠️ Webadmin']].map(([id, label]) => (
            <button key={id} role="tab" aria-selected={device === id} className={device === id ? 'on' : ''} onClick={() => setDevice(id)}>{label}</button>
          ))}
        </div>
        {device === 'admin' && <p className="device-hint">Pornește sau oprește o campanie, apoi treci pe <b>Aplicația</b> sau <b>Site-ul</b>: se schimbă pe loc.</p>}
        {device !== 'phone' && (
          <div
            className={`browser-wrap ${bscale === 0 ? 'fluid' : ''}`}
            style={bscale === 0 ? undefined : { width: BROWSER_W * bscale, height: (BROWSER_H + 44) * bscale }}
          >
            <div className="browser" style={bscale === 0 ? undefined : { transform: `scale(${bscale})` }}>
              <div className="browser-bar">
                <span className="dots"><i /><i /><i /></span>
                <span className="url">{device === 'admin' ? 'laborator-emanuela-admin.web.app' : 'laborator-emanuela.web.app'}</span>
                <span className="demo-tag">PROTOTIP · DATE DE PROBĂ</span>
              </div>
              <iframe ref={browserRef} title={device === 'admin' ? 'Webadmin Laborator Emanuela' : 'Site Laborator Emanuela'} src="about:blank" />
            </div>
          </div>
        )}
        <div className="phone-wrap" style={{ display: device === 'phone' ? undefined : 'none', width: (PHONE_W + 28) * scale, height: (PHONE_H + 54) * scale }}>
          <div className="phone" style={{ transform: `scale(${scale})` }}>
            <div className="phone-label">PROTOTIP · DATE DE PROBĂ</div>
            <div className="screen">
              <iframe ref={frameRef} title="Aplicația Laborator Emanuela" src="about:blank" />
              {!phoneRole && (
                <div className="placeholder">
                  <img src="/images/logo-emanuela.webp" alt="" />
                  <h3>Alege un rol din listă</h3>
                  <p>Vezi aplicația așa cum o vede el: te plimbi singur sau urmărești un caz.</p>
                </div>
              )}
              <div
                className={`finger ${finger.visible ? 'on' : ''} ${finger.down ? 'down' : ''}`}
                style={{ transform: `translate(${finger.x - 22}px, ${finger.y - 22}px)` }}
              />
            </div>
          </div>
        </div>
        <div className="caption">{device === 'admin' ? 'Webadmin · Campanii' : device === 'site' ? 'Site-ul Laborator Emanuela' : current ? current.title : role ? role.title : ' '}</div>
      </main>
    </div>
  );
}
