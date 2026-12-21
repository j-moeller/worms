/* Drawers slide in from the right (menus, confirmations). One at a time: opening one closes the last. A tap on
 * the scrim around it, or on anything marked data-close in it, closes it. */
import { on, I } from '../kit.ts';

/** a drawer's header: its title, extra markup, and the close button */
export const drawerHead = (title: string, extra = ''): string => `<div class="dhead"><h2>${title}</h2>${extra}<button class="icon-btn" data-close aria-label="Close">${I.close}</button></div>`;

export class Drawer {
  /** the open drawer (its scrim) */
  el: HTMLElement | null;
  /** called when the open drawer closes, unless silently */
  onClose: (() => void) | null;

  /** No drawer open yet. */
  constructor() {
    this.el = null;
    this.onClose = null;
  }

  /** a drawer is open */
  get isOpen() { return !!this.el; }

  /** Opens a drawer with html in it; bind(el) wires it. onClose: called when it closes (not when silently). */
  open(html: string, bind?: ((el: HTMLElement) => void) | null, onClose?: () => void): HTMLElement {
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

  /** closes the open drawer; silent: without calling its onClose */
  close(silent?: boolean) {
    if (!this.el) return;
    this.el.remove(); this.el = null;
    const f = this.onClose; this.onClose = null;
    if (f && !silent) f();
  }
}
