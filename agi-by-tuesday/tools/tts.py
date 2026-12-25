#!/usr/bin/env python3
"""Generate voice lines with ElevenLabs. Cached by content hash, so re-runs cost nothing.
Usage: tts.py [--only id,id] [--take N] [--voice N=voiceid]"""
import json,sys,os,hashlib,base64,subprocess,urllib.request,urllib.error,argparse,datetime
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ap=argparse.ArgumentParser(); ap.add_argument('--only'); ap.add_argument('--take',type=int,default=0)
ap.add_argument('--voice',action='append',default=[]); ap.add_argument('--tag',default=''); a=ap.parse_args()
D=json.load(open(f'{R}/script/lines.json')); only=a.only.split(',') if a.only else None
over=dict(v.split('=') for v in a.voice)
key=os.environ.get('ELEVENLABS_API_KEY') or 'proxy-injected'
log=f'{R}/out/elevenlabs_usage.jsonl'
def job(L):
    if only and L['id'] not in only: return
    v=D['voices'][L['who']]; vid=over.get(L['who'],v['voice_id']); take=a.take or L.get('take',1)
    body={'text':L['tts'],'model_id':L.get('model',v['model']),'voice_settings':{**v['settings'],**L.get('settings',{})},'seed':1000+take}
    h=hashlib.sha1(json.dumps([vid,body],sort_keys=True).encode()).hexdigest()[:10]
    out=f"{R}/audio/vo_raw/{L['id']}{a.tag}"
    if os.path.exists(out+'.json') and json.load(open(out+'.json')).get('hash')==h and os.path.exists(out+'.mp3'): print(L['id'],'cached'); return
    req=urllib.request.Request(f'https://api.elevenlabs.io/v1/text-to-speech/{vid}/with-timestamps?output_format=mp3_44100_128',data=json.dumps(body).encode(),headers={'Content-Type':'application/json','xi-api-key':key})
    try: r=urllib.request.urlopen(req,timeout=90)
    except urllib.error.HTTPError as e: raise SystemExit(f"{L['id']} HTTP {e.code} {e.read()[:300].decode()}")
    cost=int(r.headers.get('character-cost') or r.headers.get('x-character-count') or 0); j=json.load(r)
    open(out+'.mp3','wb').write(base64.b64decode(j['audio_base64']))
    json.dump({'hash':h,'voice_id':vid,'body':body,'alignment':j.get('alignment')},open(out+'.json','w'))
    open(log,'a').write(json.dumps({'t':datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds'),'id':L['id']+a.tag,'voice':vid,'model':body['model_id'],'chars_text':len(L['tts']),'char_cost_header':cost})+'\n')
    d=subprocess.run(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',out+'.mp3'],capture_output=True,text=True).stdout.strip()
    print(L['id'],L['who'],d,'s  cost',cost)
from concurrent.futures import ThreadPoolExecutor
with ThreadPoolExecutor(3) as ex: list(ex.map(job,D['lines']))
