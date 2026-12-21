/* ---------- styles: the colour plans (css/styles/), picked at the bottom right ---------- */
import { $, esc, on, I } from '../kit.js';

/** The plans' stylesheets: files beside the page, or, in the single-file build (scripts/build.js), data: URLs the
 * build puts in through the constant WORMLAB_PLANS. @type {Record<string, string> | null} */
const PLANS = typeof WORMLAB_PLANS === 'undefined' ? null : WORMLAB_PLANS;

/** id, key, name */
const STYLES = [['now', '–', 'Original'], ['a', 'A', 'One colour, one meaning'], ['b', 'B', 'Quiet map, loud signals'], ['c', 'C', 'Two sides']];

export class StylePicker {
  /** The picker, not on the page yet (mount). */
  constructor() {
    this.now = 'b'; // Plan B is the default; index.html loads it with the page
    /** @type {HTMLElement | null} the picker (mount) */
    this.el = null;
    /** @type {HTMLElement | null} its menu */
    this.menu = null;
    /** @type {HTMLElement | null} its button */
    this.btn = null;
  }

  /** puts the colour plan id on the page (now: the original, no plan) @param {string} id */
  set(id) {
    this.now = id;
    let link = /** @type {HTMLLinkElement | null} */ (document.getElementById('style-plan'));
    if (id === 'now') { if (link) link.remove(); }
    else {
      if (!link) { link = document.createElement('link'); link.id = 'style-plan'; link.rel = 'stylesheet'; document.head.appendChild(link); }
      link.href = PLANS ? PLANS[id] : `css/styles/plan-${id}.css`;
    }
    document.documentElement.dataset.style = id;
    for (const b of /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('.style-pick [data-style]'))) b.setAttribute('aria-checked', String(b.dataset.style === id));
  }

  /** the picker: a button at the bottom right that opens the list of plans */
  mount() {
    document.documentElement.dataset.style = this.now;
    const el = (this.el = document.createElement('div'));
    el.className = 'style-pick';
    el.innerHTML = `<div class="sp-menu" role="menu" aria-label="Style" hidden>${STYLES.map(([id, k, name]) => `<button role="menuitemradio" data-style="${id}" aria-checked="${id === this.now}"><b>${k}</b>${esc(name)}</button>`).join('')}</div>
      <button class="sp-btn" aria-label="Style" aria-haspopup="menu" aria-expanded="false">${I.palette}</button>`;
    const menu = (this.menu = $('.sp-menu', el)), btn = (this.btn = $('.sp-btn', el));
    btn.onclick = () => this.toggle(/** @type {boolean} */ (menu.hidden));
    on(el, '[data-style]', 'click', (b) => this.set(b.dataset.style));
    document.addEventListener('pointerdown', (e) => { if (!menu.hidden && !el.contains(/** @type {Node} */ (e.target))) this.toggle(false); }, true);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !menu.hidden) { e.stopImmediatePropagation(); this.toggle(false); btn.focus(); } }, true);
    document.body.appendChild(el);
  }

  /** @param {boolean} open */
  toggle(open) { this.menu.hidden = !open; this.btn.setAttribute('aria-expanded', String(open)); }
}
