/* Drawers slide in from the right (menus, confirmations). One at a time: opening one closes the last. A tap on
 * the scrim around it, or on anything marked data-close in it, closes it. */
import { on } from '../kit.ts';
import { h } from '../dom.ts';
import type { Kid } from '../dom.ts';
import { icon } from '../icons.ts';

/** a drawer's header: its title, anything extra, and the close button */
export const drawerHead = (title: string, extra?: Kid): HTMLDivElement =>
  h('div', { class: 'dhead' }, h('h2', null, title), extra, h('button', { class: 'icon-btn', 'data-close': true, 'aria-label': 'Close' }, icon('close')));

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

  /** Opens a drawer with content in it; bind(el) wires it. onClose: called when it closes (not when silently). */
  open(content: Kid, bind?: ((el: HTMLElement) => void) | null, onClose?: () => void): HTMLElement {
    this.close(true);
    this.onClose = onClose || null;
    const drawer = (this.el = h('div', { class: 'scrim' }, h('aside', { class: 'drawer', role: 'dialog', 'aria-modal': 'true' }, content)));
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
