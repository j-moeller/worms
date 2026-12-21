/* State: the running level, as the game screen knows it. Nothing here draws, listens or animates.
 *   sim       the engine (sim.js): which machines run the worm, clusters and boards, what a cluster is doing
 *   view      what the player chose: the selected copy, the defenders' panel, a strand's copies shown, the
 *             machine the player is inside, the opening (INFECT), the open menu ('mutate' or 'leave'), a
 *             teaching card
 *   orders    standing attack orders: copy → the machine its cluster works on
 *   pending   what the map still holds back while an effect is on its way (a worm flying to a machine, a radar
 *             wave, a probe): the engine has decided, the map catches up when the effect lands
 *   input     the gesture in progress, and what it means so far (input.intent)
 * Every field has one writer:
 *   view: actions.js (view.teach: dialogs.js) · orders: orders.js · pending: fx.js · input: gesture.js
 *   (input.intent: controls.js) · sim: the engine, through commands.
 * The queries (q) are how every part asks about machines. */
(function () {
  'use strict';
  const WG = window.WG;
  const { now } = WG.kit;
  const AIMED = new Set(['exploit', 'prompt']); // attacks that need a target: they are swiped, not picked

  WG.game.define('state', ['level', 'opts'], ({ level, opts }) => {
    const sim = new WG.Sim(level, opts), entry = level.entry[0], isAI = level.mode === 'aiWorm';
    sim.seenCards = new Set(opts.seenCards || []); // each teaching card shows once ever
    const S = {
      level, sim, isAI, AIMED, speed: isAI ? 1 : 2,
      view: { selected: null, defense: false, strand: null, inside: null, opening: { id: entry }, teach: false, menu: false },
      orders: {},
      // until the first infection the map shows patient zero clean (and, for an AI-worm, nothing it would see)
      pending: { cap: { [entry]: Infinity }, known: {}, scan: {} },
      input: null,
    };
    if (sim.ai) for (const id of sim.ai.known) if (id !== entry) S.pending.known[id] = Infinity;

    // the game waits for the opening, dialogs and the inside of a machine
    S.waits = () => !!S.view.opening || S.view.teach || !!S.view.menu || !!S.view.inside;

    const Q = (S.q = {
      // what the map shows: the engine's state, minus what is still on its way
      active: (n) => sim.active(n) && !(S.pending.cap[n.id] > now()),
      known: (n) => sim.isKnown(n) && !(S.pending.known[n.id] > now()),
      scanned: (n) => sim.isScanned(n) && !(S.pending.scan[n.id] > now()),
      // unknown, captured (a copy runs there), isolated (offline) or clean
      state(n) {
        if (!Q.known(n)) return 'unknown';
        if (Q.active(n)) return 'captured';
        if (sim.active(n)) return 'clean'; // the worm is still on its way
        if (n.infection === 'isolated' || !n.online) return 'isolated'; // taken offline for inspection, or shut down
        return 'clean';
      },
      isCopy: (id) => !!id && !!sim.nodes[id] && Q.active(sim.nodes[id]),
      cluster: (id) => (isAI && sim.nodes[id] ? sim.clusterFor(sim.nodes[id]) : null),
      inCluster: (id) => { const c = Q.cluster(id); return !!c && sim.clusterNodes(c).length > 1; },
      // what a copy's cluster is busy with: 'recharging' after a skill, 'lying low', or null when it is free
      doing(id) {
        const c = Q.cluster(id);
        if (!c) return null;
        return c.cool ? 'recharging' : sim.awake(c).length ? null : 'lying low';
      },
      // a clean machine the copy's cluster could work on: it reaches it, or has an attack aimed at it
      attackable(a, t) {
        const c = sim.clusterFor(a);
        if (!c || !t || t === a || !Q.known(t) || sim.active(t) || t.infection !== 'clean' || !t.online) return false;
        if (sim.clusterNodes(c).some((m) => sim.revealable(m.segs, true).includes(t))) return true;
        return sim.options(c).some((o) => AIMED.has(o.skill) && o.target === t.id);
      },
      // another copy the copy can link to its board
      joinable: (a, n) => !sim.canLink(a) && sim.linkable(a, n),
    });
    return S;
  });
})();
