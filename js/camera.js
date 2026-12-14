// SPDX-License-Identifier: MIT

export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

export const isTall = () => innerWidth / innerHeight < 0.85;

export class Camera {
  constructor(el, width, height) {
    this.el = el;
    this.w = width;
    this.h = height;
    this.t = { x: 0, y: 0, s: 1 };
    this.anim = null;
  }

  fit(preset, mode = 'cover') {
    const vw = innerWidth;
    const vh = innerHeight;
    const r = isTall() && preset.tall ? preset.tall : preset;
    let s = mode === 'cover' ? Math.max(vw / r.w, vh / r.h, vw / this.w, vh / this.h) : Math.min(vw / r.w, vh / r.h);
    let x = vw / 2 - r.cx * s;
    let y = vh / 2 - r.cy * s;
    if (mode === 'cover') {
      x = Math.min(0, Math.max(vw - this.w * s, x));
      y = Math.min(0, Math.max(vh - this.h * s, y));
    }
    return { x, y, s };
  }

  css({ x, y, s }) {
    return `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale(${s.toFixed(5)})`;
  }

  current() {
    if (!this.anim) return this.t;
    const m = new DOMMatrixReadOnly(getComputedStyle(this.el).transform);
    return { x: m.e, y: m.f, s: m.a };
  }

  stop() {
    if (!this.anim) return;
    const c = this.current();
    this.anim.cancel();
    this.anim = null;
    this.t = c;
    this.el.style.transform = this.css(c);
    this.el.classList.remove('moving');
  }

  set(t) {
    this.stop();
    this.t = t;
    this.el.style.transform = this.css(t);
  }

  to(t, duration, easing = 'cubic-bezier(.65, 0, .35, 1)') {
    const from = this.current();
    this.stop();
    if (duration <= 0 || reducedMotion.matches) {
      this.set(t);
      return Promise.resolve();
    }
    this.el.classList.add('moving');
    const a = this.el.animate([{ transform: this.css(from) }, { transform: this.css(t) }], { duration, easing, fill: 'forwards' });
    this.anim = a;
    this.t = t;
    return a.finished.then(() => {
      if (this.anim !== a) return;
      this.el.style.transform = this.css(t);
      a.cancel();
      this.anim = null;
      this.el.classList.remove('moving');
    }, () => {});
  }
}

export function fade(el, from, to, duration) {
  if (duration <= 0 || reducedMotion.matches) return Promise.resolve();
  return el.animate([{ opacity: from }, { opacity: to }], { duration, easing: 'ease' }).finished.catch(() => {});
}
