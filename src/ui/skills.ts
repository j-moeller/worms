/* ---------- skills: a tree per class; tap an icon for its title and description ----------
 * The skills screen between levels (SkillsScreen), and the tree it draws, which the Mutate tree in a level
 * draws too (skillTree, skTabs, skInfo, CLASS_ORDER; through Ui). */
import { SKILLS, SKILL_PARENT, SKILL_CLASSES } from '../data.ts';
import { $, on } from '../kit.ts';
import { h, svgEl, frag } from '../dom.ts';
import { icon, skIcon, skillsIco, clsIco } from '../icons.ts';
import type { SkillClass } from '../data.ts';
import type { Ui } from './ui.ts';

/** owned, can be learned next, or not yet */
export type SkillState = 'own' | 'open' | 'locked';

export const CLASS_ORDER: SkillClass[] = ['attack', 'stealth', 'recon', 'coord'];

// tidy tree: leaves side by side, parents centred above their children
function layout(cls: string) {
  const ids = Object.keys(SKILLS).filter((id) => SKILLS[id].cls === cls);
  const kids = (id: string) => ids.filter((k) => SKILL_PARENT[k] === id);
  const roots = ids.filter((id) => !SKILL_PARENT[id] || !ids.includes(SKILL_PARENT[id]));
  const pos: Record<string, { x: number; y: number }> = {};
  let leaf = 0, depth = 0;
  const place = (id: string, d: number) => {
    depth = Math.max(depth, d);
    const ch = kids(id);
    if (!ch.length) pos[id] = { x: leaf++, y: d };
    else { ch.forEach((c) => place(c, d + 1)); pos[id] = { x: (pos[ch[0]].x + pos[ch[ch.length - 1]].x) / 2, y: d }; }
  };
  roots.forEach((r) => place(r, 0));
  return { ids, pos, cols: Math.max(1, leaf), rows: depth + 1 };
}

/**
 * One class of the tree: lines and icons; st(id) is 'own', 'open' (can be learned next) or 'locked'.
 * @param tab the class @param sel the skill selected
 */
export function skillTree(tab: string, sel: string | null, st: (id: string) => SkillState): HTMLElement {
  const t = layout(tab);
  // slot size of the tree: shrink on short screens so every row stays visible
  const SY = Math.max(66, Math.min(96, Math.floor((innerHeight - 150) / t.rows))), SX = Math.max(76, Math.min(92, SY));
  const W = t.cols * SX, H = t.rows * SY;
  const xy = (id: string) => [(t.pos[id].x + 0.5) * SX, (t.pos[id].y + 0.5) * SY];
  const lines = t.ids.filter((id) => SKILL_PARENT[id] && t.pos[SKILL_PARENT[id]]).map((id) => {
    const [x1, y1] = xy(SKILL_PARENT[id]), [x2, y2] = xy(id), my = (y1 + y2) / 2;
    return svgEl('path', { class: st(id) === 'own' ? 'own' : '', d: `M${x1} ${y1}V${my}H${x2}V${y2}` });
  });
  const nodes = t.ids.map((id) => {
    const [x, y] = xy(id), k = st(id);
    return h('button', { class: `sk-node ${k} ${sel === id ? 'sel' : ''}`, 'data-sk': id, style: `left:${x}px;top:${y}px`, 'aria-label': SKILLS[id].name },
      skIcon(id), k === 'locked' && h('span', { class: 'sk-lock' }, icon('lock')));
  });
  return h('div', { class: 'sk-tree', style: `width:${W}px;height:${H}px` }, svgEl('svg', { class: 'sk-lines', width: W, height: H, 'aria-hidden': 'true' }, lines), nodes);
}
/** the tabs, one per class @param tab the class shown */
export const skTabs = (tab: string): HTMLElement => h('div', { class: 'sk-tabs', role: 'tablist' },
  CLASS_ORDER.map((c) => h('button', { role: 'tab', 'data-tab': c, 'aria-selected': String(c === tab) }, clsIco(c), h('span', null, SKILL_CLASSES[c].name))));
/** a skill's title and description */
export const skInfo = (id: string): DocumentFragment => frag(
  h('div', { class: 'phead' }, h('h3', null, h('span', { class: 'sk-big' }, skIcon(id)), SKILLS[id].name), h('button', { class: 'icon-btn', 'data-unsel': true, 'aria-label': 'Close' }, icon('close'))),
  h('p', null, SKILLS[id].info));

// between levels: what the worm has, and what it can learn next by mutating. Nothing to buy.
export class SkillsScreen {
  readonly ui: Ui;
  /** where Back goes */
  readonly back: () => void;
  /** the class shown */
  tab: string;
  /** the skill selected */
  sel: string | null;

  /**
   * @param back where Back goes
   * @param tab the class shown @param sel the skill selected
   */
  constructor(ui: Ui, back: () => void, tab = 'attack', sel: string | null = null) {
    this.ui = ui;
    this.back = back;
    this.tab = tab;
    this.sel = sel;
  }

  st(id: string): SkillState { const p = this.ui.progress; return p.owns(id) ? 'own' : p.nextUp(id) ? 'open' : 'locked'; }

  /** the screen */
  render(): HTMLElement {
    const { tab, sel } = this, owns = (id: string) => this.ui.progress.owns(id);
    return h('div', { class: 'screen skills-screen' },
      h('div', { class: 'top' }, h('button', { class: 'icon-btn', id: 'back', 'aria-label': 'Back' }, icon('back')), h('h2', null, skillsIco(), ' Skills')),
      skTabs(tab),
      h('div', { class: 'sk-body' },
        h('div', { class: 'sk-area' }, skillTree(tab, sel, (id) => this.st(id))),
        sel && h('aside', { class: 'sk-detail' }, skInfo(sel), owns(sel) && h('div', { class: 'sk-buy' }, h('span'), h('span', { class: 'chip owned' }, 'Owned')))));
  }

  /** draws it again (another tab, another skill) */
  rerender() { this.ui.app.replaceChildren(this.render()); $('#back').onclick = this.back; }

  /** shows the screen */
  show() {
    const app = this.ui.app;
    this.ui.show(this.render(), () => {
      $('#back').onclick = this.back;
      on(app, '[data-tab]', 'click', (b) => { this.tab = b.dataset.tab!; this.sel = null; this.rerender(); });
      on(app, '[data-sk]', 'click', (b) => { this.sel = this.sel === b.dataset.sk ? null : b.dataset.sk!; this.rerender(); });
      on(app, '[data-unsel]', 'click', () => { this.sel = null; this.rerender(); });
    });
  }
}
