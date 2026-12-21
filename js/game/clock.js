/* The engine's clock: one tick of game time, always in the same order, live or replayed:
 *   1. the commands due now (a replay posts the recorded ones), carried out
 *   2. the engine steps (sim.step)
 *   3. the attack orders take their step (orders.js)
 * Commands the player gives between ticks run at the start of the next tick or frame, so every command runs
 * between two engine steps and is recorded with the tick it ran at (record.js). The frame (loop.js) decides how
 * many ticks a frame takes; a headless check (WG.game.verify) takes them all at once. */
(function () {
  'use strict';
  const WG = window.WG;

  WG.game.define('clock', ['state', 'bus', 'orders', 'replay'], ({ state, bus, orders, replay }) => {
    const sim = state.sim;
    // the commands due at this tick (from a replay), and every command queued so far
    function settle() {
      replay.feed(sim.tick);
      bus.flush();
      replay.settled(sim.tick);
    }
    // one tick; false when it could not step: the game is over, or a command just stopped the clock (a menu)
    function tick() {
      settle();
      if (sim.outcome || !state.allows('clock')) return false;
      sim.step();
      if (!sim.outcome) orders.tick();
      return true;
    }
    return { tick, settle };
  });
})();
