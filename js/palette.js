// SPDX-License-Identifier: MIT

const KEYS = ['skyTop', 'skyBottom', 'far', 'near', 'rock', 'snowLit', 'snowShadow', 'glow', 'sun', 'cabin', 'roomWall', 'roomFloor', 'desk', 'accent', 'onAccent', 'text', 'muted', 'surface', 'skelBase', 'skelHi'];
const UI = new Set(['accent', 'onAccent', 'text', 'muted', 'surface', 'skelBase', 'skelHi']);

export const PHASES = {
  night: { light: false, stars: 1, moon: 1, c: ['#070b1a', '#1a2340', '#1c2440', '#111829', '#0b101e', '#8f9bbf', '#56618a', '#ffb347', '#fff3c4', '#2a2230', '#24222f', '#17151d', '#3a2c25', '#a9c1ff', '#0b1020', '#eef1fb', '#b8c0d9', '#0e1426', '#1f2843', '#2e3a5e'] },
  dawn: { light: false, stars: 0.45, moon: 0.6, c: ['#18264f', '#5b6c9e', '#34406a', '#222b4a', '#192038', '#b6c2e6', '#7584b4', '#ffc46b', '#ffd9a0', '#3a3040', '#34303f', '#221e29', '#4a372c', '#b4c8ff', '#0b1020', '#f2f4fc', '#c9d0e6', '#121a33', '#24305a', '#34436f'] },
  sunrise: { light: true, stars: 0, moon: 0, c: ['#4d6fb3', '#f3b48a', '#7b7fa8', '#3c4466', '#2c3350', '#ffe3cf', '#a3a6cf', '#ffd27a', '#ffd9a0', '#6a4e45', '#e9ddd3', '#a88f80', '#7a5a45', '#a33a0c', '#ffffff', '#24192f', '#574a63', '#fff6ee', '#efdfd2', '#fbefe5'] },
  day: { light: true, stars: 0, moon: 0, c: ['#3d7fd1', '#a9d3f5', '#8fa7c8', '#4a5d7a', '#384861', '#ffffff', '#c4d3ea', '#f2d48a', '#fff6d5', '#7a5a45', '#efe8df', '#b39c86', '#8a6a50', '#1d4ed8', '#ffffff', '#0f1b33', '#43506b', '#f7f9fc', '#e1e7f0', '#f1f4f9'] },
  golden: { light: true, stars: 0, moon: 0, c: ['#5b86c4', '#f7cf8f', '#a08fa0', '#4f4a5e', '#3e3a4b', '#fff0d1', '#c2b3c9', '#ffcf70', '#ffe0a0', '#7a5440', '#f1e2cc', '#b8977a', '#8a6248', '#9a4508', '#ffffff', '#2a1d12', '#5f4c3b', '#fff8ec', '#efe1cb', '#faf0e0'] },
  sunset: { light: false, stars: 0.1, moon: 0, c: ['#3b3f7a', '#f08a5d', '#6f557a', '#34304c', '#272439', '#ffc9a8', '#8e7aa8', '#ffb45c', '#ffb070', '#4a3442', '#3a2d3f', '#261c2b', '#4f3429', '#ffb38a', '#1d1226', '#fff4ec', '#e5d3cf', '#211832', '#33284a', '#46395f'] },
  dusk: { light: false, stars: 0.6, moon: 0.7, c: ['#1b1d45', '#6b4a7a', '#3a3358', '#1f1e36', '#17162a', '#a99cc8', '#625a8a', '#ffb04f', '#ffd9a0', '#33283a', '#2a2534', '#1b1822', '#40302a', '#c3b5ff', '#120f22', '#f3f0fb', '#cfc8e3', '#16142a', '#27243f', '#373353'] }
};

const toLin = v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toGam = v => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);

function hexToLab(hex) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(x => toLin(x / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}

function labToHex([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  return '#' + rgb.map(v => Math.round(Math.min(1, Math.max(0, toGam(v))) * 255).toString(16).padStart(2, '0')).join('');
}

const LAB = Object.fromEntries(Object.entries(PHASES).map(([k, p]) => [k, p.c.map(hexToLab)]));

function keyframes(sr, ss) {
  const raw = [[sr - 150, 'night'], [sr - 55, 'dawn'], [sr + 12, 'sunrise'], [sr + 80, 'day'], [ss - 125, 'day'], [ss - 55, 'golden'], [ss + 12, 'sunset'], [ss + 68, 'dusk'], [ss + 120, 'night']];
  const out = [];
  for (const [t, p] of raw) {
    if (p === 'day' && out.length && out[out.length - 1][1] === 'day' && t <= out[out.length - 1][0]) continue;
    const prev = out.length ? out[out.length - 1][0] : -Infinity;
    out.push([Math.max(t, prev + 5), p]);
  }
  return out;
}

export function paletteAt(minute, sr, ss) {
  const ks = keyframes(sr, ss);
  let a = ks[0], b = ks[0], f = 0;
  if (minute >= ks[ks.length - 1][0]) a = b = ks[ks.length - 1];
  else if (minute > ks[0][0]) {
    for (let i = 1; i < ks.length; i++) {
      if (minute <= ks[i][0]) { a = ks[i - 1]; b = ks[i]; f = (minute - a[0]) / (b[0] - a[0]); break; }
    }
  }
  const pa = PHASES[a[1]], pb = PHASES[b[1]];
  const same = pa.light === pb.light;
  const vars = {};
  KEYS.forEach((key, i) => {
    const t = UI.has(key) && !same ? (f < 0.5 ? 0 : 1) : f;
    const la = LAB[a[1]][i], lb = LAB[b[1]][i];
    vars[key] = labToHex(la.map((v, j) => v + (lb[j] - v) * t));
  });
  vars.stars = +(pa.stars + (pb.stars - pa.stars) * f).toFixed(3);
  vars.moon = +(pa.moon + (pb.moon - pa.moon) * f).toFixed(3);
  return { vars, phase: f < 0.5 ? a[1] : b[1], light: (f < 0.5 ? pa : pb).light };
}

export function applyPalette({ vars, light }) {
  const root = document.documentElement;
  for (const [k, v] of Object.entries(vars)) root.style.setProperty('--' + k.replace(/[A-Z]/g, c => '-' + c.toLowerCase()), String(v));
  root.dataset.tone = light ? 'light' : 'dark';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = vars.skyTop;
}
