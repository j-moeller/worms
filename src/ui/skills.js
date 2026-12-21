/* ---------- skills: a tree per class; tap an icon for its title and description ----------
 * The skills screen between levels (SkillsScreen), and the tree it draws, which the Mutate tree in a level
 * draws too (treeHTML, skTabs, skInfo, CLASS_ORDER; through Ui). */
import { SKILLS, SKILL_PARENT, SKILL_CLASSES } from '../data.js';
import { $, esc, on, I, skIco, skillsIco, clsIco } from '../kit.js';

/** @typedef {'own' | 'open' | 'locked'} SkillState  owned, can be learned next, or not yet */

export const CLASS_ORDER = ['attack', 'stealth', 'recon', 'coord'];

// tidy tree: leaves side by side, parents centred above their children
/** @param {string} cls */
function skillTree(cls) {
  const ids = Object.keys(SKILLS).filter((id) => SKILLS[id].cls === cls);
  const kids = (/** @type {string} */ id) => ids.filter((k) => SKILL_PARENT[k] === id);
  const roots = ids.filter((id) => !SKILL_PARENT[id] || !ids.includes(SKILL_PARENT[id]));
  /** @type {Record<string, { x: number, y: number }>} */
  const pos = {};
  let leaf = 0, depth = 0;
  /** @param {string} id @param {number} d */
  const place = (id, d) => {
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
 * @param {string} tab the class @param {string | null} sel the skill selected @param {(id: string) => SkillState} st
 * @returns {string}
 */
export function treeHTML(tab, sel, st) {
  const t = skillTree(tab);
  // slot size of the tree: shrink on short screens so every row stays visible
  const SY = Math.max(66, Math.min(96, Math.floor((innerHeight - 150) / t.rows))), SX = Math.max(76, Math.min(92, SY));
  const W = t.cols * SX, H = t.rows * SY;
  const xy = (/** @type {string} */ id) => [(t.pos[id].x + 0.5) * SX, (t.pos[id].y + 0.5) * SY];
  const lines = t.ids.filter((id) => SKILL_PARENT[id] && t.pos[SKILL_PARENT[id]]).map((id) => {
    const [x1, y1] = xy(SKILL_PARENT[id]), [x2, y2] = xy(id), my = (y1 + y2) / 2;
    return `<path class="${st(id) === 'own' ? 'own' : ''}" d="M${x1} ${y1}V${my}H${x2}V${y2}"/>`;
  }).join('');
  const nodes = t.ids.map((id) => {
    const [x, y] = xy(id), k = st(id);
    return `<button class="sk-node ${k} ${sel === id ? 'sel' : ''}" data-sk="${id}" style="left:${x}px;top:${y}px" aria-label="${esc(SKILLS[id].name)}">${skIco(id)}${k === 'locked' ? `<span class="sk-lock">${I.lock}</span>` : ''}</button>`;
  }).join('');
  return `<div class="sk-tree" style="width:${W}px;height:${H}px"><svg class="sk-lines" width="${W}" height="${H}" aria-hidden="true">${lines}</svg>${nodes}</div>`;
}
/** the tabs, one per class @param {string} tab the class shown @returns {string} */
export const skTabs = (tab) => `<div class="sk-tabs" role="tablist">${CLASS_ORDER.map((c) => `<button role="tab" data-tab="${c}" aria-selected="${c === tab}">${clsIco(c)}<span>${esc(SKILL_CLASSES[c].name)}</span></button>`).join('')}</div>`;
/** a skill's title and description @param {string} id @returns {string} */
export const skInfo = (id) => `<div class="phead"><h3><span class="sk-big">${skIco(id)}</span>${esc(SKILLS[id].name)}</h3><button class="icon-btn" data-unsel aria-label="Close">${I.close}</button></div>
          <p>${esc(SKILLS[id].info)}</p>`;

// between levels: what the worm has, and what it can learn next by mutating. Nothing to buy.
export class SkillsScreen {
  /**
   * @param {import('./ui.js').Ui} ui @param {() => void} back where Back goes
   * @param {string} [tab] the class shown @param {string | null} [sel] the skill selected
   */
  constructor(ui, back, tab = 'attack', sel = null) {
    this.ui = ui;
    this.back = back;
    this.tab = tab;
    this.sel = sel;
  }

  /** @param {string} id @returns {SkillState} */
  st(id) { const p = this.ui.progress; return p.owns(id) ? 'own' : p.nextUp(id) ? 'open' : 'locked'; }

  /** the screen's markup */
  render() {
    const { tab, sel } = this, owns = (/** @type {string} */ id) => this.ui.progress.owns(id);
    return `
      <div class="screen skills-screen">
        <div class="top"><button class="icon-btn" id="back" aria-label="Back">${I.back}</button><h2>${skillsIco()} Skills</h2></div>
        ${skTabs(tab)}
        <div class="sk-body">
          <div class="sk-area">${treeHTML(tab, sel, (id) => this.st(id))}</div>
          ${sel ? `<aside class="sk-detail">${skInfo(sel)}${owns(sel) ? '<div class="sk-buy"><span></span><span class="chip owned">Owned</span></div>' : ''}</aside>` : ''}
        </div>
      </div>`;
  }

  /** draws it again (another tab, another skill) */
  rerender() { this.ui.app.innerHTML = this.render(); $('#back').onclick = this.back; }

  /** shows the screen */
  show() {
    const app = this.ui.app;
    this.ui.show(this.render(), () => {
      $('#back').onclick = this.back;
      on(app, '[data-tab]', 'click', (b) => { this.tab = b.dataset.tab; this.sel = null; this.rerender(); });
      on(app, '[data-sk]', 'click', (b) => { this.sel = this.sel === b.dataset.sk ? null : b.dataset.sk; this.rerender(); });
      on(app, '[data-unsel]', 'click', () => { this.sel = null; this.rerender(); });
    });
  }
}
