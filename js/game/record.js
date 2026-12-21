/* The recorder: every command as it runs (bus.tap), with the engine tick it ran at, and what the game started
 * from: the level, the engine's seed, the options that shape the engine (build, skills) and a fingerprint of
 * the rules (core.js). With those the game replays exactly (replay.js, WG.game.replay / WG.game.verify):
 * the engine is deterministic for a seed, and every change to the game goes through a command or through
 * the clock. log() gives the record as plain JSON, with where the game stood when it was taken (end). */
(function () {
  'use strict';
  const WG = window.WG, game = WG.game;
  const SHAPES = ['build', 'skills']; // the options that shape the engine; the rest (speed, cards seen …) do not

  // what the engine stands at, as a short hash: two runs that agree here have played the same game
  game.digest = (sim) => {
    const nodes = Object.values(sim.nodes).map((n) => [n.id, n.infection, n.online, n.heat, n.strand, !!n.board, n.patched.size, n.knows ? n.knows.size : -1, n.setting || '', n.lowUntil]);
    const ai = sim.ai ? [sim.ai.known.size, sim.ai.scanned.size, Object.values(sim.ai.clusters).map((c) => [c.id, c.members.length, c.setting, c.cool]), [...sim.skills]] : null;
    const str = JSON.stringify([sim.tick, sim.outcome || null, sim.compute.earned, sim.def.alert, sim.def.stage, Object.keys(sim.def.analyses), nodes, ai]);
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return (h >>> 0).toString(16).padStart(8, '0');
  };

  game.define('record', ['state', 'bus', 'level', 'opts'], ({ state, bus, level, opts }) => {
    const sim = state.sim, commands = [];
    const shape = {};
    for (const k of SHAPES) if (opts[k] !== undefined) shape[k] = JSON.parse(JSON.stringify(opts[k]));
    const head = { v: 1, level: level.id, seed: state.seed, opts: shape, rules: game.fingerprint() };
    let exact = true;
    // plain data only: what JSON would change (Infinity, NaN, functions …) makes the recording inexact
    const plain = (k, v) => {
      if ((typeof v === 'number' && !Number.isFinite(v)) || typeof v === 'function' || typeof v === 'symbol' || typeof v === 'bigint') exact = false;
      return v;
    };
    bus.tap((name, data) => {
      let d = null;
      try { d = data === undefined ? null : JSON.parse(JSON.stringify(data, plain)); } catch (e) { exact = false; } // a cycle, a DOM node …
      commands.push([sim.tick, name, d]);
    });
    const log = () => Object.assign({}, head, { exact, commands: commands.slice(), end: { tick: sim.tick, outcome: sim.outcome || null, digest: game.digest(sim) } });
    return { log };
  });
})();
