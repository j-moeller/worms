/* ---------- styles: the colour plans (css/styles/), picked at the bottom right ---------- */
import { on } from '../kit.ts';
import { h } from '../dom.ts';
import { icon } from '../icons.ts';

/** The plans' stylesheets: files beside the page, or, in the single-file build (scripts/build.ts), data: URLs the
 * build puts in through the constant WORMLAB_PLANS. */
const PLANS: Record<string, string> | null = typeof WORMLAB_PLANS === 'undefined' ? null : WORMLAB_PLANS;

/** id, key, name */
const STYLES: Array<[id: string, key: string, name: string]> = [['now', '–', 'Original'], ['a', 'A', 'One colour, one meaning'], ['b', 'B', 'Quiet map, loud signals'], ['c', 'C', 'Two sides']];

export class StylePicker {
  now: string;
  /** the picker (mount) */
  el: HTMLElement | null;
  /** its menu */
  menu: HTMLElement | null;
  /** its button */
  btn: HTMLElement | null;

  /** The picker, not on the page yet (mount). */
  constructor() {
    this.now = 'b'; // Plan B is the default; index.html loads it with the page
    this.el = null;
    this.menu = null;
    this.btn = null;
  }

  /** puts the colour plan id on the page (now: the original, no plan) */
  set(id: string) {
    this.now = id;
    let link = document.getElementById('style-plan') as HTMLLinkElement | null;
    if (id === 'now') { if (link) link.remove(); }
    else {
      if (!link) { link = document.createElement('link'); link.id = 'style-plan'; link.rel = 'stylesheet'; document.head.appendChild(link); }
      link.href = PLANS ? PLANS[id] : `css/styles/plan-${id}.css`;
    }
    document.documentElement.dataset.style = id;
    for (const b of document.querySelectorAll<HTMLElement>('.style-pick [data-style]')) b.setAttribute('aria-checked', String(b.dataset.style === id));
  }

  /** the picker: a button at the bottom right that opens the list of plans */
  mount() {
    document.documentElement.dataset.style = this.now;
    const menu = (this.menu = h('div', { class: 'sp-menu', role: 'menu', 'aria-label': 'Style', hidden: true },
      STYLES.map(([id, k, name]) => h('button', { role: 'menuitemradio', 'data-style': id, 'aria-checked': String(id === this.now) }, h('b', null, k), name))));
    const btn = (this.btn = h('button', { class: 'sp-btn', 'aria-label': 'Style', 'aria-haspopup': 'menu', 'aria-expanded': 'false' }, icon('palette')));
    const el = (this.el = h('div', { class: 'style-pick' }, menu, btn));
    btn.onclick = () => this.toggle(menu.hidden as boolean);
    on(el, '[data-style]', 'click', (b) => this.set(b.dataset.style!));
    document.addEventListener('pointerdown', (e) => { if (!menu.hidden && !el.contains(e.target as Node)) this.toggle(false); }, true);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !menu.hidden) { e.stopImmediatePropagation(); this.toggle(false); btn.focus(); } }, true);
    document.body.appendChild(el);
  }

  toggle(open: boolean) { this.menu!.hidden = !open; this.btn!.setAttribute('aria-expanded', String(open)); }
}
