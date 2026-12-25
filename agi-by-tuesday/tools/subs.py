#!/usr/bin/env python3
"""out/timeline.json -> out/agi-by-tuesday.srt + out/overlay.ass (subtitles, opening title, 1956 caption)."""
import json,os
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); T=json.load(open(f'{R}/out/timeline.json')); M=T['marks']
def st(t,sep=','): ms=round(t*1000); return f"{ms//3600000:02d}:{ms//60000%60:02d}:{ms//1000%60:02d}{sep}{ms%1000:03d}"
def at(t): cs=round(t*100); return f"{cs//360000}:{cs//6000%60:02d}:{cs//100%60:02d}.{cs%100:02d}"
open(f'{R}/out/agi-by-tuesday.srt','w').write('\n'.join(f"{i}\n{st(s['start'])} --> {st(s['end'])}\n{s['text']}\n" for i,s in enumerate(T['subs'],1)))
H="""[Script Info]
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080
WrapStyle: 2
ScaledBorderAndShadow: yes
YCbCr Matrix: TV.709

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Shadow,Inter Medium,44,&H00000000,&H00000000,&H00000000,&H00000000,0,0,0,0,100,100,0.3,0,1,3,0,2,160,160,62,1
Style: Sub,Inter Medium,44,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0.3,0,1,0,0,2,160,160,62,1
Style: Title,Inter Display Light,96,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,6,0,1,0,0,5,0,0,0,1
Style: Cap,Inter Medium,38,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0.4,0,1,0,0,1,96,0,150,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
E=[]
def ev(l,a,b,style,txt): E.append(f"Dialogue: {l},{at(a)},{at(b)},{style},,0,0,0,,{txt}")
for s in T['subs']:
    ev(0,s['start'],s['end'],'Shadow','{\\blur7\\1a&H40&\\3a&H40&\\fad(60,60)}'+s['text'])      # soft shadow layer
    ev(1,s['start'],s['end'],'Sub','{\\fad(60,60)}'+s['text'])
a,b=M['titleIn'],M['titleOut']
ev(0,a,b,'Title','{\\pos(960,500)\\blur14\\1c&H000000&\\1a&H50&\\fad(700,600)}AGI by Tuesday'); ev(1,a,b,'Title','{\\pos(960,500)\\fad(700,600)}AGI by Tuesday')
a,b=M['captionIn'],M['captionOut']
ev(0,a,b,'Cap','{\\blur7\\1c&H000000&\\3c&H000000&\\bord3\\1a&H40&\\3a&H40&\\fad(400,400)}This really happened.'); ev(1,a,b,'Cap','{\\fad(400,400)}This really happened.')
open(f'{R}/out/overlay.ass','w').write(H+'\n'.join(E)+'\n'); print(len(T['subs']),'subtitles')
