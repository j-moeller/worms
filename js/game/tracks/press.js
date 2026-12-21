/* Track press: the machine under a still finger sinks (CSS, [data-pressed]). */
(function () {
  'use strict';
  const WG = window.WG;
  WG.game.track('press', ({ state, map }) => {
    let pressed = null;
    return {
      step() {
        const gs = state.input, id = gs && (gs.phase === 'press' || gs.phase === 'hold') ? gs.id : null;
        const el = id && map.nodeEl(id);
        if (id === pressed && (!el || el.hasAttribute('data-pressed'))) return;
        for (const g of document.querySelectorAll('#graph [data-pressed]')) g.removeAttribute('data-pressed');
        pressed = id;
        if (el) el.setAttribute('data-pressed', '');
      },
      mounted() { pressed = null; },
    };
  });
})();
