#!/usr/bin/env python3
"""out/timeline.json + script/lines.json -> out/SCRIPT.md, the script as spoken with real timings."""
import json,os
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); T=json.load(open(f'{R}/out/timeline.json')); D=json.load(open(f'{R}/script/lines.json')); V=D['voices']
N={1:'Cold open',2:'The habitat',3:'The resets',4:'This really happened',5:"Chad's proof",6:'Tuesday',7:'Closer'}
f=lambda t:f'{int(t//60)}:{t%60:04.1f}'; o=['# AGI by Tuesday','','Final script as spoken. Times are where each line starts in the finished film.',''];last=0
for l in D['lines']:
    if l['scene']!=last: a,b=T['scenes'][f"s{l['scene']}"]; o+=['',f"## Scene {l['scene']}: {N[l['scene']]} ({f(a)} to {f(b)})",'']; last=l['scene']
    if l['id']=='s4n1': o+=['*On screen, bottom left: "This really happened."*','']
    if l['id']=='s4c1': o+=['*Chalkboard: "back by september"*','']
    k=l['id'] if l['id'] in T['lines'] else l['id']+'a'; txt=' '.join(l['sub'])
    if l['id']=='s7n1': o+=[f"**{V[l['who']]['role']}** ({f(T['lines'][k]['start'])}): {' '.join(l['sub'][:2])}",'','*The clock dies at 00:00:00:01. Silence.*','',f"**{V[l['who']]['role']}** ({f(T['lines']['s7n1b']['start'])}): ...{l['sub'][2]}",'']; continue
    o+=[f"**{V[l['who']]['role']}** ({f(T['lines'][k]['start'])}): {txt}",'']
o+=['*Cut to black.*','','## Voices','']+[f"- {v['role'].title()}: ElevenLabs library voice \"{v['name']}\", {v['model']}" for v in V.values()]
open(f'{R}/out/SCRIPT.md','w').write('\n'.join(o)+'\n')
