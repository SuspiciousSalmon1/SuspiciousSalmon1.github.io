// SPDX-License-Identifier: MIT

import { paletteAt, applyPalette } from './palette.js';
import { track, skeletons, el, getJSON } from './skeleton.js';

const API = 'https://api.open-meteo.com/v1/forecast';
const CACHE_MS = 30 * 60 * 1000;
const params = new URLSearchParams(location.search);
const forcedTime = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(params.get('time') || '');
const forceFallback = params.get('loc') === 'york';

const WMO = {
  0: ['clear', 'Clear sky'], 1: ['clear', 'Mainly clear'], 2: ['cloudy', 'Partly cloudy'], 3: ['cloudy', 'Overcast'],
  45: ['fog', 'Fog'], 48: ['fog', 'Rime fog'],
  51: ['rain', 'Light drizzle'], 53: ['rain', 'Drizzle'], 55: ['rain', 'Heavy drizzle'], 56: ['rain', 'Freezing drizzle'], 57: ['rain', 'Freezing drizzle'],
  61: ['rain', 'Light rain'], 63: ['rain', 'Rain'], 65: ['rain', 'Heavy rain'], 66: ['rain', 'Freezing rain'], 67: ['rain', 'Freezing rain'],
  71: ['snow', 'Light snow'], 73: ['snow', 'Snow'], 75: ['snow', 'Heavy snow'], 77: ['snow', 'Snow grains'],
  80: ['rain', 'Light showers'], 81: ['rain', 'Showers'], 82: ['rain', 'Heavy showers'], 85: ['snow', 'Snow showers'], 86: ['snow', 'Heavy snow showers'],
  95: ['thunder', 'Thunderstorm'], 96: ['thunder', 'Thunder and hail'], 99: ['thunder', 'Thunder and hail']
};

const state = {
  config: null,
  loc: null,
  offset: null,
  sun: null,
  local: { data: null, at: 0, failed: false },
  ski: { data: null, at: 0, failed: false },
  unit: 'C',
  mode: 'local',
  expanded: false,
  lastLive: ''
};

const $ = id => document.getElementById(id);
const round2 = n => Math.round(n * 100) / 100;
const icon = (name, cls = 'icon') => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', cls);
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', '#i-' + name);
  svg.append(use);
  return svg;
};

function solarTimes(lat, lon, date, offsetMin) {
  const rad = Math.PI / 180;
  const start = Date.UTC(date.getUTCFullYear(), 0, 0);
  const day = Math.floor((date.getTime() - start) / 864e5);
  const g = (2 * Math.PI / 365) * (day - 1);
  const eqt = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const cosH = (Math.cos(90.833 * rad) - Math.sin(lat * rad) * Math.sin(decl)) / (Math.cos(lat * rad) * Math.cos(decl));
  if (cosH < -1 || cosH > 1) return null;
  const ha = Math.acos(cosH) / rad;
  return { sr: 720 - 4 * (lon + ha) - eqt + offsetMin, ss: 720 - 4 * (lon - ha) - eqt + offsetMin };
}

const offsetSeconds = () => (state.offset != null ? state.offset : -new Date().getTimezoneOffset() * 60);

export function nowMinutes() {
  if (forcedTime) return +forcedTime[1] * 60 + +forcedTime[2];
  const d = new Date(Date.now() + offsetSeconds() * 1000);
  return d.getUTCHours() * 60 + d.getUTCMinutes() + d.getUTCSeconds() / 60;
}

const isoMinutes = s => {
  const m = /T(\d{2}):(\d{2})/.exec(s || '');
  return m ? +m[1] * 60 + +m[2] : null;
};

function sunTimes() {
  const s = state.sun;
  if (!s || s.sr == null || s.ss == null || s.ss - s.sr < 10 || s.ss - s.sr > 1430) return { sr: 360, ss: 1080 };
  return s;
}

function placeBodies(now, { sr, ss }) {
  const sun = $('sun');
  const moon = $('moon');
  if (!sun || !moon) return;
  const arc = (f, lift) => [180 + f * 1240, 820 - Math.sin(Math.PI * Math.min(1, Math.max(0, f))) * lift];
  const fd = (now - sr) / (ss - sr);
  if (fd > -0.06 && fd < 1.06) {
    const [x, y] = arc(fd, 725);
    sun.setAttribute('transform', `translate(${x.toFixed(0)} ${y.toFixed(0)})`);
  } else sun.setAttribute('transform', 'translate(-400 -400)');
  const nightLen = sr + 1440 - ss;
  let fn = (now - ss) / nightLen;
  if (fn < 0) fn = (now + 1440 - ss) / nightLen;
  if (fn > 0 && fn < 1) {
    const [x, y] = arc(fn, 725);
    moon.setAttribute('transform', `translate(${x.toFixed(0)} ${y.toFixed(0)})`);
  } else moon.setAttribute('transform', 'translate(-400 -400)');
  const f = fd > -0.06 && fd < 1.06 ? fd : fn > 0 && fn < 1 ? fn : 0.5;
  const code = state.local.data?.current?.weather_code ?? 0;
  const contrast = code <= 1 ? 1 : code === 2 ? 0.7 : 0.35;
  document.documentElement.style.setProperty('--lean', (0.5 + 0.5 * Math.tanh((0.5 - f) * 8) * contrast).toFixed(3));
}

export function updateSky() {
  const now = nowMinutes();
  const times = sunTimes();
  applyPalette(paletteAt(now, times.sr, times.ss));
  placeBodies(now, times);
}

const fmtTemp = c => (c == null ? '' : state.unit === 'F' ? `${Math.round(c * 9 / 5 + 32)}°F` : `${Math.round(c)}°C`);
const fmtDepth = m => (m == null ? '–' : state.unit === 'F' ? `${Math.round(m * 39.37)} in` : `${Math.round(m * 100)} cm`);
const fmtSnow = cm => (cm == null ? '–' : state.unit === 'F' ? `${(cm / 2.54).toFixed(1)} in` : `${cm.toFixed(1)} cm`);
const hhmm = mins => {
  const m = ((Math.round(mins) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

function nextSunEvent() {
  const now = nowMinutes();
  const d = state.local.data;
  const { sr, ss } = sunTimes();
  if (now < sr) return { type: 'sunrise', at: sr };
  if (now < ss) return { type: 'sunset', at: ss };
  const tomorrow = d && d.daily ? isoMinutes(d.daily.sunrise[1]) : null;
  return { type: 'sunrise', at: tomorrow != null ? tomorrow : sr };
}

function placeName() {
  if (state.loc.fallback) return `${state.config.fallbackLocation.name} (default location)`;
  return `Your location (${state.loc.lat.toFixed(2)}, ${state.loc.lon.toFixed(2)})`;
}

function localUrl() {
  const { lat, lon } = state.loc;
  return `${API}?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code,is_day&daily=sunrise,sunset&timezone=auto&forecast_days=2`;
}

function skiUrl() {
  const s = state.config.skiLocation;
  return `${API}?latitude=${round2(s.latitude)}&longitude=${round2(s.longitude)}&elevation=${s.elevation}&current=temperature_2m,weather_code,snowfall,snow_depth&hourly=snowfall&past_hours=24&forecast_hours=1&timezone=auto`;
}

async function fetchLocal() {
  const data = await getJSON(localUrl(), { external: true });
  state.local = { data, at: Date.now(), failed: false };
  state.offset = data.utc_offset_seconds;
  state.sun = { sr: isoMinutes(data.daily && data.daily.sunrise[0]), ss: isoMinutes(data.daily && data.daily.sunset[0]) };
  updateSky();
  return data;
}

async function fetchSki() {
  const data = await getJSON(skiUrl(), { external: true });
  state.ski = { data, at: Date.now(), failed: false };
  return data;
}

function describe(code) {
  return WMO[code] || ['cloudy', 'Unsettled'];
}

function liveText() {
  if (state.mode === 'snow') {
    const s = state.config.skiLocation;
    const d = state.ski.data;
    if (!d) return `${s.name}: snow data unavailable`;
    return `${s.name}: snow depth ${fmtDepth(d.current.snow_depth)}, ${fmtTemp(d.current.temperature_2m)}, ${describe(d.current.weather_code)[1]}`;
  }
  const ev = nextSunEvent();
  const d = state.local.data;
  const where = state.loc.fallback ? `${state.config.fallbackLocation.name}, default location` : 'Your location';
  const evText = `next ${ev.type} at ${hhmm(ev.at)}`;
  if (!d) return `${where}: ${evText}`;
  return `${where}: ${fmtTemp(d.current.temperature_2m)}, ${describe(d.current.weather_code)[1]}, ${evText}`;
}

function setLive() {
  const text = liveText();
  if (text === state.lastLive) return;
  state.lastLive = text;
  $('wx-live').textContent = text;
}

function unitButton(celsius) {
  const b = el('button', { type: 'button', class: 'wx-temp', 'data-unit': '', text: fmtTemp(celsius) });
  b.setAttribute('aria-label', `${fmtTemp(celsius)}. Switch to ${state.unit === 'C' ? 'Fahrenheit' : 'Celsius'}`);
  return b;
}

function mainButton(...children) {
  return el('button', { type: 'button', class: 'wx-main', 'aria-expanded': String(state.expanded), 'aria-controls': 'wx-card', 'aria-label': `${liveText()}. Show details` }, ...children);
}

function renderLocal(swap) {
  const body = $('wx-body');
  const ev = nextSunEvent();
  const d = state.local.data;
  const parts = [icon(ev.type)];
  if (d) {
    const [kind, label] = describe(d.current.weather_code);
    parts.push(icon(kind));
    if (state.loc.fallback) parts.push(el('span', { class: 'wx-place', text: state.config.fallbackLocation.name }));
    parts.push(el('span', { class: 'wx-text wx-hide-narrow', text: label }));
  } else if (state.loc.fallback) {
    parts.push(el('span', { class: 'wx-place', text: state.config.fallbackLocation.name }));
  }
  const nodes = [mainButton(...parts)];
  if (d) nodes.push(unitButton(d.current.temperature_2m));
  body.replaceChildren(el('div', { class: 'wx-row' + (swap ? ' wx-swap' : ''), style: 'display:flex;width:100%;height:100%' }, ...nodes));
  if (state.expanded) renderCard();
  setLive();
}

function renderSnow(swap) {
  const body = $('wx-body');
  const s = state.config.skiLocation;
  const d = state.ski.data;
  const parts = [icon('flake'), el('span', { class: 'wx-place', text: s.name })];
  if (d) parts.push(el('span', { class: 'wx-text', text: fmtDepth(d.current.snow_depth) }));
  else parts.push(el('span', { class: 'wx-text wx-hide-narrow', text: 'Snow data unavailable' }));
  const nodes = [mainButton(...parts)];
  if (d) nodes.push(unitButton(d.current.temperature_2m));
  body.replaceChildren(el('div', { class: 'wx-row' + (swap ? ' wx-swap' : ''), style: 'display:flex;width:100%;height:100%' }, ...nodes));
  if (state.expanded) renderCard();
  setLive();
}

function attribution() {
  return el('p', { class: 'attr' }, 'Weather data by ', el('a', { href: 'https://open-meteo.com/', rel: 'noopener', target: '_blank', text: 'Open-Meteo.com' }), ' (', el('a', { href: 'https://creativecommons.org/licenses/by/4.0/', rel: 'noopener', target: '_blank', text: 'CC BY 4.0' }), ')');
}

function retryButton(fn) {
  const b = el('button', { type: 'button', class: 'btn', style: 'min-height:44px;margin-top:.4rem', text: 'Retry' });
  b.addEventListener('click', fn);
  return b;
}

function renderCard() {
  const card = $('wx-card');
  const rows = [];
  let title;
  let extra = null;
  if (state.mode === 'snow') {
    const s = state.config.skiLocation;
    const d = state.ski.data;
    title = `${s.name}, ${s.country}`;
    rows.push(['Elevation', `${s.elevation.toLocaleString('en-GB')} m`]);
    if (d) {
      const fallen = (d.hourly && d.hourly.snowfall || []).reduce((a, b) => a + (b || 0), 0);
      rows.push(['Snow depth', fmtDepth(d.current.snow_depth)], ['Last 24 h', fmtSnow(fallen)], ['Now', `${describe(d.current.weather_code)[1]}, ${fmtTemp(d.current.temperature_2m)}`]);
    } else {
      rows.push(['Status', 'Snow data unavailable']);
      extra = retryButton(() => loadSki(true));
    }
  } else {
    const d = state.local.data;
    const { sr, ss } = sunTimes();
    const tomorrowSr = d && d.daily ? isoMinutes(d.daily.sunrise[1]) : null;
    const now = nowMinutes();
    title = placeName();
    rows.push(['Sunrise', hhmm(now < sr || tomorrowSr == null ? sr : tomorrowSr)], ['Sunset', hhmm(ss)]);
    if (d) rows.push(['Now', `${describe(d.current.weather_code)[1]}, ${fmtTemp(d.current.temperature_2m)}`]);
    else if (state.local.failed) {
      rows.push(['Status', 'Weather unavailable']);
      extra = retryButton(() => loadLocal(true));
    }
  }
  card.replaceChildren(...[
    el('h3', { text: title }),
    el('dl', {}, rows.map(([k, v]) => [el('dt', { text: k }), el('dd', { text: v })])),
    extra,
    attribution()
  ].filter(Boolean));
}

function setExpanded(on) {
  state.expanded = on;
  const card = $('wx-card');
  card.hidden = !on;
  if (on) renderCard();
  const main = document.querySelector('.wx-main');
  if (main) main.setAttribute('aria-expanded', String(on));
}

export function isExpanded() {
  return state.expanded;
}

export function collapse() {
  setExpanded(false);
}

function render(swap = false) {
  if (state.mode === 'snow') renderSnow(swap);
  else renderLocal(swap);
}

function loadLocal(force = false) {
  if (!force && state.local.data && Date.now() - state.local.at < CACHE_MS) { render(); return; }
  const region = $('wx-body');
  if (state.mode !== 'local') { fetchLocal().catch(() => { state.local.failed = true; }); return; }
  track(region, {
    skeleton: skeletons.pills,
    load: fetchLocal,
    render: (_, hadSkel) => render(hadSkel),
    renderError: () => { state.local.failed = true; render(); }
  });
}

function loadSki(force = false) {
  if (!force && state.ski.data && Date.now() - state.ski.at < CACHE_MS) { render(true); return; }
  track($('wx-body'), {
    skeleton: skeletons.pills,
    load: fetchSki,
    render: () => { if (state.mode === 'snow') render(true); },
    renderError: () => { state.ski.failed = true; if (state.mode === 'snow') render(true); }
  });
}

export function setWidgetMode(mode) {
  if (!state.config || state.mode === mode) return;
  state.mode = mode;
  $('weather').dataset.mode = mode;
  if (mode === 'snow') {
    if (state.ski.data && Date.now() - state.ski.at < CACHE_MS) render(true);
    else { $('wx-body').replaceChildren(); loadSki(true); }
  } else {
    render(true);
  }
}

function locate() {
  if (forceFallback || !('geolocation' in navigator)) return;
  setTimeout(() => {
    let done = false;
    const giveUp = setTimeout(() => { done = true; }, 8000);
    navigator.geolocation.getCurrentPosition(pos => {
      if (done) return;
      done = true;
      clearTimeout(giveUp);
      state.loc = { lat: round2(pos.coords.latitude), lon: round2(pos.coords.longitude), fallback: false };
      fetchLocal().then(() => render(true), () => {});
    }, () => {
      done = true;
      clearTimeout(giveUp);
    }, { enableHighAccuracy: false, timeout: 8000, maximumAge: 15 * 60 * 1000 });
  }, 1200);
}

export function initAtmosphere(config) {
  state.config = config;
  state.unit = config.temperatureUnit === 'fahrenheit' ? 'F' : 'C';
  const f = config.fallbackLocation;
  state.loc = { lat: round2(f.latitude), lon: round2(f.longitude), fallback: true };
  state.sun = solarTimes(f.latitude, f.longitude, new Date(), -new Date().getTimezoneOffset());
  updateSky();

  const widget = $('weather');
  widget.addEventListener('click', e => {
    if (e.target.closest('[data-unit]')) {
      state.unit = state.unit === 'C' ? 'F' : 'C';
      render();
      widget.querySelector('[data-unit]')?.focus();
      return;
    }
    if (e.target.closest('.wx-main')) setExpanded(!state.expanded);
  });
  widget.addEventListener('focusin', e => {
    if (e.target.closest('.wx-main') && e.target.matches(':focus-visible') && !state.expanded) setExpanded(true);
  });
  widget.addEventListener('focusout', e => {
    if (!widget.contains(e.relatedTarget)) setExpanded(false);
  });
  document.addEventListener('pointerdown', e => {
    if (state.expanded && !widget.contains(e.target)) setExpanded(false);
  });

  loadLocal(true);
  locate();

  const tick = () => {
    updateSky();
    if (state.mode === 'local' && state.local.data) render();
  };
  setTimeout(() => { tick(); setInterval(tick, 60000); }, (60 - new Date().getSeconds()) * 1000);
  setInterval(() => {
    fetchLocal().then(() => { if (state.mode === 'local') render(); }, () => {});
    if (state.ski.data) fetchSki().then(() => { if (state.mode === 'snow') render(); }, () => {});
  }, CACHE_MS);
}
