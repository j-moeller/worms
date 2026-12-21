/* Dialogs over the game: teaching cards (modal; each shows once ever) and the leave dialog.
 * A teaching card shows when the engine has one and the modes allow cards (only while playing); it is the teach
 * mode while it is open (the game waits). The leave dialog opens when leaving is asked (leave:asked) and posts
 * 'leave' or 'closeMenu'. */
(function () {
  'use strict';
  const WG = window.WG;
  const { $, esc } = WG.kit;

  WG.game.define('dialogs', ['state', 'bus', 'ui', 'modes'], ({ state, bus, ui, modes }) => {
    let card = null;

    function step() {
      const sim = state.sim;
      if (!state.allows('cards') || !sim.cards.length) return;
      teach(sim.cards.shift());
    }
    function teach(cd) {
      modes.enter('teach', { card: cd.id });
      const seen = ui.progress.cards;
      if (!seen.includes(cd.id)) seen.push(cd.id);
      card = document.createElement('div');
      card.className = 'teach';
      card.innerHTML = `<div class="inner" role="dialog" aria-modal="true"><div class="k">LEARN</div><h3>${esc(cd.title)}</h3><p>${esc(cd.body)}</p><button class="btn primary">Got it</button></div>`;
      document.body.appendChild(card);
      const btn = $('button', card), el = card;
      btn.focus();
      btn.onclick = () => { el.remove(); if (card === el) card = null; modes.leave('teach'); };
      el.addEventListener('click', (e) => { if (e.target === el) btn.onclick(); });
    }

    bus.on('leave:asked', () => {
      const el = ui.openDrawer(ui.drawerHead('Leave this level?') + `<div class="dbody"><p class="muted">The round ends now. Compute you earned so far still counts.</p>
        <div class="row"><button class="btn" data-close>Keep playing</button><button class="btn primary" id="really">Leave</button></div></div>`, null, () => bus.post('closeMenu'));
      $('#really', el).onclick = () => { ui.closeDrawer(true); bus.post('leave'); };
    });
    bus.on('menu:closed', () => { if (ui.drawerOpen && !state.view.menu) ui.closeDrawer(true); });
    // the cards a replay held back were the recorded game's: they do not all come at once when the player takes over
    bus.on('replay:done', () => { state.sim.cards.length = 0; });

    return { step, dispose() { if (card) { card.remove(); card = null; } } };
  });
})();
