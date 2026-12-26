#!/bin/sh
# Sculpt every model at its finest and cut it down for the screen: src/*.blood to web/flesh.js.
# Slow, so only after changing a sculpt. Needs `npm i meshoptimizer` in this folder once.
set -eu
cd "$(dirname "$0")"
mkdir -p cast
blood build cast.main -o cast/cast
one() { ./cast/cast "$1" "$2" "$3"; }
i=0; for h in 28 30 24 36 28 32 26 28 55 62 58 62; do one demon $i $h; i=$((i + 1)); done
for i in 1 2 3; do one plinth $i 60; done
i=0; while [ $i -lt 24 ]; do case $((i % 4)) in 1) t=48 q=44;; 3) t=62 q=50;; *) t=56 q=44;; esac; one trunk $i $t; [ $((i % 4)) = 0 ] || one head $i $q; i=$((i + 1)); done
one heart 0 50
for p in "2 110" "3 130" "4 100" "5 100" "6 100" "7 130" "8 100" "9 90" "10 70" "11 90" "19 110" "20 200" "21 70" "22 110"; do one prop $p; done
for p in "138 20" "139 30" "167 24" "168 50" "169 60"; do one odd $p; done
i=0; while [ $i -lt 15 ]; do one crown $i 54; i=$((i + 1)); done
node tools/pack.mjs
