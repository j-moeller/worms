/* The bus: how parts that do not need each other's answers talk, in two ways.
 *   commands   a request to change the state: post(name, data) queues it; at the next flush() its one handler
 *              (handle(name, fn)) runs. Commands posted while flushing run in the same flush, in order.
 *   events     something happened: emit(name, data) calls every listener (on(name, fn)) at once. Events say
 *              what happened, never what to do about it; whoever cares listens.
 * A listener or a handler that throws is reported (errors.report) and the rest go on: one broken effect must not
 * stop the game. tap(fn) sees every command as it runs, fn(name, data), before its handler (a recorder).
 * The commands and events, with what they carry, are listed in src/types.d.ts (Commands, Events). */
import { errors } from './report.js';

/** @typedef {import('../../types').Commands} Commands */
/** @typedef {import('../../types').Events} Events */

export class Bus {
  /** a flush stops after this many commands (handlers posting each other for ever); the rest wait */
  static FLUSH_CAP = 5000;
  /** how many commands and events the trace keeps */
  static TRACE = 60;

  /** @param {{ quiet?: string[] }} [opts]  quiet: names too frequent for the trace (one every frame) */
  constructor({ quiet = [] } = {}) {
    /** @type {Map<string, Array<(data: any) => void>>} */
    this.listeners = new Map();
    /** @type {Map<string, (data: any) => void>} */
    this.handlers = new Map();
    /** @type {Array<[string, any]>} */
    this.queue = [];
    /** @type {Array<(name: string, data: any) => void>} */
    this.taps = [];
    this.hush = new Set(quiet);
    /** the last commands and events, for a look in the console
     * @type {Array<{ kind: 'command' | 'event', name: string, data: unknown }>} */
    this.trace = [];
    this.dead = false;
  }

  /** @param {'command' | 'event'} kind @param {string} name @param {unknown} data */
  note(kind, name, data) {
    if (this.hush.has(name)) return;
    this.trace.push({ kind, name, data });
    if (this.trace.length > Bus.TRACE) this.trace.shift();
  }

  /**
   * listens to an event; returns the way to stop listening
   * @template {keyof Events} K @param {K} name @param {(data: Events[K]) => void} fn @returns {() => void}
   */
  on(name, fn) {
    if (!this.listeners.has(name)) this.listeners.set(name, []);
    this.listeners.get(name).push(fn);
    return () => {
      const l = this.listeners.get(name), i = l ? l.indexOf(fn) : -1;
      if (i >= 0) l.splice(i, 1);
    };
  }

  /** @template {keyof Events} K @param {K} name @param {Events[K]} [data] */
  emit(name, data) {
    if (this.dead) return;
    this.note('event', name, data);
    const l = this.listeners.get(name);
    if (l) for (const fn of l.slice()) { try { fn(data); } catch (e) { errors.report(e, 'on ' + name); } }
  }

  /** the one handler of a command @template {keyof Commands} K @param {K} name @param {(data: Commands[K]) => void} fn */
  handle(name, fn) {
    if (this.handlers.has(name)) throw new Error(`command ${name} has a handler already`);
    this.handlers.set(name, fn);
  }

  /** @template {keyof Commands} K @param {K} name @param {Commands[K]} [data] */
  post(name, data) { if (!this.dead) this.queue.push([name, data]); }

  /** carries out the queued commands (and those they post), in order */
  flush() {
    for (let n = 0; this.queue.length; n++) {
      if (n >= Bus.FLUSH_CAP) { errors.report(new Error(`more than ${Bus.FLUSH_CAP} commands in one flush (${this.queue[0][0]} next)`), 'bus'); return; }
      const [name, data] = this.queue.shift();
      if (this.dead) return;
      this.note('command', name, data);
      for (const fn of this.taps) { try { fn(name, data); } catch (e) { errors.report(e, 'tap'); } }
      const h = this.handlers.get(name);
      if (!h) { console.warn(`command ${name} has no handler`); continue; }
      try { h(data || {}); } catch (e) { errors.report(e, 'command ' + name); }
    }
  }

  /** sees every command as it runs, before its handler @param {(name: string, data: any) => void} fn */
  tap(fn) { this.taps.push(fn); }

  /** the end of a level: nothing is posted, emitted or heard any more */
  clear() {
    this.dead = true;
    this.queue.length = 0;
    this.taps.length = 0;
    this.listeners.clear();
  }
}
