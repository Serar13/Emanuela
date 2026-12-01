#!/usr/bin/env bash
# Construiește site-ul și webadmin-ul pe Firebase-ul fals, ca să apară în prototip
# (dist/site și dist/admin). Lucrează pe COPII; site/ și webadmin/ rămân neatinse.
#
#   bash prototype/build-web.sh
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(dirname "$HERE")"

build() { # nume, base, outdir
  local NAME="$1" BASE="$2" OUT="$3" W="$HERE/.work/$1"
  mkdir -p "$W"
  rsync -a --delete --exclude node_modules --exclude dist --exclude .git --exclude public/downloads --exclude public/.well-known "$ROOT/$NAME/" "$W/"
  ln -sfn "$ROOT/$NAME/node_modules" "$W/node_modules"
  rm -rf "$W/src/demo-fakes" && cp -R "$HERE/fakes" "$W/src/demo-fakes"
  # Pozele de produs din prototip (curate) nu intră în site; site-ul își are propriile.
  cat > "$W/vite.demo.config.js" <<CFG
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
const fake = (n) => fileURLToPath(new URL('./src/demo-fakes/' + n, import.meta.url));
export default defineConfig({
  plugins: [react()],
  base: '$BASE',
  resolve: { alias: {
    'firebase/app': fake('firebase-app.js'),
    'firebase/auth': fake('firebase-auth.js'),
    'firebase/firestore': fake('firebase-firestore.js'),
    'firebase/functions': fake('firebase-functions.js'),
    'firebase/storage': fake('firebase-storage.js'),
  } },
});
CFG
  if [ "$NAME" = "webadmin" ]; then
    python3 - "$W/src/App.jsx" <<'PY'
import sys
p=sys.argv[1]; s=open(p).read()
s=s.replace('useState("dashboard")','useState((location.hash.match(/sectiune=(\\w+)/)||[])[1] || "dashboard")',1)
open(p,'w').write(s)
PY
  fi
  if [ "$NAME" = "site" ]; then
    python3 - "$W/src/App.jsx" <<'PY'
import sys
p=sys.argv[1]; s=open(p).read()
s=s.replace("<Router>","<Router basename=\"/site\">",1)
open(p,'w').write(s)
PY
  fi
  # Ora telefonului / campania vin din adresă (#ceas=…, #campanie=…), ca în aplicație.
  python3 - "$W/index.html" <<'PY'
import sys
p=sys.argv[1]; s=open(p).read()
shim="""<script>(function(){var h=location.hash;var c=/ceas=([0-9T:-]+)/.exec(h);if(c){var R=Date;var g=R.parse(c[1]+':00Z');var bp=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Bucharest',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new R(g)).reduce(function(a,x){a[x.type]=x.value;return a},{});var w=R.parse(bp.year+'-'+bp.month+'-'+bp.day+'T'+bp.hour+':'+bp.minute+':00Z');var off=(g-(w-g))-R.now();function D(){var a=Array.prototype.slice.call(arguments);if(!(this instanceof D))return new R(R.now()+off).toString();if(a.length===0)return new R(R.now()+off);return new (Function.prototype.bind.apply(R,[null].concat(a)))();}D.prototype=R.prototype;D.now=function(){return R.now()+off};D.parse=R.parse;D.UTC=R.UTC;window.Date=D;}})();</script>"""
if 'ceas=' not in s: s=s.replace('<head>','<head>'+shim,1)
open(p,'w').write(s)
PY
  (cd "$W" && npx vite build -c vite.demo.config.js --outDir "$HERE/dist/$OUT" --emptyOutDir)
}

build site /site/ site
build webadmin /admin/ admin
echo "Gata: $HERE/dist/site și $HERE/dist/admin"
