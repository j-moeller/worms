/* Replay: a recorded game (record.js) plays itself. The recorded commands are posted at the ticks they ran at
 * (the clock asks: feed(tick)); while the replay runs, the replay mode keeps the player's input away (only
 * leaving is possible). When the replay has reached the tick it was recorded up to, it compares the engine with
 * the recording (game.digest), says replay:done { match, digest, expected } and leaves the replay mode: from
 * there the player can play on. Without a recording (opts.replay) this part does nothing.
 * A recording made under other rules (the fingerprint differs) still plays, with a warning: in a prototype
 * whose rules change, an old recording is a hint, not a promise. */
(function () {
  'use strict';
  const WG = window.WG, game = WG.game;

  game.define('replay', ['state', 'bus', 'modes', 'opts'], ({ state, bus, modes, opts }) => {
    const rec = opts.replay;
    if (!rec) return { feed() {}, settled() {}, active: false };
    const sim = state.sim, cmds = rec.commands || [], end = rec.end || { tick: Infinity };
    let i = 0, done = false;
    const result = { match: null, digest: null, expected: end.digest || null, rules: rec.rules === game.fingerprint() };
    if (!result.rules) console.warn(`replay: the rules changed since this game was recorded (${rec.rules} → ${game.fingerprint()}); it may play out differently`);
    if (rec.exact === false) console.warn('replay: the recording holds commands that could not be stored; it may play out differently');
    modes.enter('replay');

    // the recorded commands due by this tick
    function feed(tick) {
      while (i < cmds.length && cmds[i][0] <= tick) {
        const [, name, data] = cmds[i++];
        bus.post(name, data === null ? undefined : data);
      }
    }
    // the commands of this tick have run: at the end of the recording, compare
    function settled(tick) {
      if (done || i < cmds.length || (tick < end.tick && !sim.outcome)) return;
      finish();
    }
    function finish() {
      done = true;
      result.digest = game.digest(sim);
      result.match = result.expected ? result.digest === result.expected : null;
      result.tick = sim.tick;
      if (result.match === false) console.warn(`replay: the game played out differently (tick ${sim.tick}: ${result.digest}, recorded ${result.expected})`);
      modes.leave('replay');
      bus.emit('replay:done', result);
    }
    bus.on('level:over', () => { if (!done) finish(); });
    return { feed, settled, active: true, result };
  });
})();

/* A recording checked without the screen: the game's rules alone (no drawing, no input), tick after tick as
 * fast as they go. Says whether it ends where the recording did, and whether the same commands ran at the same
 * ticks. For tests, and to tell a bug in the rules from one in the screen. */
(function () {
  'use strict';
  const WG = window.WG, game = WG.game;
  game.verify = (rec, { maxTicks = 24 * 1000 } = {}) => {
    const level = WG.LEVELS.find((l) => l.id === rec.level);
    if (!level) throw new Error(`no level ${rec.level}`);
    const t0 = performance.now();
    const parts = game.compose({ level, opts: Object.assign({}, rec.opts, { seed: rec.seed, replay: rec }), bus: game.createBus() },
      { only: ['actions', 'orders', 'clock', 'record', 'replay'] });
    try {
      const { state, clock, replay, record } = parts, sim = state.sim;
      for (let n = 0; replay.result.digest === null && n < maxTicks; n++) {
        clock.tick();
        if (sim.outcome) clock.settle(); // the game ended in this tick: compare
      }
      const again = record.log();
      return Object.assign({}, replay.result, {
        outcome: sim.outcome || null, built: Object.keys(parts.parts),
        sameCommands: JSON.stringify(again.commands) === JSON.stringify(rec.commands),
        ms: Math.round(performance.now() - t0),
      });
    } finally { parts.dispose(); }
  };
})();
