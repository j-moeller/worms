/* The engine, watched: every frame it compares the engine with the frame before and says what changed, as one
 * event, engine:changed:
 *   captured     [{ id, parent }]   machines the worm took (parent: where it came from)
 *   discovered   [id]               machines an AI-worm learned of
 *   marks        [{ id, kind }]     isolate · clean · patch · board · mutate · learn · hush
 * It fires every frame, changed or not, so that listeners can keep time with the engine (compute earned). */
(function () {
  'use strict';
  const WG = window.WG;

  WG.game.define('watch', ['state', 'bus'], ({ state, bus }) => {
    const sim = state.sim;
    const snap = (n) => ({ inf: n.infection, active: sim.active(n), patched: n.patched.size, board: !!n.board, strand: n.strand, knows: n.knows ? n.knows.size : 0, heat: n.heat, known: sim.isKnown(n) });
    const prev = {};
    for (const n of Object.values(sim.nodes)) prev[n.id] = snap(n);
    const known = sim.ai ? new Set(sim.ai.known) : null;

    function step() {
      const captured = [], discovered = [], marks = [];
      for (const n of Object.values(sim.nodes)) {
        const p = prev[n.id], c = snap(n);
        if (c.active && !p.active) captured.push({ id: n.id, parent: n.parent });
        if (c.known) {
          const mark = (kind) => marks.push({ id: n.id, kind });
          if (p.inf !== 'isolated' && c.inf === 'isolated') mark('isolate');
          if (p.inf !== 'clean' && c.inf === 'clean') mark('clean');
          if (c.patched > p.patched && p.known) mark('patch');
          if (!p.board && c.board && c.active) mark('board');
          if (c.active && p.active && p.strand && c.strand !== p.strand) mark('mutate');
          if (c.active && p.active && c.knows > p.knows) mark('learn');
          if (c.active && p.heat - c.heat >= 20) mark('hush');
        }
        prev[n.id] = c;
      }
      if (known) for (const id of sim.ai.known) if (!known.has(id)) { known.add(id); discovered.push(id); }
      bus.emit('engine:changed', { captured, discovered, marks });
    }
    return { step };
  });
})();
