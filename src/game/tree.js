/* The Mutate tree, a view: when Mutate is picked (mutate:opened) the skill tree opens over the map; the cluster
 * learns the picked skill for the whole worm and splits into two new strands. Its recharge cost grows with the
 * skill. Learning posts 'learn', the back button 'closeMenu'; it closes when the menu does (menu:closed). The
 * game waits while it is open (view.menu). */
import { esc, I, skIco, days } from '../kit.js';
import { SKILLS } from '../data.js';

/** @typedef {import('../types').ClusterId} ClusterId */
/** @typedef {import('../types').SkillOption} SkillOption */

export class MutateTree {
  static key = /** @type {const} */ ('tree');
  static needs = /** @type {const} */ (['state', 'bus', 'ui']);

  /** @param {Pick<import('../types').Parts, 'state' | 'bus' | 'ui'>} deps */
  constructor({ state, bus, ui }) {
    this.state = state;
    this.bus = bus;
    this.ui = ui;
    /** the open tree (null: closed) @type {HTMLElement | null} */
    this.el = null;
    // what it was opened for: the cluster and its Mutate option, the cluster's copies and recharge rate then
    /** @type {ClusterId | null} */
    this.cid = null;
    /** @type {SkillOption | null} */
    this.o = null;
    this.copies = 0;
    this.rate = 0;
    this.tab = 'attack'; // the skill class shown
    /** the skill picked @type {string | null} */
    this.sel = null;
    bus.on('mutate:opened', (data) => this.open(data));
    bus.on('menu:closed', () => this.close());
  }

  /** @param {{ cid: ClusterId, o: SkillOption }} data */
  open({ cid, o }) {
    const sim = this.state.sim, c = sim.ai.clusters[cid];
    if (!c) return;
    this.cid = cid;
    this.o = o;
    this.copies = sim.clusterNodes(c).length;
    this.rate = sim.pool(c);
    this.tab = this.ui.CLASS_ORDER.find((cl) => sim.learnable().some((id) => SKILLS[id].cls === cl)) || 'attack';
    this.sel = null;
    this.close();
    this.el = document.createElement('div');
    this.el.className = 'sk-pick';
    this.el.addEventListener('click', (e) => this.click(e));
    this.draw();
    document.body.appendChild(this.el);
  }
  // a skill: 'own' (the worm has it), 'open' (it can learn it) or 'locked'
  /** @param {string} id */
  st(id) {
    const sim = this.state.sim;
    return sim.skills.has(id) ? 'own' : sim.canLearn(id) ? 'open' : 'locked';
  }
  draw() {
    const { ui, tab, sel } = this, sim = this.state.sim;
    const cost = sel && this.st(sel) === 'open' ? sim.mutateCost(this.copies, sel) : 0;
    const foot = !sel ? '' : this.st(sel) === 'own' ? '<div class="sk-buy"><span></span><span class="chip owned">Owned</span></div>'
      : cost ? `<div class="sk-buy"><span class="sk-cost"><span class="price">${I.bolt}${cost}</span><small>recharge ${esc(days(cost, this.rate))}</small></span><button class="btn buy" data-learn="${sel}">Learn</button></div>` : '';
    this.el.innerHTML = `<div class="screen skills-screen" role="dialog" aria-modal="true" aria-label="Mutate">
          <div class="top"><button class="icon-btn" data-mback aria-label="Back">${I.back}</button><h2><span class="ico skills-ico">${skIco('mutate')}</span>Mutate</h2></div>
          ${ui.skTabs(tab)}
          <div class="sk-body">
            <div class="sk-area">${ui.treeHTML(tab, sel, (/** @type {string} */ id) => this.st(id))}</div>
            ${sel ? `<aside class="sk-detail">${ui.skInfo(sel)}${foot}</aside>` : ''}
          </div></div>`;
  }
  /** @param {MouseEvent} e */
  click(e) {
    const b = /** @type {Element} */ (e.target).closest('button');
    if (!b) return;
    if (b.dataset.tab) { this.tab = b.dataset.tab; this.sel = null; this.draw(); }
    else if (b.dataset.sk) { this.sel = this.sel === b.dataset.sk ? null : b.dataset.sk; this.draw(); }
    else if ('unsel' in b.dataset) { this.sel = null; this.draw(); }
    else if ('mback' in b.dataset) this.bus.post('closeMenu');
    else if (b.dataset.learn) this.bus.post('learn', { cid: this.cid, o: this.o, gain: b.dataset.learn });
  }
  close() { if (this.el) { this.el.remove(); this.el = null; } }

  dispose() { this.close(); }
}
