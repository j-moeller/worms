/* A level's current state, as the screen sees it. Nothing here draws or listens.
 *   engine   sim.js decides what is true: which machines run the worm, clusters and boards, what a cluster
 *            is doing (recharging after a skill, lying low).
 *   view     what the player chose: the selected copy, the defenders' panel, a strand's copies shown, the
 *            machine the player is inside, the opening (INFECT) and open dialogs.
 *   orders   standing attack orders: copy → the machine its cluster works on.
 *   pending  what the map still holds back while an effect is on its way (a worm flying to a machine, a
 *            radar wave, a probe): the engine has decided, the map catches up when the effect lands.
 *   input    the gesture in progress (gesture.js), so that drawing can follow it.
 * The other systems keep their own bookkeeping on the session too (fx, traffic, draw); each sets it up when
 * a level begins. The queries at the bottom are how everything asks about machines. */
(function () {
  'use strict';
  const WG = window.WG;
  const { now } = WG.kit;
  const game = (WG.game = {});

  /* ---------- the running level ---------- */
  let G = null;
  const subs = [];
  // every system keeps the session in its own G: it hears when a level begins and ends
  game.onSession = (fn) => { subs.push(fn); };
  game.begin = (s) => { G = s; for (const f of subs) f(s); };
  game.end = () => { if (!G) return; G = null; for (const f of subs) f(null); };
  Object.defineProperty(game, 'session', { get: () => G });

  game.newSession = (level, opts) => {
    const sim = new WG.Sim(level, opts), entry = level.entry[0], isAI = level.mode === 'aiWorm';
    const s = {
      level, sim, isAI, speed: isAI ? 1 : 2, graph: null, aspect: 0,
      view: { selected: null, defense: false, strand: null, inside: null, opening: { id: entry }, teach: false, menu: false },
      orders: {},
      // until the first infection the map shows patient zero clean (and, for an AI-worm, nothing it would see)
      pending: { cap: { [entry]: Infinity }, known: {}, scan: {} },
      input: null,
    };
    if (sim.ai) for (const id of sim.ai.known) if (id !== entry) s.pending.known[id] = Infinity;
    return s;
  };

  // the view follows the engine: a selected copy that is gone, or a strand whose analysis is over, lets go
  game.tidy = () => {
    const v = G.view;
    if (v.selected && !Q.isCopy(v.selected)) v.selected = null;
    if (v.strand && !G.sim.def.analyses[v.strand]) v.strand = null;
  };
  // the clock stops for the opening, dialogs, the inside of a machine and a hidden tab
  game.stopped = () => !G || !!G.view.opening || G.view.teach || G.view.menu || !!G.view.inside || document.hidden;

  /* ---------- queries ---------- */
  game.AIMED = new Set(['exploit', 'prompt']); // attacks that need a target: they are swiped, not picked
  const Q = (game.q = {
    // what the map shows: the engine's state, minus what is still on its way
    active: (n) => G.sim.active(n) && !(G.pending.cap[n.id] > now()),
    known: (n) => G.sim.isKnown(n) && !(G.pending.known[n.id] > now()),
    scanned: (n) => G.sim.isScanned(n) && !(G.pending.scan[n.id] > now()),
    // unknown, captured (a copy runs there), isolated (offline) or clean
    state(n) {
      if (!Q.known(n)) return 'unknown';
      if (Q.active(n)) return 'captured';
      if (G.sim.active(n)) return 'clean'; // the worm is still on its way
      if (n.infection === 'isolated' || !n.online) return 'isolated'; // taken offline for inspection, or shut down
      return 'clean';
    },
    isCopy: (id) => !!id && !!G.sim.nodes[id] && Q.active(G.sim.nodes[id]),
    cluster: (id) => (G.isAI && G.sim.nodes[id] ? G.sim.clusterFor(G.sim.nodes[id]) : null),
    inCluster: (id) => { const c = Q.cluster(id); return !!c && G.sim.clusterNodes(c).length > 1; },
    // what a copy's cluster is busy with: 'recharging' after a skill, 'lying low', or null when it is free
    doing(id) {
      const c = Q.cluster(id);
      if (!c) return null;
      return c.cool ? 'recharging' : G.sim.awake(c).length ? null : 'lying low';
    },
    // a clean machine the copy's cluster could work on: it reaches it, or has an attack aimed at it
    attackable(a, t) {
      const sim = G.sim, c = sim.clusterFor(a);
      if (!c || !t || t === a || !Q.known(t) || sim.active(t) || t.infection !== 'clean' || !t.online) return false;
      if (sim.clusterNodes(c).some((m) => sim.revealable(m.segs, true).includes(t))) return true;
      return sim.options(c).some((o) => game.AIMED.has(o.skill) && o.target === t.id);
    },
    // another copy the copy can link to its board
    joinable: (a, n) => !G.sim.canLink(a) && G.sim.linkable(a, n),
  });
})();
