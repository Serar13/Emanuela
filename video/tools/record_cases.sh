#!/usr/bin/env bash
# Filmează toate fluxurile din tools/cases.tsv în clips/NN_id.mp4 (câte 3 în paralel).
#   PY=/cale/python bash tools/record_cases.sh
cd "$(dirname "$0")/.."
PY="${PY:-python3}"
export PY
one() {
  n="$1"; id="$2"; cap="$3"
  [ -f "clips/${n}_${id}.mp4" ] && { echo "sar $id"; return; }
  enc=$(python3 -c "import urllib.parse,sys;print(urllib.parse.quote(sys.argv[1]))" "$cap")
  for try in 1 2; do
    if "$PY" -I tools/record.py "http://localhost:4610/#film=${id}&capitol=${enc}" "clips/${n}_${id}.mp4" > "clips/${n}_${id}.log" 2>&1; then echo "ok $id"; return; fi
    echo "reîncerc $id"; rm -f "clips/${n}_${id}.mp4"
  done
  echo "EȘUAT $id"; tail -2 "clips/${n}_${id}.log"
}
export -f one
tr '\t' '|' < tools/cases.tsv | xargs -P 3 -I{} bash -c 'IFS="|" read -r n id cap <<< "{}"; one "$n" "$id" "$cap"'
