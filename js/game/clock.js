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
    // An error inside a step leaves the engine half-stepped: the clock stops for good (reported once) rather
    // than go on from a state the rules never made. The frame still draws, and the player can still leave.
    let broken = null;
    // one tick; false when it could not step: the game is over, a command just stopped the clock (a menu), or
    // the clock is broken
    function tick() {
      settle();
      if (broken || sim.outcome || !state.allows('clock')) return false;
      try {
        sim.step();
        if (!sim.outcome) orders.tick();
      } catch (e) {
        broken = e;
        WG.game.report(e, 'clock');
        bus.emit('clock:broken', { tick: sim.tick, message: String(e && e.message) });
        return false;
      }
      return true;
    }
    return { tick, settle, get broken() { return broken; } };
  });
})();
