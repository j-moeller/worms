/* Shared by every screen: DOM and text helpers, easing and tweens, haptics, icons. No game state.
 * Pure functions and constants, exported one by one (a bundle keeps only what is used). */
import { shapeOf } from './graph.ts';

export const SVGNS = 'http://www.w3.org/2000/svg';
/** The first element that matches, typed as the caller expects (HTMLElement unless said otherwise). */
export const $ = <E extends Element = HTMLElement>(sel: string, el: ParentNode = document): E => el.querySelector<E>(sel) as E;
const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s: unknown): string => String(s).replace(/[&<>"']/g, (c) => ESC[c]);
export const fmt = (x: number): string => (x >= 10000 ? (x / 1000).toFixed(1) + 'k' : Math.floor(x).toLocaleString('en-US'));
export const fmt1 = (x: number): string => (x >= 100 ? Math.round(x).toString() : x.toFixed(1).replace(/\.0$/, ''));
export const reduceMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches; // false outside a browser
/** fn(target, event) for events on el whose target is (inside) an element matching sel */
export function on(el: Element, sel: string, ev: string, fn: (t: HTMLElement, e: Event) => void): void { el.addEventListener(ev, (e) => { const t = (e.target as Element).closest<HTMLElement>(sel); if (t && el.contains(t)) fn(t, e); }); }
export const now = (): number => performance.now();
export const svgEl = <K extends keyof SVGElementTagNameMap>(tag: K, attrs?: Record<string, string | number>): SVGElementTagNameMap[K] => { const el = document.createElementNS(SVGNS, tag); for (const k in attrs) el.setAttribute(k, String(attrs[k])); return el; };
/* Writes that leave the DOM alone when it already shows the value. The check is made against the DOM itself
 * (or, for styles, against what the browser read back), so there is nothing to keep in step when the rules or
 * the drawing change, and a value someone else changed is written again. Styles take CSS names ('width',
 * '--zf'). */
export const setText = (el: Element | null, v: string | number): void => { v = String(v); if (el && el.textContent !== v) el.textContent = v; };
export const setAttr = (el: Element | null, k: string, v: string | number): void => { v = String(v); if (el && el.getAttribute(k) !== v) el.setAttribute(k, v); };
const styleSeen = new WeakMap<ElementCSSInlineStyle, Record<string, { v: string; read: string }>>();
export const setStyle = (el: (Element & ElementCSSInlineStyle) | null, k: string, v: string): void => {
  if (!el) return;
  let m = styleSeen.get(el);
  if (!m) styleSeen.set(el, (m = {}));
  const c = m[k];
  if (c && c.v === v && el.style.getPropertyValue(k) === c.read) return;
  el.style.setProperty(k, v);
  m[k] = { v, read: el.style.getPropertyValue(k) };
};
export const setA = (el: Element | null, at: Record<string, string | number>): void => { for (const k in at) setAttr(el, k, typeof at[k] === 'number' ? at[k].toFixed(2) : at[k]); };
export const buzz = (ms: number): void => { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* not supported */ } };
export const later = (ms: number): Promise<void> => new Promise((res) => setTimeout(res, reduceMotion ? 0 : ms));
export const SPRING = 'cubic-bezier(.2,1.4,.4,1)';

/* ---------- easing and tweens ---------- */
export type Ease = (t: number) => number;
export const easeOut: Ease = (t) => 1 - Math.pow(1 - t, 3);
export const easeIn: Ease = (t) => t * t * t;
export const easeGentle: Ease = (t) => 1 - (1 - t) * (1 - t); // a steadier ease-out, for the radar
export const easeInOut: Ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const easeInOutQuad: Ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
export const easeBack: Ease = (t) => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
export const smooth = (a: number, b: number, x: number): number => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// The glow on the finger (a swipe's orb, the INFECT glow) beats: a fast rise, then a slow release that lasts
// until the next beat, in a loop. ms: since it began (it begins at rest), amp 0..1 (it eases in and out).
// Gives what to multiply the glow's radius, its dot's radius and its opacity by. Still with reduced motion.
const HEART = { cycle: 1000, lead: 120, rise: 60 };
const heart = (ms: number): number => {
  const C = HEART.cycle, R = HEART.rise, t = (((ms - HEART.lead) % C) + C) % C;
  return t < R ? 1 - (1 - t / R) ** 2 : (1 - (t - R) / (C - R)) ** 3; // back to 0 just as the next beat starts
};
/** what to multiply the glow's radius (orb), its dot's radius (core) and its opacity (a) by */
export type Beat = Readonly<{ orb: number; core: number; a: number }>;
const STILL: Beat = Object.freeze({ orb: 1, core: 1, a: 1 });
export const pulse = (ms: number, amp = 1): Beat => {
  if (reduceMotion || amp <= 0) return STILL;
  const b = heart(ms) * amp;
  return { orb: 1 + 0.38 * b, core: 1 + 1.3 * b, a: 1 - 0.3 * amp + 0.3 * b }; // swells and brightens
};
/** fn(eased progress 0..1) every frame for ms; resolves at the end */
export function tween(ms: number, fn: (k: number) => void, ease: Ease = easeOut): Promise<void> {
  return new Promise((res) => {
    if (reduceMotion || ms <= 0) { fn(1); res(); return; }
    const t0 = performance.now();
    const tick = (t: number) => { const k = Math.max(0, Math.min(1, (t - t0) / ms)); fn(ease(k)); if (k < 1) requestAnimationFrame(tick); else res(); };
    requestAnimationFrame(tick);
  });
}
// the click a browser sends after a drag or a hold is not a tap
export function swallowClick(ms = 400): void {
  const stop = () => { window.removeEventListener('click', eat, true); clearTimeout(t); };
  const eat = (e: MouseEvent) => { e.stopPropagation(); e.preventDefault(); stop(); }; // that one click only
  window.addEventListener('click', eat, true);
  const t = setTimeout(stop, ms);
}

/** the big action button at the bottom (INFECT, the tutorial's steps): it rises into place in parent */
export function actionButton(parent: Element, label: string, icon: string): { btn: HTMLButtonElement; rise: Animation } {
  const btn = document.createElement('button');
  btn.className = 'tact';
  btn.innerHTML = icon; // one of our own icons (I)
  btn.appendChild(document.createElement('span')).textContent = label;
  parent.appendChild(btn);
  const rise = btn.animate([{ transform: 'translate(-50%, 140%) scale(.8)', opacity: 0 }, { transform: 'translate(-50%, 0) scale(1)', opacity: 1 }], { duration: reduceMotion ? 1 : 560, easing: SPRING });
  return { btn, rise };
}

/* ---------- icons (inline SVG, no emoji) ---------- */
export const I: Record<string, string> = {
  palette: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a9 9 0 100 18c1.1 0 1.6-.9 1.2-1.8l-.4-.9c-.5-1 .3-2.3 1.4-2.3H17a4 4 0 004-4c0-5-4-9-9-9z"/><circle cx="7.5" cy="11" r="1.2" fill="currentColor"/><circle cx="10.5" cy="7" r="1.2" fill="currentColor"/><circle cx="15.5" cy="7.5" r="1.2" fill="currentColor"/></svg>',
  menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
  exit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 4H5v16h5M14 8l4 4-4 4M18 12H9"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  worm: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 15c1.6-3.4 3.8-3.4 5.4 0s3.8 3.4 5.4 0 3.2-4.6 5.4-4.6"/><circle cx="20.4" cy="8.6" r="1.9" fill="currentColor" stroke="none"/></svg>',
  bolt: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M13 2L4 14h7l-1 8 9-12h-7z"/></svg>',
  lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" width="18" height="18"><path d="M5 12l5 5L20 7"/></svg>',
  brain: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" width="18" height="18"><path d="M9 4a3 3 0 00-3 3 3 3 0 00-2 5 3 3 0 002 5 3 3 0 006 1V5a3 3 0 00-3-1zM15 4a3 3 0 013 3 3 3 0 012 5 3 3 0 01-2 5 3 3 0 01-6 1"/></svg>',
  cls_attack: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="6.5"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/></svg>',
  cls_stealth: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3l18 18M10.6 10.6a2 2 0 002.8 2.8M9.9 5.2A9.5 9.5 0 0112 5c5 0 9 4.5 10 7-.4 1-1.2 2.3-2.4 3.5M6.2 6.3C4.1 7.6 2.6 9.6 2 12c1 2.5 5 7 10 7 1.7 0 3.3-.5 4.7-1.3"/></svg>',
  cls_recon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M20 20l-4.8-4.8"/></svg>',
  cls_coord: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="5.5" cy="6" r="2.5"/><circle cx="18.5" cy="6" r="2.5"/><circle cx="12" cy="18.5" r="2.5"/><path d="M8 6h8M7 8.2l3.8 8M17 8.2l-3.8 8"/></svg>',
  infect: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="3.2" fill="currentColor"/><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4M5.3 5.3l2.8 2.8M15.9 15.9l2.8 2.8M18.7 5.3l-2.8 2.8M8.1 15.9l-2.8 2.8"/></svg>',
  rotate: '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><rect x="20" y="6" width="24" height="40" rx="4"/><path d="M8 40a24 24 0 0040 16M48 56l1-7-7-1"/></svg>',
};
export const boltIco = (cls = 'poison'): string => `<span class="ico ${cls}">${I.bolt}</span>`;
export const skillsIco = (): string => `<span class="ico skills-ico">${I.brain}</span>`;
/* one icon per skill (24 × 24, stroked) */
export const SK: Record<string, string> = {
  exploit: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 017.6-1.8"/><path d="M12 15v2"/>',
  prompt: '<rect x="2.5" y="6" width="14" height="11" rx="2"/><path d="M2.5 8.5l7 4.5 7-4.5M17.5 14.5h4M19.5 12.5l2 2-2 2"/>',
  credentials: '<circle cx="7.5" cy="12" r="4"/><path d="M11.5 12H21M17.5 12v3M20.5 12v2.5"/>',
  autonomous: '<circle cx="5.5" cy="12" r="2.2"/><path d="M8 11l9-5M8 12h11M8 13l9 5M14.4 4.9l2.6 1.1-1.1 2.6M17 10l2 2-2 2M15.9 15.4l1.1 2.6-2.6 1.1"/>',
  kitPrinter: '<path d="M7 9V3h10v6M7 18H5a2 2 0 01-2-2v-5a2 2 0 012-2h14a2 2 0 012 2v5a2 2 0 01-2 2h-2M7 14h10v7H7z"/>',
  kitTV: '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8M12 17v4"/>',
  kitRouter: '<rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 13L5.5 6M17 13l1.5-7M7 16.5h.01M10 16.5h.01"/>',
  fwHole: '<path d="M3 5h7v14H3zM14 5h7v14h-7zM3 9.7h7M14 9.7h7M3 14.3h7M14 14.3h7M6.5 5v4.7M17.5 5v4.7M6.5 14.3V19M17.5 14.3V19"/>',
  lieLow: '<path d="M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z"/>',
  admin: '<path d="M4.5 17L3 7.5l5 3.8L12 5l4 6.3 5-3.8-1.5 9.5zM4.5 20.5h15"/>',
  fakeLogs: '<path d="M13 3H6.5A1.5 1.5 0 005 4.5v15A1.5 1.5 0 006.5 21H11M8.5 8h6M8.5 12h4"/><path d="M19 11l2 2-7 7h-2v-2z"/>',
  lowProfile: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 10a3 3 0 010 4"/>',
  mutate: '<path d="M8 8l-4 4 4 4M16 8l4 4-4 4M13.5 5.5l-3 13"/>',
  ticketFlood: '<rect x="8" y="3" width="13" height="9" rx="1.5"/><rect x="5.5" y="7" width="13" height="9" rx="1.5" fill="var(--sk-bg)"/><rect x="3" y="11" width="13" height="9" rx="1.5" fill="var(--sk-bg)"/>',
  decoy: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4M5.3 5.3l2.8 2.8M15.9 15.9l2.8 2.8M18.7 5.3l-2.8 2.8M8.1 15.9l-2.8 2.8"/>',
  mailSpam: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M3 8.5l9 6 9-6M4 20.5L20 3.5"/>',
  recon: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><path d="M12 12l6.4-6.4"/>',
  scan: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M20 20l-4.8-4.8"/><circle cx="10.5" cy="10.5" r="2.2"/>',
  research: '<path d="M9 3h6M10 3v6L4.5 18.5A1.7 1.7 0 006 21h12a1.7 1.7 0 001.5-2.5L14 9V3M7 15h10"/>',
  board: '<circle cx="12" cy="10" r="2"/><path d="M12 12v9M7.8 5.8a6 6 0 000 8.4M16.2 5.8a6 6 0 010 8.4M4.9 2.9a10 10 0 000 14.2M19.1 2.9a10 10 0 010 14.2"/>',
  encrypt: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7.5a4 4 0 018 0V11M9 16h.01M12 16h.01M15 16h.01"/>',
  efficient: '<path d="M3.5 17a9 9 0 1117 0"/><path d="M12 15l4.5-5"/><circle cx="12" cy="15" r="1.6"/>',
};
export const skIco = (id: string): string => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SK[id] || ''}</svg>`;

export const clsIco = (c: string): string => `<span class="ico cls-ico">${I['cls_' + c]}</span>`;
// a machine's shape as a small icon (tone: grey, cap …)
export function shapeIcon(icon: string, tone = 'grey', size = 22): string {
  const sh = shapeOf(icon);
  const r = sh.r + 1;
  return `<svg class="shape-ico ${tone}" width="${size}" height="${size}" viewBox="${(-r).toFixed(1)} ${(-r).toFixed(1)} ${(2 * r).toFixed(1)} ${(2 * r).toFixed(1)}" aria-hidden="true">
    <g transform="scale(${sh.scale})"><path class="b" d="${sh.sil}"/><path class="o" d="${sh.line}"/><path class="dt" d="${sh.detail}"/></g></svg>`;
}
// suspicion colour: grey → yellow → red
export function heatColor(p: number): string {
  const lerp = (a: number, b: number, t: number) => Math.round(a + (b - a) * t);
  const mix = (c1: number[], c2: number[], t: number) => `rgb(${lerp(c1[0], c2[0], t)},${lerp(c1[1], c2[1], t)},${lerp(c1[2], c2[2], t)})`;
  const g = [139, 145, 156], y = [255, 194, 51], r = [255, 77, 94];
  return p <= 50 ? mix(g, y, p / 50) : mix(y, r, (p - 50) / 50);
}
// how long a recharge takes at a rate
export const days = (cost: number, rate: number): string => (!cost ? 'now' : rate <= 0 ? 'never at this setting' : `≈ ${(cost / rate).toFixed(cost / rate < 10 ? 1 : 0)} d`);
