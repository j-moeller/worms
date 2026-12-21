/* The Mutate tree, a view: when Mutate is picked (mutate:opened) the skill tree opens over the map; the cluster
 * learns the picked skill for the whole worm and splits into two new strands. Its recharge cost grows with the
 * skill. Learning posts 'learn', the back button 'closeMenu'; it closes when the menu does (menu:closed). The
 * game waits while it is open (view.menu). */
import { days } from '../kit.ts';
import { h } from '../dom.ts';
import { icon, skIcon } from '../icons.ts';
import { SKILLS } from '../data.ts';
import type { ClusterId, Parts, SkillOption } from '../types.ts';
import type { GameState } from './state.ts';
import type { Bus } from './core/bus.ts';
import type { Ui } from '../ui/ui.ts';

export class MutateTree {
  static readonly key = 'tree';
  static readonly needs = ['state', 'bus', 'ui'] as const;

  readonly state: GameState;
  readonly bus: Bus;
  readonly ui: Ui;
  /** the open tree (null: closed) */
  el: HTMLElement | null = null;
  // what it was opened for: the cluster and its Mutate option, the cluster's copies and recharge rate then
  cid: ClusterId | null = null;
  o: SkillOption | null = null;
  copies = 0;
  rate = 0;
  tab = 'attack'; // the skill class shown
  /** the skill picked */
  sel: string | null = null;

  constructor({ state, bus, ui }: Pick<Parts, 'state' | 'bus' | 'ui'>) {
    this.state = state;
    this.bus = bus;
    this.ui = ui;
    bus.on('mutate:opened', (data) => this.open(data));
    bus.on('menu:closed', () => this.close());
  }

  open({ cid, o }: { cid: ClusterId; o: SkillOption }): void {
    const sim = this.state.sim, c = sim.ai!.clusters[cid];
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
  st(id: string): 'own' | 'open' | 'locked' {
    const sim = this.state.sim;
    return sim.skills.has(id) ? 'own' : sim.canLearn(id) ? 'open' : 'locked';
  }
  draw(): void {
    const { ui, tab, sel } = this, sim = this.state.sim;
    const cost = sel && this.st(sel) === 'open' ? sim.mutateCost(this.copies, sel) : 0;
    const foot = !sel ? null : this.st(sel) === 'own' ? h('div', { class: 'sk-buy' }, h('span'), h('span', { class: 'chip owned' }, 'Owned'))
      : cost ? h('div', { class: 'sk-buy' }, h('span', { class: 'sk-cost' }, h('span', { class: 'price' }, icon('bolt'), cost), h('small', null, `recharge ${days(cost, this.rate)}`)), h('button', { class: 'btn buy', 'data-learn': sel }, 'Learn')) : null;
    this.el!.replaceChildren(h('div', { class: 'screen skills-screen', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Mutate' },
      h('div', { class: 'top' }, h('button', { class: 'icon-btn', 'data-mback': true, 'aria-label': 'Back' }, icon('back')), h('h2', null, h('span', { class: 'ico skills-ico' }, skIcon('mutate')), 'Mutate')),
      ui.skTabs(tab),
      h('div', { class: 'sk-body' },
        h('div', { class: 'sk-area' }, ui.skillTree(tab, sel, (id: string) => this.st(id))),
        sel && h('aside', { class: 'sk-detail' }, ui.skInfo(sel), foot))));
  }
  click(e: MouseEvent): void {
    const b = (e.target as Element).closest('button');
    if (!b) return;
    if (b.dataset.tab) { this.tab = b.dataset.tab; this.sel = null; this.draw(); }
    else if (b.dataset.sk) { this.sel = this.sel === b.dataset.sk ? null : b.dataset.sk; this.draw(); }
    else if ('unsel' in b.dataset) { this.sel = null; this.draw(); }
    else if ('mback' in b.dataset) this.bus.post('closeMenu');
    else if (b.dataset.learn) this.bus.post('learn', { cid: this.cid!, o: this.o!, gain: b.dataset.learn });
  }
  close(): void { if (this.el) { this.el.remove(); this.el = null; } }

  dispose(): void { this.close(); }
}
