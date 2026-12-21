# Prototipul interactiv Laborator Emanuela

Aplicația mobilă **reală** (`mobile/`), construită pentru web și pusă într-un
telefon, pe un Firebase **fals, în memorie**. Nimic nu iese din browser: nu se
scrie în `emanuela-da572`, nu se trimite și nu se plătește nimic. Aceeași rețetă
ca prototipurile SRATS și SmartStudent: roluri → cazuri → pași, iar un „deget”
apasă pe elementele reale ale aplicației.

| Unde | Ce e |
| --- | --- |
| `fakes/` | Firebase fals (Auth, Firestore, Storage), `Alert` vizibil pe web, lumea de probă (`world.js`) |
| `app-overlay/metro.config.js` | Leagă `firebase/*` de `fakes/`; orice alt import Firebase oprește build-ul |
| `build-app.sh` | Copiază `mobile/` în `.work/` (originalul rămâne neatins), adaugă suportul web, exportă în `dist/app` |
| `src/` | Scena: panoul din stânga, rama telefonului, driverul degetului (`driver.js`), cazurile (`cases.js`) |

Rolul vine din adresa aplicației (`/app/#rol=client|guest|kitchen|staff|delivery|admin`).
Cazurile care trec prin mai multe roluri păstrează lumea între reîncărcări (`#lume=pastreaza`).

Ceasul telefonului e fixat (`#ceas=2026-12-10T09:30`, joi dimineața, în campania de Crăciun),
ca regulile pe oră și dată (livrare până la 12:00, comenzi de Crăciun până pe 18 decembrie)
să arate la fel oricând. Un caz își poate alege alt ceas (`clock` în `cases.js`).
Camera (`expo-camera`) e înlocuită: codul de ridicare se scrie de mână. Orice `fetch`
spre alt domeniu e blocat în telefon. Zăpada din scenă e doar decor (întrerupător în panou).

Crăciun 2026: categoria, produsele și prețurile de pe laboratoremanuela.ro, locația din Cluj
și documentul `siteContent/seasonalCampaign` sunt DOAR în lumea prototipului (`fakes/world.js`),
nu în `seed/`. În producție campania pornește oprită până o activează adminul.

## Build și rulare locală

```bash
cd prototype
npm install
npm run build          # aplicația (expo export) + scena (vite)
cp -R public/images dist/   # doar dacă lipsesc pozele (vite le copiază oricum)
python3 -m http.server 4610 -d dist
```

Deschide http://localhost:4610.

## Verificare automată

`http://localhost:4610/#verificare` joacă toate cazurile repede și scrie în
consolă `VERIFY OK/FAIL <caz>` și la final `VERIFY DONE n/n`. Doar unele:
`#verificare:ridicare,kds`. **Fila trebuie să fie vizibilă**, altfel animațiile
(modalele care urcă) nu rulează și pașii pică.

## Publicare (canal de previzualizare, nu site-ul real)

**Link:** https://laborator-emanuela--prototip-7ttqatij.web.app — republicat 2026-12-21, expiră 2027-01-20.
Republicarea cu aceeași comandă păstrează linkul și reînnoiește expirarea.

```bash
firebase hosting:channel:deploy prototip --config prototype/firebase.prototip.json \
  --project emanuela-da572 --expires 14d
```

Doar `hosting:channel:deploy`, niciodată `deploy` simplu (ar urca peste site).

## Un caz nou

În `src/cases.js`: rol, titlu, `ready` (textul care apare când aplicația a
pornit) și pași. Un pas apasă pe text (`d.tap`), pe butonul fără text de lângă
un text (`d.tapNear`), scrie (`d.type` după placeholder), derulează
(`d.scrollTo`) și verifică (`d.expect`). Dacă nu găsește ce trebuie, pasul pică
vizibil — nu trece pe tăcute.

## Ce s-a adăugat în aplicația reală pentru Crăciun

Fișierele noi: `mobile/components/{SeasonalCampaign,GoldenTicket,CandyBarRequest}.js`,
`mobile/services/seasonalCampaign.js`. Atinse (mici cârlige): `AppContext.js`, `HomeScreen.js`,
`OffersScreen.js`, `StaffPortalScreen.js`, `services/collections.js`, `site/firestore.rules`
(regula `goldenTicketClaims`, NEPUBLICATĂ). `patches/campanii.patch` conține doar
modificările mele (mobile, webadmin, site, reguli), separate de restul lucrului necomis.
Campania se citește din `siteContent/seasonalCampaign` și e oprită implicit; nu există încă
ecran în webadmin pentru ea.

## Campanii de sezon (Crăciun / Paște)

Adminul le pornește din **webadmin → Campanii** (`siteContent/seasonalCampaign`, câmpul `theme`):
ninsoare și ecran de iarnă la Crăciun, ouă de Paște și ecran de primăvară la Paște. Aplicația
mobilă (`components/SeasonalEffects.js`) și site-ul (`SeasonalTheme.jsx`) citesc documentul live.
În scenă, comutatorul „Campania pornită din webadmin” (Crăciun / Paște / Niciuna) face același lucru;
cazurile din grupul „Paște 2027” își fixează campania și ceasul (20 aprilie 2027, 16:00).
Produsele de Paște sunt DE EXEMPLU (au „exemplu” în nume): catalogul real nu e publicat încă.
Ecranul din webadmin nu e în prototip (necesită Firebase-ul fals și pentru webadmin).

## Site și webadmin în prototip

`bash build-web.sh` construiește site-ul și webadmin-ul REALE pe Firebase-ul fals (`dist/site`, `dist/admin`);
în scenă apar sub „Site-ul” și „Webadmin”. Lumea de probă e comună: oprești o campanie în webadmin, treci pe
„Aplicația” sau „Site-ul” și se schimbă pe loc. Fără APK-ul de 143 MB din `site/public/downloads`.

## Publicat (2026-12-01)

- Reguli Firestore (cu `goldenTicketClaims`), site și webadmin: publicate pe proiectul `emanuela-da572`.
  Campania pornește oprită: clienții nu văd nimic nou până nu o activează adminul din Campanii.
- Prototip: https://laborator-emanuela--prototip-7ttqatij.web.app (canal `prototip`, expiră 2027-01-20).
- Aplicația mobilă nu se publică din hosting: cere build nou și trimitere în App Store / Google Play.
