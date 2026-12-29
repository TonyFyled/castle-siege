#!/bin/bash
# Runs every PASS/FAIL test on one built file, three browsers at a time, and prints a table. Usage: tools/all.sh castle-siege.html [filter]
cd "$(dirname "$0")/.."; F=${1:-castle-siege.html}; mkdir -p shots/all; rm -f shots/all/*.log
one() { local env="$1" t="$2"; local n; n=$(echo "$t $env" | tr ' =,' '____'); local s=640x360; case $t in qa-*|exp-pages|exp-lessons|army-input|economy_input|panel2|factions_codex|progress-ui|shared|shared2) s=1280x720;; esac
  env $env timeout 900 node tools/run.mjs --file "$F" --quality low --size $s --script tests/$t.mjs > "shots/all/$n.log" 2>&1; local c=$?; local p f; p=$(grep -cE "^ *(PASS|ok) " "shots/all/$n.log"); f=$(grep -cE "^ *FAIL|\[test exception|\[pageerror|\[console\.error|TIMEOUT" "shots/all/$n.log"); printf "%-7s %-52s pass %-3s fail %-3s exit %s\n" "$([ $c = 0 ] && [ $f = 0 ] && echo ok || echo LOOK)" "$t $env" $p $f $c; }
export -f one; export F
{ for p in build walls crew spikes oil spells siege boss magic ladders ogre camera gameover perf; do echo "A=1|qa-$p"; done
  for h in warlord archmage ranger paladin; do for p in a b c; do echo "HERO=$h PART=$p|exp-heroes"; done; done
  for f in iron undead orc infernal; do for p in a b; do echo "FACTION=$f PART=$p|exp-factions"; done; done
  for h in archmage ranger paladin lords; do echo "HERO=$h|exp-gear"; done; for p in powers studies deeds; do echo "PART=$p|exp-powers"; done
  for p in weather kingdom army rules; do echo "PART=$p|events"; done; for p in a c; do echo "PART=$p|heroes-edge"; done; for p in a b c d; do echo "PART=$p|siege-save"; done
  for t in exp-sounds exp-legion exp-together exp-army exp-army2 exp-weather exp-lessons exp-perf crowd stairs sortie towers2 barrier paths_random fault events-run army army-input progress progress-save progress-world progress-ui progress-run heroes-core heroes-abilities factions_traits factions_reset factions_leaders factions_codex shared shared2 panel2; do echo "A=1|$t"; done
  echo "TAG=_f PAGES=title,barracks,realm,armoury,codex,heroes,events,pause|exp-pages"; } | grep -E "${2:-.}" | xargs -d '\n' -P 3 -I{} bash -c 'L="{}"; one "${L%%|*}" "${L##*|}"'
