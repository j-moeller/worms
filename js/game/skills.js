/* Skills, as a service: what a copy can run right now (by class, with why not), and running one. Running a
 * skill tells the bus what came of it ('skill:ran'); effects and feedback listen there. Used by the actions,
 * the orders, the controls and the fan. */
(function () {
  'use strict';
  const WG = window.WG;

  WG.game.define('skills', ['state', 'bus'], ({ state, bus }) => {
    const CLASSES = ['attack', 'stealth', 'recon']; // the fan's classes; coordination is a swipe

    // what a copy offers, by class; why each skill cannot run, if it cannot
    function items(id) {
      const sim = state.sim, n = sim.nodes[id], c = sim.clusterFor(n);
      const busy = state.q.doing(id);
      const opts = c ? sim.options(c, n) : []; // skills at one machine act at this one
      const out = {};
      for (const cl of CLASSES) out[cl] = [];
      for (const [sid, sk] of Object.entries(WG.SKILLS)) {
        if (!out[sk.cls] || !sim.skills.has(sid) || state.AIMED.has(sid) || (sk.kind !== 'action' && sk.kind !== 'upgrade')) continue;
        if (sid === 'lieLow') { out.stealth.push({ id: sid, o: null, why: sim.canLieLow(n) }); continue; }
        const mine = opts.filter((x) => x.skill === sid), o = mine.find((x) => !x.why);
        const why = !o ? (mine.length ? mine[0].why : 'not here') : busy;
        out[sk.cls].push({ id: sid, o: o || null, why });
      }
      return out;
    }
    const has = (id) => !!state.sim.clusterFor(state.sim.nodes[id]) && CLASSES.some((cl) => items(id)[cl].length);
    // one skill of a copy, as it stands now (the cluster may have moved on since it was offered)
    const item = (id, sid) => (WG.SKILLS[sid] ? (items(id)[WG.SKILLS[sid].cls] || []).find((x) => x.id === sid) || null : null);

    // the cluster runs a skill now; returns the engine's outcome
    function run(cid, o) {
      const sim = state.sim, before = { known: new Set(sim.ai.known), scanned: new Set(sim.ai.scanned) };
      const src = o.src || o.at;
      const outcome = sim.assign(cid, o);
      if (!outcome) return null;
      bus.emit('skill:ran', {
        cid, o, outcome, src,
        found: [...sim.ai.known].filter((x) => !before.known.has(x)), // machines it discovered
        scanned: [...sim.ai.scanned].filter((x) => !before.scanned.has(x) && x !== src), // machines it scanned
      });
      return outcome;
    }

    return { CLASSES, items, item, has, run };
  });
})();
