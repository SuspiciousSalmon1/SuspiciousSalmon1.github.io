// SPDX-License-Identifier: MIT

import { Marked } from '../vendor/marked.esm.js';
import DOMPurify from '../vendor/purify.es.js';
import { track, skeletons, el, getJSON, getText } from './skeleton.js';
import { mailLink } from './contact.js';

const CC = 'https://creativecommons.org/licenses/by-nc-nd/4.0/';
const CATS = ['ai', 'non-ai'];
const $ = id => document.getElementById(id);

const marked = new Marked({ gfm: true, breaks: false, async: false });
marked.use({ renderer: { html: () => '' } });

const ALLOWED_TAGS = ['p', 'br', 'hr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'strong', 'em', 'del', 's', 'code', 'pre', 'blockquote', 'ul', 'ol', 'li', 'a', 'img', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'input'];
const ALLOWED_ATTR = ['href', 'src', 'alt', 'title', 'type', 'checked', 'disabled', 'start'];

let config = null;
let index = null;
let indexPromise = null;
let tab = 'ai';
let openSlug = null;
let readerRun = 0;
let reposLoaded = false;

const fmtDate = iso => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
};

function loadIndex() {
  if (!indexPromise) {
    indexPromise = getJSON('posts/index.json').then(data => { index = data; return data; });
    indexPromise.catch(() => { indexPromise = null; });
  }
  return indexPromise;
}

const postHref = p => (p.category === 'blog' ? `#/blog/${p.slug}` : `#/projects/${p.category}/${p.slug}`);

function renderList(pane, cat, fresh, emptyText = 'No articles here yet.') {
  const posts = (index.posts || []).filter(p => p.category === cat);
  if (!posts.length) {
    pane.replaceChildren(el('p', { class: 'empty' + (fresh ? ' fresh' : ''), text: emptyText }));
    return;
  }
  pane.replaceChildren(el('ul', { class: 'cards' + (fresh ? ' fresh' : '') }, posts.map(p =>
    el('li', {}, el('a', { class: 'post-card', href: postHref(p) },
      el('h3', { text: p.title }),
      el('p', { text: p.summary }),
      el('span', { class: 'chip' }, el('time', { datetime: p.date, text: fmtDate(p.date) }))
    )))));
}

function loadLists() {
  for (const cat of CATS) {
    const pane = $('panel-' + cat);
    if (pane.dataset.loaded) continue;
    track(pane, {
      skeleton: skeletons.cards,
      load: loadIndex,
      errorText: 'The article list could not be loaded.',
      render: (_, fresh) => { pane.dataset.loaded = '1'; renderList(pane, cat, fresh); }
    });
  }
}

function loadRepos() {
  if (reposLoaded) return;
  const pane = $('panel-repos');
  track(pane, {
    skeleton: skeletons.rows,
    load: () => getJSON('repos.json'),
    errorText: 'The repository list could not be loaded.',
    render: (repos, fresh) => {
      reposLoaded = true;
      if (!repos.length) {
        pane.replaceChildren(el('p', { class: 'empty', text: 'No public repositories to show yet.' }));
        return;
      }
      pane.replaceChildren(el('ul', { class: 'repos' + (fresh ? ' fresh' : '') }, repos.map(r =>
        el('li', { class: 'repo' },
          el('a', { href: r.url, rel: 'noopener', target: '_blank', text: r.name }),
          el('span', { class: 'meta', text: [r.language, r.license].filter(Boolean).join(' · ') }),
          r.description ? el('p', { text: r.description }) : null
        ))));
    }
  });
}

function selectTab(name, focus = false) {
  tab = name;
  document.querySelectorAll('.tabs [role="tab"]').forEach(t => {
    const on = t.dataset.tab === name;
    t.setAttribute('aria-selected', String(on));
    t.tabIndex = on ? 0 : -1;
    $(t.getAttribute('aria-controls')).hidden = !on;
    if (on && focus) t.focus();
  });
  if (name === 'repos') loadRepos();
}

function setLicence(article) {
  $('license-link').href = article ? CC : 'LICENSE.txt';
  $('license-meta').content = article ? 'CC BY-NC-ND 4.0' : 'MIT';
}

const isExternal = src => /^([a-z][a-z0-9+.-]*:|\/\/)/i.test(src);

function enhance(root, post) {
  const base = `posts/${post.category}/`;
  root.querySelectorAll('h1, h2, h3, h4, h5, h6').forEach(h => {
    const level = { H1: 'h3', H2: 'h3', H3: 'h4' }[h.tagName] || 'h5';
    const n = document.createElement(level);
    n.append(...h.childNodes);
    h.replaceWith(n);
  });
  let count = 0;
  root.querySelectorAll('img').forEach(img => {
    const src = img.getAttribute('src') || '';
    const alt = img.getAttribute('alt') || '';
    const fig = el('figure', { class: 'media' });
    if (!src || isExternal(src)) {
      fig.classList.add('failed');
      fig.style.aspectRatio = '16 / 9';
      fig.textContent = alt || 'Image unavailable';
      (img.closest('p') && img.closest('p').childNodes.length === 1 ? img.closest('p') : img).replaceWith(fig);
      return;
    }
    const dims = (post.images || {})[src];
    fig.style.aspectRatio = dims ? `${dims.width} / ${dims.height}` : '16 / 9';
    const pic = el('img', { alt, decoding: 'async', loading: count++ === 0 ? 'eager' : 'lazy' });
    if (dims) { pic.width = dims.width; pic.height = dims.height; }
    pic.addEventListener('load', () => fig.classList.add('loaded'), { once: true });
    pic.addEventListener('error', () => {
      fig.classList.add('failed');
      fig.replaceChildren(document.createTextNode(alt || 'Image unavailable'));
    }, { once: true });
    pic.src = new URL(src, new URL(base, location.href)).pathname.replace(/^.*?(posts\/)/, '$1');
    fig.append(pic);
    const p = img.closest('p');
    (p && p.childNodes.length === 1 ? p : img).replaceWith(fig);
  });
  root.querySelectorAll('table').forEach(t => {
    const wrap = el('div', { class: 'table-wrap', tabindex: '0' });
    t.replaceWith(wrap);
    wrap.append(t);
  });
  root.querySelectorAll('pre').forEach(p => p.setAttribute('tabindex', '0'));
  root.querySelectorAll('a[href]').forEach(a => {
    const href = a.getAttribute('href');
    if (/^(javascript|data|vbscript):/i.test(href)) { a.removeAttribute('href'); return; }
    if (isExternal(href) && !/^mailto:/i.test(href)) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
  });
  root.querySelectorAll('input').forEach(i => { if (i.type !== 'checkbox') i.remove(); else i.disabled = true; });
}

function renderArticle(post, md, fresh, target, titleId) {
  const body = md.replace(/^﻿?---\r?\n[\s\S]*?\r?\n---\r?\n?/, '');
  const clean = DOMPurify.sanitize(marked.parse(body), { ALLOWED_TAGS, ALLOWED_ATTR, ALLOW_DATA_ATTR: false });
  const inert = new DOMParser().parseFromString(`<div>${clean}</div>`, 'text/html').body.firstElementChild;
  enhance(inert, post);
  const content = el('div', { class: 'post-content' });
  content.append(...document.adoptNode(inert).childNodes);
  const year = (post.date || '').slice(0, 4) || new Date().getFullYear();
  const header = el('header', {},
    el('h2', { id: titleId, tabindex: '-1', text: post.title }),
    el('p', {}, fmtDate(post.date), post.repo ? [' · ', el('a', { href: post.repo, rel: 'noopener', target: '_blank', text: 'Repository' })] : null));
  const note = el('footer', { class: 'licence-note' },
    el('p', {}, `© ${year} Euan Williams-Cobley. Licensed under `, el('a', { href: CC, rel: 'license noopener', target: '_blank', text: 'CC BY-NC-ND 4.0' }), '.'),
    config ? el('p', {}, 'Permissions beyond this licence: ', mailLink(config.contact.general), '.') : null);
  target.replaceChildren(el('div', { class: 'prose' + (fresh ? ' fresh' : '') }, header, content, note));
}

export function openArticle(cat, slug, focus) {
  const reader = $('reader');
  const body = $('reader-body');
  if (openSlug === `${cat}/${slug}` && !reader.hidden) return;
  openSlug = `${cat}/${slug}`;
  const run = ++readerRun;
  selectTab(cat);
  stopAuto();
  reader.hidden = false;
  body.scrollTop = 0;
  body.replaceChildren();
  setLicence(true);
  let post = null;
  track(body, {
    skeleton: skeletons.reader,
    load: async () => {
      const idx = await loadIndex();
      post = (idx.posts || []).find(p => p.category === cat && p.slug === slug);
      if (!post) throw new Error('missing');
      return getText(`posts/${cat}/${slug}.md`);
    },
    errorText: 'This article could not be loaded.',
    render: (md, fresh) => {
      if (run !== readerRun) return;
      renderArticle(post, md, fresh, body, 'reader-title');
      document.title = `${post.title} · Euan Williams-Cobley`;
      if (focus) $('reader-title').focus({ preventScroll: true });
    }
  });
}

export function closeArticle() {
  stopAuto();
  readerRun++;
  openSlug = null;
  $('reader').hidden = true;
  setLicence(false);
  document.title = 'Euan Williams-Cobley';
}

let blogSlug = null;
let blogRun = 0;

export function enterBlog() {
  const pane = $('blog-list');
  if (pane.dataset.loaded) return;
  track(pane, {
    skeleton: skeletons.cards,
    load: loadIndex,
    errorText: 'The post list could not be loaded.',
    render: (_, fresh) => { pane.dataset.loaded = '1'; renderList(pane, 'blog', fresh, 'No posts yet.'); }
  });
}

export function openBlogPost(slug, focus) {
  const card = $('blog-card');
  const body = $('blog-reader');
  if (blogSlug === slug && !body.hidden) return;
  blogSlug = slug;
  const run = ++blogRun;
  card.classList.add('reading');
  $('blog-list').hidden = true;
  $('blog-back').hidden = false;
  body.hidden = false;
  body.scrollTop = 0;
  body.replaceChildren();
  setLicence(true);
  let post = null;
  track(body, {
    skeleton: skeletons.reader,
    load: async () => {
      const idx = await loadIndex();
      post = (idx.posts || []).find(p => p.category === 'blog' && p.slug === slug);
      if (!post) throw new Error('missing');
      return getText(`posts/blog/${slug}.md`);
    },
    errorText: 'This post could not be loaded.',
    render: (md, fresh) => {
      if (run !== blogRun) return;
      renderArticle(post, md, fresh, body, 'blog-reader-title');
      document.title = `${post.title} · Euan Williams-Cobley`;
      if (focus) $('blog-reader-title').focus({ preventScroll: true });
    }
  });
}

export function closeBlogPost() {
  if (blogSlug === null) return;
  blogRun++;
  blogSlug = null;
  $('blog-card').classList.remove('reading');
  $('blog-reader').hidden = true;
  $('blog-back').hidden = true;
  $('blog-list').hidden = false;
  setLicence(false);
  document.title = 'Euan Williams-Cobley';
}

let autoFrame = 0;
let lastTs = 0;
let carry = 0;

function stopAuto() {
  cancelAnimationFrame(autoFrame);
  autoFrame = 0;
  $('auto').checked = false;
}

function stepAuto(ts) {
  const body = $('reader-body');
  const dt = lastTs ? Math.min(64, ts - lastTs) : 16;
  lastTs = ts;
  carry += (+$('speed').value * 14 * dt) / 1000;
  const px = Math.floor(carry);
  carry -= px;
  if (px) body.scrollTop += px;
  if (body.scrollTop + body.clientHeight >= body.scrollHeight - 1) { stopAuto(); return; }
  autoFrame = requestAnimationFrame(stepAuto);
}

export function initMonitor(cfg) {
  config = cfg;
  const tabs = [...document.querySelectorAll('.tabs [role="tab"]')];
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => {
      if (!$('reader').hidden) location.hash = '#/projects';
      selectTab(t.dataset.tab);
    });
    t.addEventListener('keydown', e => {
      const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (e.key === 'Home' || e.key === 'End' || d) {
        e.preventDefault();
        const next = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : (i + d + tabs.length) % tabs.length;
        if (!$('reader').hidden) location.hash = '#/projects';
        selectTab(tabs[next].dataset.tab, true);
      }
    });
  });

  $('auto').addEventListener('change', e => {
    if (e.target.checked) {
      lastTs = 0;
      carry = 0;
      autoFrame = requestAnimationFrame(stepAuto);
    } else stopAuto();
  });
  const body = $('reader-body');
  const manual = () => { if (autoFrame) stopAuto(); };
  ['wheel', 'touchstart', 'pointerdown'].forEach(ev => body.addEventListener(ev, manual, { passive: true }));
  body.addEventListener('keydown', e => { if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', ' ', 'Home', 'End'].includes(e.key)) manual(); });
}

export function enterProjects() {
  loadLists();
  if (tab === 'repos') loadRepos();
}

export function focusTabs() {
  const active = document.querySelector('.tabs [aria-selected="true"]');
  if (active) active.focus({ preventScroll: true });
}
