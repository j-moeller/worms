/* Drawers slide in from the right (menus, confirmations). One at a time: opening one closes the last. A tap on
 * the scrim around it, or on anything marked data-close in it, closes it. */
import { on, I } from '../kit.js';

/** a drawer's header: its title, extra markup, and the close button @param {string} title @param {string} [extra] */
export const drawerHead = (title, extra = '') => `<div class="dhead"><h2>${title}</h2>${extra}<button class="icon-btn" data-close aria-label="Close">${I.close}</button></div>`;

export class Drawer {
  /** No drawer open yet. */
  constructor() {
    /** @type {HTMLElement | null} the open drawer (its scrim) */
    this.el = null;
    /** @type {(() => void) | null} called when the open drawer closes, unless silently */
    this.onClose = null;
  }

  /** a drawer is open */
  get isOpen() { return !!this.el; }

  /**
   * Opens a drawer with html in it; bind(el) wires it. onClose: called when it closes (not when silently).
   * @param {string} html @param {(el: HTMLElement) => void} [bind] @param {() => void} [onClose] @returns {HTMLElement}
   */
  open(html, bind, onClose) {
    this.close(true);
    this.onClose = onClose || null;
    const drawer = (this.el = document.createElement('div'));
    drawer.className = 'scrim';
    drawer.innerHTML = `<aside class="drawer" role="dialog" aria-modal="true">${html}</aside>`;
    drawer.addEventListener('click', (e) => { if (e.target === this.el) this.close(); });
    document.body.appendChild(drawer);
    on(drawer, '[data-close]', 'click', () => this.close());
    if (bind) bind(drawer);
    return drawer;
  }

  /** closes the open drawer; silent: without calling its onClose @param {boolean} [silent] */
  close(silent) {
    if (!this.el) return;
    this.el.remove(); this.el = null;
    const f = this.onClose; this.onClose = null;
    if (f && !silent) f();
  }
}
