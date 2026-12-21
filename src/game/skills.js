/* Skills, as a service: what a copy can run right now (by class, with why not), and running one. Running a
 * skill tells the bus what came of it ('skill:ran'); effects and feedback listen there. Used by the actions,
 * the orders, the controls and the fan. */
import { SKILLS } from '../data.js';

/** @typedef {import('../types').NodeId} NodeId */
/** @typedef {import('../types').ClusterId} ClusterId */
/** @typedef {import('../types').SkillOption} SkillOption */
/** a skill a copy offers: o, what the engine runs (null when it cannot), and why it cannot @typedef {{ id: string, o: SkillOption | null, why: string | null }} SkillItem */

export class Skills {
  static key = /** @type {const} */ ('skills');
  static needs = /** @type {const} */ (['state', 'bus']);
  /** the fan's classes; coordination is a swipe */
  static CLASSES = ['attack', 'stealth', 'recon'];

  /** @param {Pick<import('../types').Parts, 'state' | 'bus'>} deps */
  constructor({ state, bus }) {
    this.state = state;
    this.bus = bus;
    this.CLASSES = Skills.CLASSES;
  }

  /**
   * what a copy offers, by class; why each skill cannot run, if it cannot
   * @param {NodeId} id @returns {Record<string, SkillItem[]>}
   */
  items(id) {
    const state = this.state, sim = state.sim, n = sim.nodes[id], c = sim.clusterFor(n);
    const busy = state.q.doing(id);
    const opts = c ? sim.options(c, n) : []; // skills at one machine act at this one
    /** @type {Record<string, SkillItem[]>} */
    const out = {};
    for (const cl of this.CLASSES) out[cl] = [];
    for (const [sid, sk] of Object.entries(SKILLS)) {
      if (!out[sk.cls] || !sim.skills.has(sid) || state.AIMED.has(sid) || (sk.kind !== 'action' && sk.kind !== 'upgrade')) continue;
      if (sid === 'lieLow') { out.stealth.push({ id: sid, o: null, why: sim.canLieLow(n) }); continue; }
      const mine = opts.filter((x) => x.skill === sid), o = mine.find((x) => !x.why);
      const why = !o ? (mine.length ? mine[0].why : 'not here') : busy;
      out[sk.cls].push({ id: sid, o: o || null, why });
    }
    return out;
  }

  /** the copy has a skill to offer @param {NodeId} id */
  has(id) { return !!this.state.sim.clusterFor(this.state.sim.nodes[id]) && this.CLASSES.some((cl) => this.items(id)[cl].length); }

  /**
   * one skill of a copy, as it stands now (the cluster may have moved on since it was offered)
   * @param {NodeId} id @param {string} sid @returns {SkillItem | null}
   */
  item(id, sid) { return SKILLS[sid] ? (this.items(id)[SKILLS[sid].cls] || []).find((x) => x.id === sid) || null : null; }

  /**
   * the cluster runs a skill now; returns the engine's outcome
   * @param {ClusterId} cid @param {SkillOption} o
   */
  run(cid, o) {
    const sim = this.state.sim, before = { known: new Set(sim.ai.known), scanned: new Set(sim.ai.scanned) };
    const src = o.src || o.at;
    const outcome = sim.assign(cid, o);
    if (!outcome) return null;
    this.bus.emit('skill:ran', {
      cid, o, outcome, src,
      found: [...sim.ai.known].filter((x) => !before.known.has(x)), // machines it discovered
      scanned: [...sim.ai.scanned].filter((x) => !before.scanned.has(x) && x !== src), // machines it scanned
    });
    return outcome;
  }
}
