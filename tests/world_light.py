# Mean and median brightness (0..255, as displayed) of the lower two thirds of the pictures of tests/world_light.mjs, and their share of the clear night.
import os, sys
import numpy as np
from PIL import Image
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'shots', 'events')
def lum(name, view):
    a = np.asarray(Image.open(os.path.join(D, f'{view}_{name}.png')).convert('RGB')).astype(float); a = a[a.shape[0] // 3:]
    return a @ np.array([0.2126, 0.7152, 0.0722])
for view, title in (('l', 'default camera'), ('lf', 'open field'), ('lc', 'toward the enemy camp')):
    c = lum('clear', view); cm, cd = c.mean(), np.median(c); print(f'{title}: clear night mean {cm:.1f}, median {cd:.1f}')
    for n in sys.argv[1:] or ['rain', 'storm', 'fog', 'blizzard', 'bloodmoon', 'arcanestorm', 'eclipse']:
        if not os.path.exists(os.path.join(D, f'{view}_{n}.png')): continue
        l = lum(n, view); m, d = l.mean(), np.median(l); print(f'  {n:12s} mean {m:5.1f} {m / cm:4.0%}   median {d:5.1f} {d / cd:4.0%}   {"ok" if min(m / cm, d / cd) >= 0.85 else "TOO DARK"}')
