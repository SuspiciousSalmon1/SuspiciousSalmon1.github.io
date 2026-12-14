// SPDX-License-Identifier: MIT

import { Camera, fade, isTall, reducedMotion } from './camera.js';
import { initAtmosphere, setWidgetMode, isExpanded, collapse } from './atmosphere.js';
import { initContact } from './contact.js';
import { initMonitor, enterProjects, openArticle, closeArticle, focusTabs, enterBlog, openBlogPost, closeBlogPost } from './monitor.js';
import { getJSON } from './skeleton.js';

const $ = id => document.getElementById(id);

const A = {
  summit: { cx: 1000, cy: 760, w: 1700, h: 1000, tall: { cx: 1330, cy: 800, w: 560, h: 1300 } },
  blog: { cx: 2400, cy: 1120, w: 1600, h: 950, tall: { cx: 2330, cy: 1150, w: 700, h: 1300 } },
  cabin: { cx: 630, cy: 1404, w: 440, h: 300, tall: { cx: 630, cy: 1404, w: 300, h: 560 } }
};
const B = {
  room: { cx: 800, cy: 450, w: 1600, h: 900 },
  monitor: { cx: 940, cy: 385, w: 560, h: 400 }
};
const SCREEN = { x: 706, y: 246, w: 468, h: 278 };

const camA = new Camera($('world-a'), 3200, 1800);
const camB = new Camera($('world-b'), 1600, 900);
const room = $('room');
const views = { summit: $('view-summit'), blog: $('view-blog'), projects: $('view-projects') };

let current = null;
let seq = 0;
let fromKeyboard = false;

function parse(hash) {
  const m = /^#\/projects\/(ai|non-ai)\/([a-z0-9][a-z0-9-]*)$/.exec(hash);
  if (m) return { view: 'projects', cat: m[1], slug: m[2] };
  const b = /^#\/blog\/([a-z0-9][a-z0-9-]*)$/.exec(hash);
  if (b) return { view: 'blog', slug: b[1] };
  if (hash === '#/projects') return { view: 'projects' };
  if (hash === '#/blog') return { view: 'blog' };
  return { view: 'summit' };
}

function narrowScreen() {
  return innerWidth < 720 || isTall();
}

function placeScreen() {
  const s = views.projects.style;
  if (narrowScreen()) {
    Object.assign(s, { left: '8px', top: '64px', width: `${innerWidth - 16}px`, height: `${innerHeight - 72}px` });
    return;
  }
  const t = camB.fit(B.monitor, 'contain');
  const top = Math.max(64, t.y + SCREEN.y * t.s);
  Object.assign(s, {
    left: `${Math.round(t.x + SCREEN.x * t.s)}px`,
    top: `${Math.round(top)}px`,
    width: `${Math.round(SCREEN.w * t.s)}px`,
    height: `${Math.round(SCREEN.h * t.s - (top - (t.y + SCREEN.y * t.s)))}px`
  });
}

function activate(name) {
  for (const [k, v] of Object.entries(views)) {
    const on = k === name;
    v.classList.toggle('active', on);
    v.inert = !on;
    v.setAttribute('aria-hidden', String(!on));
  }
  $('stage').dataset.view = name;
  const back = $('back');
  if (name === 'summit') back.setAttribute('aria-current', 'page');
  else back.removeAttribute('aria-current');
}

function focusView(name) {
  if (!fromKeyboard) return;
  if (name === 'summit') $('name').focus({ preventScroll: true });
  else if (name === 'blog') ($('blog-reader').hidden ? $('blog-title') : $('blog-reader-title') || $('blog-reader')).focus({ preventScroll: true });
  else focusTabs();
}

function showRoom(on) {
  room.classList.toggle('on', on);
  if (!on) $('stage').classList.remove('indoors');
}

function indoors() {
  $('stage').classList.add('indoors');
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

function approach(scale) {
  return camA.fit({ cx: A.cabin.cx, cy: A.cabin.cy, w: innerWidth / scale, h: innerHeight / scale });
}

async function go(route, instant = false) {
  const id = ++seq;
  const prev = current;
  const { view } = route;
  current = view;
  if (instant) {
    $('stage').classList.add('cut');
    requestAnimationFrame(() => requestAnimationFrame(() => $('stage').classList.remove('cut')));
  }
  setWidgetMode(view === 'blog' ? 'snow' : 'local');
  if (isExpanded()) collapse();

  if (view === 'projects') {
    closeBlogPost();
    if (prev === 'projects' || instant || reducedMotion.matches) enterProjects();
    if (route.slug) openArticle(route.cat, route.slug, fromKeyboard && prev === 'projects');
    else closeArticle();
    if (prev === 'projects') return;
    activate(null);
    placeScreen();
    if (instant || reducedMotion.matches) {
      camA.set(camA.fit(A.cabin));
      camB.set(camB.fit(B.monitor, 'contain'));
      showRoom(true);
      if (!instant) await fade(room, 0, 1, 150);
      indoors();
      activate('projects');
      focusView('projects');
      return;
    }
    const zoom = camA.to(camA.fit(A.cabin), 1150, 'cubic-bezier(.6, 0, .75, .2)');
    await sleep(800);
    if (id !== seq) return;
    camB.set(camB.fit(B.room));
    showRoom(true);
    const fading = fade(room, 0, 1, 260);
    await Promise.all([zoom, fading, camB.to(camB.fit(B.monitor, 'contain'), 760, 'cubic-bezier(.25, .6, .25, 1)')]);
    if (id !== seq) return;
    indoors();
    enterProjects();
    activate('projects');
    focusView('projects');
    return;
  }

  closeArticle();
  if (view === 'blog') {
    enterBlog();
    if (route.slug) openBlogPost(route.slug, fromKeyboard);
    else closeBlogPost();
    if (prev === 'blog') {
      if (!route.slug && fromKeyboard) $('blog-title').focus({ preventScroll: true });
      return;
    }
  } else closeBlogPost();
  const target = camA.fit(A[view]);
  if (prev === 'projects' && !instant && !reducedMotion.matches) {
    activate(null);
    await camB.to(camB.fit(B.room), 480, 'cubic-bezier(.5, 0, .75, 0)');
    if (id !== seq) return;
    camA.set(approach(Math.min(camA.fit(A.cabin).s, target.s * 1.8)));
    $('stage').classList.remove('indoors');
    const out = fade(room, 1, 0, 280).then(() => { if (id === seq) showRoom(false); });
    activate(view);
    await Promise.all([out, camA.to(target, 1000, 'cubic-bezier(.2, .7, .2, 1)')]);
    if (id === seq) focusView(view);
    return;
  }
  showRoom(false);
  activate(view);
  if (instant) camA.set(target);
  else await camA.to(target, 950);
  if (id === seq && !instant) focusView(view);
}

function onRoute(instant = false) {
  const route = parse(location.hash);
  if (!['#/', '#/blog', '#/projects'].includes(location.hash) && route.view === 'summit' && location.hash !== '') {
    history.replaceState(null, '', '#/');
  }
  go(route, instant);
}

function lockScroll() {
  const scrollable = t => t instanceof Element && t.closest('[data-scroll], .table-wrap, pre');
  document.addEventListener('wheel', e => { if (!scrollable(e.target)) e.preventDefault(); }, { passive: false });
  document.addEventListener('touchmove', e => { if (e.touches.length === 1 && !scrollable(e.target)) e.preventDefault(); }, { passive: false });
  addEventListener('scroll', () => { if (scrollX || scrollY) scrollTo(0, 0); });

  let sx = 0, sy = 0, st = 0, track = false;
  document.addEventListener('touchstart', e => {
    const t = e.target;
    track = e.touches.length === 1 && !(t.closest && t.closest('[data-scroll], .view-projects, dialog, .weather, input'));
    if (!track) return;
    sx = e.touches[0].clientX; sy = e.touches[0].clientY; st = performance.now();
  }, { passive: true });
  document.addEventListener('touchend', e => {
    if (!track) return;
    track = false;
    const t = e.changedTouches[0];
    const dx = t.clientX - sx, dy = t.clientY - sy;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5 || performance.now() - st > 800) return;
    if (dx < 0 && current === 'summit') location.hash = '#/blog';
    else if (dx > 0 && current === 'blog') location.hash = '#/';
  }, { passive: true });
}

function keys() {
  document.addEventListener('keydown', e => {
    fromKeyboard = true;
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !$('privacy').open) {
      const t = e.target;
      if (t.closest && t.closest('input, textarea, select, [role="tab"], [data-scroll], .table-wrap, pre, .weather')) return;
      if (e.key === 'ArrowRight' && current === 'summit') { e.preventDefault(); location.hash = '#/blog'; }
      else if (e.key === 'ArrowLeft' && current === 'blog') { e.preventDefault(); location.hash = '#/'; }
      return;
    }
    if (e.key !== 'Escape') return;
    if ($('privacy').open) return;
    if (isExpanded()) { collapse(); return; }
    if (location.hash !== '#/' && location.hash !== '') location.hash = '#/';
  });
  document.addEventListener('pointerdown', () => { fromKeyboard = false; }, { capture: true });
}

function fontsReady() {
  const done = () => document.documentElement.classList.add('fonts-ready');
  const cap = new Promise(r => setTimeout(r, 1000));
  Promise.race([document.fonts.load('900 1em Fraunces').then(() => document.fonts.ready), cap]).then(done, done);
}

function resize() {
  let raf = 0;
  addEventListener('resize', () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      const foot = document.querySelector('.foot');
      if (foot) document.documentElement.style.setProperty('--foot-h', `${foot.offsetHeight + 10}px`);
      if (current === 'projects') {
        camA.set(camA.fit(A.cabin));
        camB.set(camB.fit(B.monitor, 'contain'));
      } else if (current) camA.set(camA.fit(A[current]));
      placeScreen();
    });
  });
  dispatchEvent(new Event('resize'));
}

function warmRoom() {
  const idle = window.requestIdleCallback || (fn => setTimeout(fn, 600));
  idle(() => {
    if (room.classList.contains('on')) return;
    room.classList.add('warm');
    requestAnimationFrame(() => requestAnimationFrame(() => room.classList.remove('warm')));
  }, { timeout: 2000 });
}

function boot() {
  const configPromise = getJSON('site.config.json');
  fontsReady();
  lockScroll();
  keys();
  resize();
  initContact(configPromise);
  const reveal = () => document.body.classList.remove('booting');
  const fallbackReveal = setTimeout(reveal, 400);
  configPromise.then(config => {
    initAtmosphere(config);
    initMonitor(config);
    clearTimeout(fallbackReveal);
    requestAnimationFrame(reveal);
    addEventListener('hashchange', () => onRoute(false));
    onRoute(true);
    warmRoom();
  }, () => {
    initMonitor(null);
    reveal();
    addEventListener('hashchange', () => onRoute(false));
    onRoute(true);
  });
}

boot();
