/* ---------- progress ----------
 * For now nothing survives a reload: progress lives in memory only, and anything an
 * earlier version saved is wiped when the page loads (Progress.forget, from Ui.mount). */
import { START_SKILLS, SKILLS, SKILL_PARENT } from '../data.js';

/** @typedef {{ played: boolean, best: number }} WormRecord  a worm level: played (its goal reached once), best compute */

export class Progress {
  /** where an earlier version saved the progress */
  static KEY = 'wormlab.progress.v1';

  /** wipes what an earlier version saved */
  static forget() {
    try { localStorage.removeItem(Progress.KEY); } catch (e) { /* storage unavailable */ }
  }

  /** The progress of a new player. */
  constructor() {
    /** @type {Record<string, WormRecord>} the worm levels, by level id */
    this.worm = {};
    /** the AI-worm campaign: levels unlocked (index of the next), skills learned by mutating, best compute by level id
     * @type {{ unlocked: number, skills: string[], best: Record<string, number> }} */
    this.ai = { unlocked: 0, skills: [], best: {} };
    /** @type {string[]} the teaching cards seen (each shows once ever) */
    this.cards = [];
    /** the tutorial ran once (the start screen's Tutorial button then shows the level list) */
    this.tutorialSeen = false;
  }

  // skills: the start skills are owned from the beginning; the ones the worm learns by mutating join them.
  // The worm takes every owned skill into a level.
  /** @param {string} id @returns {boolean} */
  owns(id) { return START_SKILLS.includes(id) || this.ai.skills.includes(id); }
  /** every owned skill, in catalog order: what the worm takes into a level @returns {string[]} */
  loadout() { return Object.keys(SKILLS).filter((id) => this.owns(id)); }
  /** can be learned next: not owned, and its parent in the tree is @param {string} id @returns {boolean} */
  nextUp(id) { return !this.owns(id) && (!SKILL_PARENT[id] || this.owns(SKILL_PARENT[id])); }
  /** in memory only (see above) */
  save() {}
}
