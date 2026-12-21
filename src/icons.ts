/* The icons: inline SVG drawn for this game (no emoji), kept as data, built as elements (dom.ts) each time one is
 * shown. An icon is its <svg>'s attributes and its shapes; a shape is [tag, attributes, ...shapes inside]. */
import { svgEl, h } from './dom.ts';
import type { Attrs } from './dom.ts';
import { shapeOf } from './graph.ts';

/** a shape: its tag, its attributes, the shapes inside it */
export type Part = readonly [tag: keyof SVGElementTagNameMap, at: Attrs, ...kids: Part[]];
/** an icon: its <svg>'s attributes (a 24 × 24 viewBox unless they say otherwise), then its shapes */
type IconDef = readonly [at: Attrs, ...parts: Part[]];

/** a shape, as an element */
export const build = ([tag, at, ...kids]: Part): SVGElement => svgEl(tag, at, kids.map(build));

const ICONS = {
  palette: [{ fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, ['path', { d: 'M12 3a9 9 0 100 18c1.1 0 1.6-.9 1.2-1.8l-.4-.9c-.5-1 .3-2.3 1.4-2.3H17a4 4 0 004-4c0-5-4-9-9-9z' }], ['circle', { cx: 7.5, cy: 11, r: 1.2, fill: 'currentColor' }], ['circle', { cx: 10.5, cy: 7, r: 1.2, fill: 'currentColor' }], ['circle', { cx: 15.5, cy: 7.5, r: 1.2, fill: 'currentColor' }]],
  menu: [{ fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round' }, ['path', { d: 'M4 7h16M4 12h16M4 17h16' }]],
  back: [{ fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, ['path', { d: 'M15 5l-7 7 7 7' }]],
  exit: [{ fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, ['path', { d: 'M10 4H5v16h5M14 8l4 4-4 4M18 12H9' }]],
  close: [{ fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round' }, ['path', { d: 'M6 6l12 12M18 6L6 18' }]],
  worm: [{ fill: 'none', stroke: 'currentColor', 'stroke-width': 2.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, ['path', { d: 'M3 15c1.6-3.4 3.8-3.4 5.4 0s3.8 3.4 5.4 0 3.2-4.6 5.4-4.6' }], ['circle', { cx: 20.4, cy: 8.6, r: 1.9, fill: 'currentColor', stroke: 'none' }]],
  bolt: [{ fill: 'currentColor' }, ['path', { d: 'M13 2L4 14h7l-1 8 9-12h-7z' }]],
  lock: [{ fill: 'none', stroke: 'currentColor', 'stroke-width': 2, width: 18, height: 18 }, ['rect', { x: 5, y: 11, width: 14, height: 10, rx: 2 }], ['path', { d: 'M8 11V8a4 4 0 018 0v3' }]],
  check: [{ fill: 'none', stroke: 'currentColor', 'stroke-width': 3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', width: 18, height: 18 }, ['path', { d: 'M5 12l5 5L20 7' }]],
  brain: [{ fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', width: 18, height: 18 }, ['path', { d: 'M9 4a3 3 0 00-3 3 3 3 0 00-2 5 3 3 0 002 5 3 3 0 006 1V5a3 3 0 00-3-1zM15 4a3 3 0 013 3 3 3 0 012 5 3 3 0 01-2 5 3 3 0 01-6 1' }]],
  cls_attack: [{ fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round' }, ['circle', { cx: 12, cy: 12, r: 6.5 }], ['circle', { cx: 12, cy: 12, r: 1.5, fill: 'currentColor' }], ['path', { d: 'M12 2v4M12 18v4M2 12h4M18 12h4' }]],
  cls_stealth: [{ fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, ['path', { d: 'M3 3l18 18M10.6 10.6a2 2 0 002.8 2.8M9.9 5.2A9.5 9.5 0 0112 5c5 0 9 4.5 10 7-.4 1-1.2 2.3-2.4 3.5M6.2 6.3C4.1 7.6 2.6 9.6 2 12c1 2.5 5 7 10 7 1.7 0 3.3-.5 4.7-1.3' }]],
  cls_recon: [{ fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round' }, ['circle', { cx: 10.5, cy: 10.5, r: 6.5 }], ['path', { d: 'M20 20l-4.8-4.8' }]],
  cls_coord: [{ fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round' }, ['circle', { cx: 5.5, cy: 6, r: 2.5 }], ['circle', { cx: 18.5, cy: 6, r: 2.5 }], ['circle', { cx: 12, cy: 18.5, r: 2.5 }], ['path', { d: 'M8 6h8M7 8.2l3.8 8M17 8.2l-3.8 8' }]],
  infect: [{ fill: 'none', stroke: 'currentColor', 'stroke-width': 2.2, 'stroke-linecap': 'round' }, ['circle', { cx: 12, cy: 12, r: 3.2, fill: 'currentColor' }], ['path', { d: 'M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4M5.3 5.3l2.8 2.8M15.9 15.9l2.8 2.8M18.7 5.3l-2.8 2.8M8.1 15.9l-2.8 2.8' }]],
  // the tutorial's
  next: [{ fill: 'none', stroke: 'currentColor', 'stroke-width': 2.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, ['path', { d: 'M5 12h14M13 6l6 6-6 6' }]],
  radar: [{ fill: 'none', stroke: 'currentColor', 'stroke-width': 2.2, 'stroke-linecap': 'round' }, ['circle', { cx: 12, cy: 12, r: 9 }], ['circle', { cx: 12, cy: 12, r: 5 }], ['path', { d: 'M12 12l6.4-6.4' }]],
  scan: [{ fill: 'none', stroke: 'currentColor', 'stroke-width': 2.2, 'stroke-linecap': 'round' }, ['circle', { cx: 10.5, cy: 10.5, r: 6.5 }], ['path', { d: 'M20 20l-4.8-4.8' }], ['circle', { cx: 10.5, cy: 10.5, r: 2.2, fill: 'currentColor' }]],
} satisfies Record<string, IconDef>;
export type IconName = keyof typeof ICONS;

/** an icon, as a new <svg> (more attributes: extra) */
export function icon(name: IconName, extra?: Attrs): SVGSVGElement {
  const [at, ...parts] = ICONS[name] as IconDef;
  return svgEl('svg', { viewBox: '0 0 24 24', ...at, ...extra }, parts.map(build));
}
/** the compute bolt, in its coloured badge */
export const boltIco = (cls = 'poison'): HTMLSpanElement => h('span', { class: `ico ${cls}` }, icon('bolt'));
export const skillsIco = (): HTMLSpanElement => h('span', { class: 'ico skills-ico' }, icon('brain'));
/** a skill class's icon (attack, stealth, recon, coord) */
export const clsIco = (c: string): HTMLSpanElement => h('span', { class: 'ico cls-ico' }, icon(`cls_${c}` as IconName));

/* one icon per skill (24 × 24, stroked) */
const SK: Record<string, readonly Part[]> = {
  exploit: [['rect', { x: 5, y: 11, width: 14, height: 10, rx: 2 }], ['path', { d: 'M8 11V7a4 4 0 017.6-1.8' }], ['path', { d: 'M12 15v2' }]],
  prompt: [['rect', { x: 2.5, y: 6, width: 14, height: 11, rx: 2 }], ['path', { d: 'M2.5 8.5l7 4.5 7-4.5M17.5 14.5h4M19.5 12.5l2 2-2 2' }]],
  credentials: [['circle', { cx: 7.5, cy: 12, r: 4 }], ['path', { d: 'M11.5 12H21M17.5 12v3M20.5 12v2.5' }]],
  autonomous: [['circle', { cx: 5.5, cy: 12, r: 2.2 }], ['path', { d: 'M8 11l9-5M8 12h11M8 13l9 5M14.4 4.9l2.6 1.1-1.1 2.6M17 10l2 2-2 2M15.9 15.4l1.1 2.6-2.6 1.1' }]],
  kitPrinter: [['path', { d: 'M7 9V3h10v6M7 18H5a2 2 0 01-2-2v-5a2 2 0 012-2h14a2 2 0 012 2v5a2 2 0 01-2 2h-2M7 14h10v7H7z' }]],
  kitTV: [['rect', { x: 3, y: 5, width: 18, height: 12, rx: 2 }], ['path', { d: 'M8 21h8M12 17v4' }]],
  kitRouter: [['rect', { x: 3, y: 13, width: 18, height: 7, rx: 2 }], ['path', { d: 'M7 13L5.5 6M17 13l1.5-7M7 16.5h.01M10 16.5h.01' }]],
  fwHole: [['path', { d: 'M3 5h7v14H3zM14 5h7v14h-7zM3 9.7h7M14 9.7h7M3 14.3h7M14 14.3h7M6.5 5v4.7M17.5 5v4.7M6.5 14.3V19M17.5 14.3V19' }]],
  lieLow: [['path', { d: 'M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z' }]],
  admin: [['path', { d: 'M4.5 17L3 7.5l5 3.8L12 5l4 6.3 5-3.8-1.5 9.5zM4.5 20.5h15' }]],
  fakeLogs: [['path', { d: 'M13 3H6.5A1.5 1.5 0 005 4.5v15A1.5 1.5 0 006.5 21H11M8.5 8h6M8.5 12h4' }], ['path', { d: 'M19 11l2 2-7 7h-2v-2z' }]],
  lowProfile: [['path', { d: 'M4 9h4l5-4v14l-5-4H4z' }], ['path', { d: 'M16.5 10a3 3 0 010 4' }]],
  mutate: [['path', { d: 'M8 8l-4 4 4 4M16 8l4 4-4 4M13.5 5.5l-3 13' }]],
  ticketFlood: [['rect', { x: 8, y: 3, width: 13, height: 9, rx: 1.5 }], ['rect', { x: 5.5, y: 7, width: 13, height: 9, rx: 1.5, fill: 'var(--sk-bg)' }], ['rect', { x: 3, y: 11, width: 13, height: 9, rx: 1.5, fill: 'var(--sk-bg)' }]],
  decoy: [['circle', { cx: 12, cy: 12, r: 3 }], ['path', { d: 'M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4M5.3 5.3l2.8 2.8M15.9 15.9l2.8 2.8M18.7 5.3l-2.8 2.8M8.1 15.9l-2.8 2.8' }]],
  mailSpam: [['rect', { x: 3, y: 6, width: 18, height: 12, rx: 2 }], ['path', { d: 'M3 8.5l9 6 9-6M4 20.5L20 3.5' }]],
  recon: [['circle', { cx: 12, cy: 12, r: 9 }], ['circle', { cx: 12, cy: 12, r: 5 }], ['path', { d: 'M12 12l6.4-6.4' }]],
  scan: [['circle', { cx: 10.5, cy: 10.5, r: 6.5 }], ['path', { d: 'M20 20l-4.8-4.8' }], ['circle', { cx: 10.5, cy: 10.5, r: 2.2 }]],
  research: [['path', { d: 'M9 3h6M10 3v6L4.5 18.5A1.7 1.7 0 006 21h12a1.7 1.7 0 001.5-2.5L14 9V3M7 15h10' }]],
  board: [['circle', { cx: 12, cy: 10, r: 2 }], ['path', { d: 'M12 12v9M7.8 5.8a6 6 0 000 8.4M16.2 5.8a6 6 0 010 8.4M4.9 2.9a10 10 0 000 14.2M19.1 2.9a10 10 0 010 14.2' }]],
  encrypt: [['rect', { x: 5, y: 11, width: 14, height: 10, rx: 2 }], ['path', { d: 'M8 11V7.5a4 4 0 018 0V11M9 16h.01M12 16h.01M15 16h.01' }]],
  efficient: [['path', { d: 'M3.5 17a9 9 0 1117 0' }], ['path', { d: 'M12 15l4.5-5' }], ['circle', { cx: 12, cy: 15, r: 1.6 }]],
};
/** a skill's icon */
export const skIcon = (id: string): SVGSVGElement => svgEl('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }, (SK[id] || []).map(build));

/** a machine's shape as a small icon (tone: grey, cap …) */
export function shapeIcon(name: string, tone = 'grey', size = 22): SVGSVGElement {
  const sh = shapeOf(name);
  const r = sh.r + 1;
  return svgEl('svg', { class: `shape-ico ${tone}`, width: size, height: size, viewBox: `${(-r).toFixed(1)} ${(-r).toFixed(1)} ${(2 * r).toFixed(1)} ${(2 * r).toFixed(1)}`, 'aria-hidden': 'true' },
    svgEl('g', { transform: `scale(${sh.scale})` }, svgEl('path', { class: 'b', d: sh.sil }), svgEl('path', { class: 'o', d: sh.line }), svgEl('path', { class: 'dt', d: sh.detail })));
}
