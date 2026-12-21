/* Track shake: a copy being held trembles, more as the hold charges. */
(function () {
  'use strict';
  const WG = window.WG;
  const { reduceMotion } = WG.kit;
  WG.game.track('shake', ({ state, map }) => {
    const SH = { id: null, t: 0 };
    const land = (id) => map.nodeEl(id) && map.nodeEl(id).querySelector('.land');
    function still(id) {
      const el = land(id);
      if (el) { el.style.translate = ''; el.style.rotate = ''; }
    }
    return {
      step(dt) {
        const gs = state.input, id = gs && gs.phase === 'hold' && !reduceMotion ? gs.id : null;
        if (SH.id && SH.id !== id) { still(SH.id); SH.id = null; }
        if (!id) return;
        if (SH.id !== id) { SH.id = id; SH.t = 0; }
        SH.t += dt;
        const el = land(id);
        if (!el) return;
        const p = gs.p, a = 0.3 + 1.7 * p * p, r = 3 * p * p, t = SH.t;
        el.style.translate = `${(a * Math.sin(t * 0.16)).toFixed(2)}px ${(0.7 * a * Math.sin(t * 0.21 + 1.3)).toFixed(2)}px`;
        el.style.rotate = `${(r * Math.sin(t * 0.13 + 0.7)).toFixed(2)}deg`;
      },
      mounted() { SH.id = null; },
      dispose() { if (SH.id) still(SH.id); },
    };
  });
})();
