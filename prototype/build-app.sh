#!/usr/bin/env bash
# Construiește aplicația mobilă Emanuela pentru web, pe Firebase-ul fals, în
# prototype/dist/app. Lucrează pe o COPIE a lui mobile/ (mobile/ rămâne neatins).
#
#   bash prototype/build-app.sh
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(dirname "$HERE")"
WORK="${WORK:-$HERE/.work/mobile}"
mkdir -p "$WORK"
rsync -a --delete --exclude node_modules --exclude ios --exclude android --exclude dist --exclude .expo "$ROOT/mobile/" "$WORK/"
cp "$HERE/app-overlay/metro.config.js" "$WORK/metro.config.js"
rm -rf "$WORK/demo-fakes" && cp -R "$HERE/fakes" "$WORK/demo-fakes"
# Pozele produselor (/images/...) stau la rădăcina site-ului prototipului.
python3 - "$WORK/app.json" <<'PY'
import json,sys
p=sys.argv[1]; d=json.load(open(p))
e=d.setdefault('expo',{})
e['platforms']=sorted(set(e.get('platforms',[]))|{'web'})
e.setdefault('web',{})['bundler']='metro'
e['web']['output']='single'
e.setdefault('experiments',{})['baseUrl']='/app'
json.dump(d,open(p,'w'),indent=2,ensure_ascii=False)
PY
cd "$WORK"
if [ ! -d node_modules/react-native-web ]; then
  npm install --no-audit --no-fund
  npx expo install react-native-web react-dom @expo/metro-runtime
fi
rm -rf "$HERE/dist/app"
npx expo export --platform web --output-dir "$HERE/dist/app" --clear
# Tema telefonului vine din scenă (#tema=dark|light), nu din tema browserului.
python3 - "$HERE/dist/app/index.html" <<'PY'
import sys
p=sys.argv[1]; s=open(p).read()
shim = """<script>(function(){
var h=location.hash;
var m=/tema=(dark|light)/.exec(h);var t=m?m[1]:'light';var o=window.matchMedia.bind(window);
window.matchMedia=function(q){if(/prefers-color-scheme/.test(q)){var dark=/dark/.test(q);return{matches:dark===(t==='dark'),media:q,onchange:null,addListener:function(){},removeListener:function(){},addEventListener:function(){},removeEventListener:function(){},dispatchEvent:function(){return false}}}return o(q)};
/* Ceasul telefonului: fixat de scenă (#ceas=2026-12-10T09:30), ca regulile pe oră/dată să fie aceleași la orice vizionare. */
var c=/ceas=([0-9T:-]+)/.exec(h);
if(c){var R=Date;
/* ceas=AAAA-LL-ZZTHH:MM = ora din România (iarna +02, vara +03) */
var guess=R.parse(c[1]+':00Z');
var bp=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Bucharest',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new R(guess)).reduce(function(a,x){a[x.type]=x.value;return a},{});
var wall=R.parse(bp.year+'-'+bp.month+'-'+bp.day+'T'+bp.hour+':'+bp.minute+':00Z');
var target=guess-(wall-guess);var off=target-R.now();
function D(){var a=Array.prototype.slice.call(arguments);if(!(this instanceof D))return new R(R.now()+off).toString();if(a.length===0)return new R(R.now()+off);return new (Function.prototype.bind.apply(R,[null].concat(a)))();}
D.prototype=R.prototype;D.now=function(){return R.now()+off};D.parse=R.parse;D.UTC=R.UTC;window.Date=D;}
/* Nimic nu iese din telefon: orice cerere spre alt domeniu e refuzată. */
var f=window.fetch;window.fetch=function(u,opt){var url=typeof u==='string'?u:(u&&u.url)||'';try{var x=new URL(url,location.href);if(x.origin!==location.origin){console.warn('Prototip: cerere externă blocată',x.origin);return Promise.reject(new Error('Prototip: cerere externă blocată'));}}catch(e){}return f.apply(this,arguments)};
})();</script>"""
if 'tema=(dark' not in s: s=s.replace('<head>','<head>'+shim,1)
open(p,'w').write(s)
PY
echo "Gata: $HERE/dist/app"
