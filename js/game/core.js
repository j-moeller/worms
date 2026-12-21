/* The game screen's plumbing: how its parts are put together and how they talk.
 *
 * Parts (dependency injection). Every part of the game screen is a factory declared with the parts it needs:
 *   game.define('fx', ['state', 'bus', 'map'], ({ state, bus, map }) => { ...; return api; })
 * game.compose(provided) builds every declared part once per level, each from the parts it named and nothing
 * else (no part reaches for another through a global). Needs must form a tree: a cycle is refused. A part may
 * return dispose() in its api; compose's dispose() calls them all when the level ends.
 *
 * Talking (the bus). Parts that do not need each other's answers talk through the bus, in two ways:
 *   commands   a request to change the state: post(name, data) queues it; at the next flush() its one
 *              handler (handle(name, fn)) runs. Commands posted while flushing run in the same flush, in order.
 *   events     something happened: emit(name, data) calls every listener (on(name, fn)) at once. Events say
 *              what happened, never what to do about it; whoever cares listens.
 * The commands and events in use are listed in README.md (Game screen). */
(function () {
  'use strict';
  const WG = window.WG;
  const game = (WG.game = {});

  /* ---------- parts ---------- */
  const defs = {};
  game.define = (name, needs, factory) => {
    if (defs[name]) throw new Error(`part ${name} is declared twice`);
    defs[name] = { needs, factory };
  };
  // every declared part, built from the provided values and from each other; only: just these parts (and what
  // they need), e.g. the game's rules without anything that draws
  game.compose = (provided, { only } = {}) => {
    const made = Object.assign({}, provided), building = [], order = [];
    function make(name) {
      if (name in made) return made[name];
      const d = defs[name];
      if (!d) throw new Error(`no part named ${name}` + (building.length ? ` (needed by ${building[building.length - 1]})` : ''));
      if (building.includes(name)) throw new Error(`parts need each other: ${[...building, name].join(' → ')}`);
      building.push(name);
      const deps = {};
      for (const n of d.needs) deps[n] = make(n);
      building.pop();
      made[name] = d.factory(deps) || {};
      order.push(name);
      return made[name];
    }
    for (const name of only || Object.keys(defs)) make(name);
    let gone = false;
    made.dispose = () => {
      if (gone) return;
      gone = true;
      for (const name of order.slice().reverse()) if (typeof made[name].dispose === 'function') game.guard('dispose ' + name, made[name].dispose)();
      if (made.bus && made.bus.clear) made.bus.clear();
    };
    made.parts = Object.fromEntries(order.map((n) => [n, defs[n].needs.slice()])); // for a look at the wiring
    return made;
  };

  /* ---------- the bus ---------- */
  // quiet: events too frequent to keep in the trace (one every frame)
  // A listener or a handler that throws is reported (game.report) and the rest go on: one broken effect must
  // not stop the game. tap(fn) sees every command as it runs, fn(name, data), before its handler (a recorder).
  const FLUSH_CAP = 5000;
  game.createBus = ({ quiet = [] } = {}) => {
    const listeners = {}, handlers = {}, queue = [], taps = [], hush = new Set(quiet);
    const trace = []; // the last commands and events, for a look in the console
    const note = (kind, name, data) => { if (hush.has(name)) return; trace.push({ kind, name, data }); if (trace.length > 60) trace.shift(); };
    let dead = false;
    function on(name, fn) {
      (listeners[name] = listeners[name] || []).push(fn);
      return () => { const l = listeners[name], i = l ? l.indexOf(fn) : -1; if (i >= 0) l.splice(i, 1); };
    }
    function emit(name, data) {
      if (dead) return;
      note('event', name, data);
      const l = listeners[name];
      if (l) for (const fn of l.slice()) { try { fn(data); } catch (e) { game.report(e, 'on ' + name); } }
    }
    function handle(name, fn) {
      if (handlers[name]) throw new Error(`command ${name} has a handler already`);
      handlers[name] = fn;
    }
    function post(name, data) { if (!dead) queue.push([name, data]); }
    // Commands a handler posts run in the same flush. A flush stops after FLUSH_CAP of them (handlers posting
    // each other for ever); the rest wait for the next flush, and the loop is reported.
    function flush() {
      for (let n = 0; queue.length; n++) {
        if (n >= FLUSH_CAP) { game.report(new Error(`more than ${FLUSH_CAP} commands in one flush (${queue[0][0]} next)`), 'bus'); return; }
        const [name, data] = queue.shift();
        if (dead) return;
        note('command', name, data);
        for (const fn of taps) { try { fn(name, data); } catch (e) { game.report(e, 'tap'); } }
        if (!handlers[name]) { console.warn(`command ${name} has no handler`); continue; }
        try { handlers[name](data || {}); } catch (e) { game.report(e, 'command ' + name); }
      }
    }
    function clear() { dead = true; queue.length = 0; taps.length = 0; for (const k of Object.keys(listeners)) delete listeners[k]; }
    const tap = (fn) => { taps.push(fn); };
    return { on, emit, handle, post, flush, clear, tap, trace };
  };

  /* ---------- errors ----------
   * An error in one part is thrown again on its own (so the console and the tests see it), once per place and
   * message, while the frame and the other parts go on. */
  const reported = new Set();
  const CAP = 200; // different errors reported per level; past that, the console has enough
  game.report = (e, where) => {
    const key = where + ':' + (e && e.message);
    if (reported.has(key)) return;
    if (reported.size >= CAP) {
      if (reported.size === CAP) { reported.add('(cap)'); console.warn(`more than ${CAP} different errors: no more are reported this level`); }
      return;
    }
    reported.add(key);
    setTimeout(() => { const err = e instanceof Error ? e : new Error(String(e)); err.message = `[${where}] ${err.message}`; throw err; });
  };
  game.report.reset = () => reported.clear(); // a new level reports its errors afresh (screen.js)
  // fn, run so that an error is reported instead of thrown
  game.guard = (where, fn) => (...args) => { try { return fn(...args); } catch (e) { game.report(e, where); return undefined; } };

  /* ---------- a fingerprint of the rules ----------
   * A short hash of what decides how a level plays: the data tables, the engine and the parts that change the
   * game. A recorded game is replayed exactly only under the same fingerprint. */
  // Comments and blank space are left out, so that a reworded comment keeps old recordings exact. Not covered:
  // helpers outside the Sim class in sim.js (an old recording may then replay differently; the digest says so).
  game.RULE_PARTS = ['state', 'modes', 'skills', 'actions', 'orders', 'clock'];
  const bare = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1').replace(/\s+/g, ' ');
  game.fingerprint = () => {
    const D = ['SOFTWARE', 'KINDS', 'NODE_TYPES', 'VULNS', 'SKILLS', 'SKILL_PARENT', 'START_SKILLS', 'TUN', 'SCENARIOS', 'LEVELS'].map((k) => JSON.stringify(WG[k]));
    const code = [bare(WG.Sim.toString()), JSON.stringify(game.MODES || {}), ...game.RULE_PARTS.map((n) => (defs[n] ? bare(defs[n].factory.toString()) : ''))];
    let h = 0x811c9dc5; // FNV-1a
    for (const str of D.concat(code)) for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return (h >>> 0).toString(16).padStart(8, '0');
  };

  /* ---------- settings and the running level ---------- */
  // what a hold on a copy does: 'zoom' (into the machine) or 'fan' (the skill fan); read when a hold happens
  game.config = { hold: 'zoom' };
  game.current = null; // the parts of the running level
  Object.defineProperty(game, 'session', { get: () => (game.current ? game.current.state : null) });
  game.post = (name, data) => { if (game.current) game.current.bus.post(name, data); }; // from the console or a test
})();
