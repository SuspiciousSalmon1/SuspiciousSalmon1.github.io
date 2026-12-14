// SPDX-License-Identifier: MIT

const SHOW_AFTER = 150;
const MIN_VISIBLE = 300;
const TIMEOUT = 8000;
const sleep = ms => new Promise(r => setTimeout(r, ms));

export function announce(text) {
  const el = document.getElementById('announcer');
  if (!el) return;
  el.textContent = '';
  requestAnimationFrame(() => { el.textContent = text; });
}

export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else node.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat(Infinity)) if (c != null && c !== false) node.append(c);
  return node;
}

export const bar = (w, h = 14, pill = false) => el('div', { class: 'bar' + (pill ? ' pill' : ''), style: `width:${w};height:${h}px` });

export const skeletons = {
  cards: () => el('div', { class: 'skel-group skel-cards' }, [0, 1, 2].map(() => el('div', { class: 'skel-card' }, bar('62%', 22), bar('94%'), bar('78%'), bar('5.5rem', 22, true)))),
  reader: () => el('div', { class: 'skel-group skel-reader' }, bar('70%', 40), bar('30%', 12), el('div', { style: 'height:12px' }), bar('100%'), bar('96%'), bar('91%'), bar('64%'), el('div', { class: 'bar', style: 'width:100%;aspect-ratio:16/9' }), bar('98%'), bar('88%'), bar('72%')),
  rows: () => el('div', { class: 'skel-group skel-rows' }, [0, 1, 2, 3].map(() => el('div', { style: 'display:grid;gap:.55rem' }, bar('40%', 18), bar('85%'), bar('25%', 10)))),
  pills: () => el('div', { class: 'skel-group skel-pills' }, bar('22px', 22, true), bar('22px', 22, true), bar('4rem', 14, true), bar('3rem', 14, true)),
  contact: () => el('div', { class: 'skel-group skel-contact' }, bar('85%', 16), bar('75%', 16))
};

export function track(region, { skeleton, load, render, renderError, errorText = 'This could not be loaded.' }) {
  let run = 0;
  const start = () => {
    const id = ++run;
    let skel = null;
    let shownAt = 0;
    let settled = false;
    region.setAttribute('aria-busy', 'true');
    region.querySelectorAll(':scope > .region-error').forEach(n => n.remove());

    const showTimer = setTimeout(() => {
      if (settled || id !== run) return;
      skel = skeleton();
      skel.classList.add('skel');
      skel.setAttribute('aria-hidden', 'true');
      region.append(skel);
      shownAt = performance.now();
      announce('Loading…');
      requestAnimationFrame(() => skel && skel.classList.add('show'));
    }, SHOW_AFTER);

    const finish = async () => {
      clearTimeout(showTimer);
      clearTimeout(timer);
      if (skel) {
        const wait = MIN_VISIBLE - (performance.now() - shownAt);
        if (wait > 0) await sleep(wait);
      }
      return id === run;
    };

    const clearSkel = () => {
      if (!skel) return;
      const s = skel;
      skel = null;
      s.classList.add('out');
      setTimeout(() => s.remove(), 260);
    };

    const fail = async () => {
      if (settled) return;
      settled = true;
      if (!(await finish())) return;
      clearSkel();
      region.setAttribute('aria-busy', 'false');
      if (renderError) { renderError(start); return; }
      const retry = el('button', { type: 'button', class: 'btn', text: 'Retry' });
      retry.addEventListener('click', () => start());
      region.append(el('div', { class: 'region-error fresh', role: 'status' }, el('span', { text: errorText }), retry));
    };

    const timer = setTimeout(fail, TIMEOUT);

    Promise.resolve().then(load).then(async data => {
      if (settled) return;
      settled = true;
      const hadSkel = !!skel;
      if (!(await finish())) return;
      render(data, hadSkel);
      clearSkel();
      region.setAttribute('aria-busy', 'false');
    }, fail);
  };
  start();
  return start;
}

export async function getJSON(url, { timeout = TIMEOUT, external = false } = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(url, { signal: ctrl.signal, credentials: external ? 'omit' : 'same-origin', referrerPolicy: 'no-referrer', cache: external ? 'no-store' : 'default' });
    if (!res.ok) throw new Error(String(res.status));
    return await res.json();
  } finally {
    clearTimeout(t);
  }
}

export async function getText(url) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT);
  try {
    const res = await fetch(url, { signal: ctrl.signal, credentials: 'same-origin' });
    if (!res.ok) throw new Error(String(res.status));
    return await res.text();
  } finally {
    clearTimeout(t);
  }
}
