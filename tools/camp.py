# Short table of a campaign log (tests/exp-campaign.mjs): python3 tools/camp.py shots/exp/camp_x.log
import sys, re, json
for f in sys.argv[1:]:
    print('==', f)
    for l in open(f):
        m = re.match(r'(N\d+ \d+s) (\{.*\}) (keep.*)', l)
        if not m:
            if 'xception' in l: print(l[:200].rstrip())
            continue
        d = json.loads(m[2]); print(m[1], d['ph'], d['faction'], 'tow', d['towers'], 'men', d['men'], 'gold', d['gold'], 'breach', d['breaches'], 'wall', d['wallHp'], 'lost', d['lost'], 'hero', d['hero'], m[3])
