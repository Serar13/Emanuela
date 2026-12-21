# Test de încărcare (emulatoare locale, NU producție)

Simulează N clienți (implicit 10.000) din Târgu Mureș, Cluj-Napoca, Câmpia Turzii și
localități cu livrare, pe emulatoarele Firebase cu **regulile reale** (`../site/firestore.rules`)
și **Cloud Functions reale** (`../functions`). Proiectul `demo-emanuela` nu poate atinge servicii reale.

```bash
cd loadtest
JAVA_HOME=/opt/homebrew/opt/openjdk@21 PATH=/opt/homebrew/opt/openjdk@21/bin:$PATH \
  firebase emulators:start --only auth,firestore,functions --project demo-emanuela
USERS=10000 node scenario.mjs   # într-un alt terminal; USERS=300 pentru o rulare scurtă
node verify.mjs                 # verifică ștampile/puncte/tranzacții după golirea cozii
```

Porturi (separate de alte proiecte): Auth 9399, Firestore 8388, Functions 5399, Hub 4399.
Raportul ajunge în `results-<N>.json`. Ce NU măsoară: capacitatea sau latența din producție
și interfețele (site, webadmin, aplicație) — doar regulile și funcțiile sub încărcare.
