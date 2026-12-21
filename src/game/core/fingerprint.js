/* A fingerprint of the rules: a short hash of what decides how a level plays (the data tables, the engine and the
 * parts that change the game). A recorded game is replayed exactly only under the same fingerprint. Comments and
 * blank space do not count, so a reworded comment keeps old recordings exact. Not covered: helpers outside the
 * classes given (an old recording may then replay differently; the digest at its end says so). The source text
 * differs between the sources and a minified build, and so does the fingerprint. */
import * as data from '../../data.js';

const TABLES = /** @type {const} */ (['SOFTWARE', 'KINDS', 'NODE_TYPES', 'VULNS', 'SKILLS', 'SKILL_PARENT', 'START_SKILLS', 'TUN', 'SCENARIOS', 'LEVELS']);

/** source text without comments and runs of blank space @param {string} src */
export const bare = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1').replace(/\s+/g, ' ');

/** @param {Iterable<string>} strings  FNV-1a over all of them */
export function hash(strings) {
  let h = 0x811c9dc5;
  for (const str of strings) for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, '0');
}

/**
 * The data tables, then each rule: a class or function counts by its source, anything else by its JSON.
 * @param {Array<Function | object>} rules
 */
export function fingerprint(rules) {
  const parts = TABLES.map((k) => JSON.stringify(data[k]));
  for (const r of rules) parts.push(typeof r === 'function' ? bare(r.toString()) : JSON.stringify(r));
  return hash(parts);
}
