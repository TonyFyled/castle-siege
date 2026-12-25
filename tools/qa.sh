#!/bin/bash
# Runs every QA part in parallel (GL slots limit real concurrency). Usage: tools/qa.sh [html file] [parts...]
cd "$(dirname "$0")/.."; F=""; [ -f "$1" ] && { F="--file $1"; shift; }; P="${*:-build walls crew spikes oil spells siege boss magic ladders ogre camera gameover perf}"; mkdir -p shots/qa
for p in $P; do ( node tools/run.mjs $F --quality low --size 1280x720 --script tests/qa-$p.mjs > shots/qa/$p.log 2>&1 ) & done; wait
for p in $P; do echo "=== $p"; grep -vE "^boot|^shot|waited" shots/qa/$p.log; done
