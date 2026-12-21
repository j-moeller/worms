/* Shared by every screen: DOM and text helpers, easing and tweens, haptics. No game state. (Building elements:
 * dom.ts; the icons: icons.ts.) Pure functions and constants, exported one by one (a bundle keeps only what is used). */
import { h } from './dom.ts';
/** The first element that matches, typed as the caller expects (HTMLElement unless said otherwise). */
export const $ = <E extends Element = HTMLElement>(sel: string, el: ParentNode = document): E => el.querySelector<E>(sel) as E;
export const fmt = (x: number): string => (x >= 10000 ? (x / 1000).toFixed(1) + 'k' : Math.floor(x).toLocaleString('en-US'));
export const fmt1 = (x: number): string => (x >= 100 ? Math.round(x).toString() : x.toFixed(1).replace(/\.0$/, ''));
export const reduceMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches; // false outside a browser
/** fn(target, event) for events on el whose target is (inside) an element matching sel */
export function on(el: Element, sel: string, ev: string, fn: (t: HTMLElement, e: Event) => void): void { el.addEventListener(ev, (e) => { const t = (e.target as Element).closest<HTMLElement>(sel); if (t && el.contains(t)) fn(t, e); }); }
export const now = (): number => performance.now();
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
export function actionButton(parent: Element, label: string, icon: Node): { btn: HTMLButtonElement; rise: Animation } {
  const btn = h('button', { class: 'tact' }, icon, h('span', null, label));
  parent.appendChild(btn);
  const rise = btn.animate([{ transform: 'translate(-50%, 140%) scale(.8)', opacity: 0 }, { transform: 'translate(-50%, 0) scale(1)', opacity: 1 }], { duration: reduceMotion ? 1 : 560, easing: SPRING });
  return { btn, rise };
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
