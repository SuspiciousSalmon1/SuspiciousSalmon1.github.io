# SPDX-License-Identifier: MIT

import math
import os
import random

random.seed(7)

def f(v):
    return str(int(round(v)))

def pts(seq):
    return " ".join(f"{f(x)} {f(y)}" for x, y in seq)

def poly(seq):
    return "M" + pts(seq) + "Z"

def catmull(ctrl, n=14):
    out = []
    p = [ctrl[0]] + ctrl + [ctrl[-1]]
    for i in range(1, len(p) - 2):
        p0, p1, p2, p3 = p[i - 1], p[i], p[i + 1], p[i + 2]
        for k in range(n):
            t = k / n
            t2, t3 = t * t, t * t * t
            out.append(tuple(0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3) for j in range(2)))
    out.append(ctrl[-1])
    return out

def ribbon(c, w0, w1):
    left, right = [], []
    n = len(c)
    for i, (x, y) in enumerate(c):
        a = c[max(0, i - 1)]
        b = c[min(n - 1, i + 1)]
        dx, dy = b[0] - a[0], b[1] - a[1]
        L = math.hypot(dx, dy) or 1
        nx, ny = -dy / L, dx / L
        w = (w0 + (w1 - w0) * i / (n - 1)) / 2
        left.append((x + nx * w, y + ny * w))
        right.append((x - nx * w, y - ny * w))
    return left, right

def trees(cands, size, keep):
    placed = []
    for x, y in cands:
        h = size(y)
        if not keep(x, y, h):
            continue
        if any((x - px) ** 2 + ((y - py) * 1.6) ** 2 < (0.8 * min(h, ph)) ** 2 for px, py, ph in placed):
            continue
        placed.append((x, y, h))
    placed.sort(key=lambda t: t[1])
    lp, rp = [], []
    for x, y, h in placed:
        w = h * 0.30
        t = y - h
        m = y - h * 0.45
        lp.append(f"M{f(x)} {f(t)}L{f(x - w * .62)} {f(m)}H{f(x - w * .28)}L{f(x - w)} {f(y)}H{f(x)}Z")
        rp.append(f"M{f(x)} {f(t)}L{f(x + w * .62)} {f(m)}H{f(x + w * .28)}L{f(x + w)} {f(y)}H{f(x)}Z")
    return "".join(lp), "".join(rp), len(placed)

far = "M0 1000 140 900l120 50 160-130 140 80 140-60 160 100 640 40 160-120 160 70 180-130 160 100 180-70 180 90 180-60 200 90 160-70 140 60v860H0z"

S = (1350, 380)
lridge = [S, (1290, 432), (1222, 500), (1150, 582), (1070, 668), (980, 760), (870, 862), (740, 962), (590, 1062), (420, 1150), (220, 1228), (0, 1290)]
rbase = (2750, 1800)
rridge = [S] + [(S[0] + (y - S[1]) * (rbase[0] - S[0]) / (rbase[1] - S[1]), y) for y in (442, 522, 612, 700, 1800)]
crease = [S, (1376, 500), (1410, 620), (1440, 740), (1490, 880), (1560, 1020), (1650, 1160), (1760, 1320), (1880, 1500), (2000, 1800)]

face_l = poly(list(reversed(lridge)) + crease + [(0, 1800)])
face_r = poly(crease + list(reversed(rridge)))

edge_l = [(1070, 668), (1108, 648), (1150, 694), (1196, 660), (1238, 716), (1286, 680), (1330, 730), (1384, 696), (1436, 726)]
snow_l = poly(lridge[:5] + edge_l[1:] + [(1410, 620), (1376, 500)])
edge_r = [(1436, 726), (1482, 768), (1522, 734), (1566, 782), (1608, 742), (1634, 772), rridge[4]]
snow_r = poly([S, (1376, 500), (1410, 620)] + edge_r + list(reversed(rridge[:5]))[1:])
crag = "M1000 820 1060 760 1040 840ZM1130 880 1180 800 1170 900ZM1250 860 1290 790 1290 900ZM1580 900 1620 860 1640 950ZM1720 980 1770 930 1790 1020ZM1340 960 1370 900 1380 1000Z"

hill = "M0 1330C180 1300 380 1286 600 1300S980 1350 1180 1380 1560 1460 1760 1560 2080 1800 2080 1800H0Z"
field = "M0 1478C320 1452 700 1458 1000 1480S1500 1540 1700 1620 1960 1800 1960 1800H0Z"
field_sh = "M0 1640C400 1610 900 1620 1300 1660S1700 1760 1760 1800H0Z"

cabin_box = (530, 1300, 730, 1480)
cands = [(random.uniform(60, 1600), random.uniform(1300, 1500)) for _ in range(260)]
def hill_y(x):
    return 1300 + 0.00012 * (x - 600) ** 2 if x < 1180 else 1380 + (x - 1180) * 0.22
def field_y(x):
    return 1478 + 0.00008 * (x - 320) ** 2
def keep_hill(x, y, h):
    if cabin_box[0] - 40 < x < cabin_box[2] + 40:
        return False
    return hill_y(x) + 18 < y < field_y(x) + 6 and random.random() < 0.55
htl, htr, hn = trees(cands, lambda y: 26 + (y - 1300) * 0.12, keep_hill)

p0, p1, p2, p3 = (1400, 860), (1900, 930), (2500, 1150), (3200, 1360)
lead = (0, round(p0[1] - p0[0] * (p1[1] - p0[1]) / (p1[0] - p0[0])))
slope = f"M{lead[0]} {lead[1]}L{p0[0]} {p0[1]}C{p1[0]} {p1[1]} {p2[0]} {p2[1]} {p3[0]} {p3[1]}V1800H0Z"
fold = "M0 1600L1400 1580C2000 1520 2700 1580 3200 1660V1800H0Z"
edge = []
for k in range(121):
    t = k / 120
    u = 1 - t
    edge.append((u ** 3 * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t ** 3 * p3[0], u ** 3 * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t ** 3 * p3[1]))
def edge_y(x):
    for (x0, y0), (x1, y1) in zip(edge, edge[1:]):
        if x0 <= x <= x1:
            return y0 + (y1 - y0) * (x - x0) / (x1 - x0)
    return edge[-1][1]

tracks = []
for c in ([(1700, 960), (1950, 1070), (2200, 1110), (2450, 1230), (2700, 1290), (3000, 1430), (3200, 1470)],
          [(1820, 1010), (2050, 1150), (2300, 1180), (2560, 1310), (2820, 1360), (3200, 1520)]):
    l, r = ribbon(catmull(c), 8, 14)
    tracks.append("M" + pts(l) + "M" + pts(r))

cands = []
for lo, hi in ((1700, 1900), (2640, 2780)):
    for _ in range(60):
        x = random.uniform(lo, hi)
        cands.append((x, edge_y(x) + random.uniform(6, 60)))
stl, str_, sn = trees(cands, lambda y: 30 + (y - 900) * 0.05, lambda x, y, h: True)

out = f'''  <div class="world" id="world-a">
    <svg class="far" viewBox="0 0 3200 1800" width="3200" height="1800" focusable="false">
      <path class="f-far" d="{far}"/>
    </svg>
    <div class="layer layer-ski">
      <svg viewBox="0 0 3200 1800" width="3200" height="1800" focusable="false">
        <path class="f-snow-l" d="{slope}"/>
        <path class="f-snow-r" d="{fold}"/>
        <path class="track" d="{"".join(tracks)}"/>
        <path class="f-tree-l" d="{stl}"/>
        <path class="f-tree-r" d="{str_}"/>
      </svg>
    </div>
    <div class="layer layer-peak">
      <svg viewBox="0 0 3200 1800" width="3200" height="1800" focusable="false">
        <path class="f-face-l" d="{face_l}"/>
        <path class="f-face-r" d="{face_r}"/>
        <path class="f-crag" d="{crag}"/>
        <path class="f-snow-l" d="{snow_l}"/>
        <path class="f-snow-r" d="{snow_r}"/>
        <path class="f-near" d="{hill}"/>
        <path class="f-tree-l" d="{htl}"/>
        <path class="f-tree-r" d="{htr}"/>
        <path class="f-snow-lit" d="{field}"/>
        <path class="f-snow-shadow" d="{field_sh}"/>
        <g class="cabin">
          <rect class="f-rock" x="665" y="1338" width="14" height="36"/>
          <rect class="f-cabin" x="570" y="1392" width="120" height="80"/>
          <path class="f-rock" d="M553 1398 630 1336l77 62z"/>
          <path class="f-snow-lit" d="M550 1394 630 1329l80 65-9 6-71-58-71 58z"/>
          <rect class="f-glow" x="588" y="1410" width="30" height="24"/>
          <path class="f-cabin" d="M602 1410v24M588 1422h30"/>
          <rect class="f-rock" x="640" y="1420" width="28" height="52"/>
        </g>
      </svg>
    </div>
  </div>
'''
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
page = os.path.join(root, "index.html")
with open(page, encoding="utf-8") as fh:
    html = fh.read()
a = html.index('  <div class="world" id="world-a">')
b = html.index('  <div class="room" id="room">')
with open(page, "w", encoding="utf-8", newline="\n") as fh:
    fh.write(html[:a] + out + html[b:])
print(f"index.html: {sn} slope trees, {hn} foothill trees, {len(out)} bytes of scene")
