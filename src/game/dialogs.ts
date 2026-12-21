/* Dialogs over the game: teaching cards (modal; each shows once ever) and the leave dialog.
 * A teaching card shows when the engine has one and the modes allow cards (only while playing); it is the teach
 * mode while it is open (the game waits). The leave dialog opens when leaving is asked (leave:asked) and posts
 * 'leave' or 'closeMenu'. */
import { $, esc } from '../kit.ts';
import type { Card } from '../sim.js'; // a teaching card, as the engine has it (sim.cards)
import type { Bus } from './core/bus.ts';
import type { GameState } from './state.ts';
import type { Modes } from './modes.ts';
import type { Ui } from '../ui/ui.ts';
import type { Parts } from '../types.ts';

export class Dialogs {
  static readonly key = 'dialogs';
  static readonly needs = ['state', 'bus', 'ui', 'modes'] as const;

  readonly state: GameState;
  readonly bus: Bus;
  readonly ui: Ui;
  readonly modes: Modes;
  /** the teaching card open */
  card: HTMLElement | null;

  constructor({ state, bus, ui, modes }: Pick<Parts, 'state' | 'bus' | 'ui' | 'modes'>) {
    this.state = state;
    this.bus = bus;
    this.ui = ui;
    this.modes = modes;
    this.card = null;
    bus.on('leave:asked', () => this.askLeave());
    bus.on('menu:closed', () => { if (ui.drawerOpen && !state.view.menu) ui.closeDrawer(true); });
    // the cards a replay held back were the recorded game's: they do not all come at once when the player takes over
    bus.on('replay:done', () => { state.sim.cards.length = 0; });
  }

  step(): void {
    const sim = this.state.sim;
    if (!this.state.allows('cards') || !sim.cards.length) return;
    this.teach(sim.cards.shift()!);
  }

  teach(cd: Card): void {
    this.modes.enter('teach', { card: cd.id });
    const seen = this.ui.progress.cards;
    if (!seen.includes(cd.id)) seen.push(cd.id);
    const el = document.createElement('div');
    this.card = el;
    el.className = 'teach';
    el.innerHTML = `<div class="inner" role="dialog" aria-modal="true"><div class="k">LEARN</div><h3>${esc(cd.title)}</h3><p>${esc(cd.body)}</p><button class="btn primary">Got it</button></div>`;
    document.body.appendChild(el);
    const btn = $('button', el);
    btn.focus();
    const close = () => { el.remove(); if (this.card === el) this.card = null; this.modes.leave('teach'); };
    btn.onclick = close;
    el.addEventListener('click', (e) => { if (e.target === el) close(); });
  }

  /* the leave dialog */
  askLeave(): void {
    const ui = this.ui, bus = this.bus;
    const el = ui.openDrawer(ui.drawerHead('Leave this level?') + `<div class="dbody"><p class="muted">The round ends now. Compute you earned so far still counts.</p>
        <div class="row"><button class="btn" data-close>Keep playing</button><button class="btn primary" id="really">Leave</button></div></div>`, null, () => bus.post('closeMenu'));
    $('#really', el).onclick = () => { ui.closeDrawer(true); bus.post('leave'); };
  }

  dispose(): void { if (this.card) { this.card.remove(); this.card = null; } }
}
