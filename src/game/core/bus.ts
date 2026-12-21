/* The bus: how parts that do not need each other's answers talk, in two ways.
 *   commands   a request to change the state: post(name, data) queues it; at the next flush() its one handler
 *              (handle(name, fn)) runs. Commands posted while flushing run in the same flush, in order.
 *   events     something happened: emit(name, data) calls every listener (on(name, fn)) at once. Events say
 *              what happened, never what to do about it; whoever cares listens.
 * A listener or a handler that throws is reported (errors.report) and the rest go on: one broken effect must not
 * stop the game. tap(fn) sees every command as it runs, fn(name, data), before its handler (a recorder).
 * The commands and events, with what they carry, are listed in src/types.ts (Commands, Events). */
import { errors } from './report.ts';
import type { Commands, Events } from '../../types.ts';

/** What post and emit take after the name: the data a command or an event carries, which may be left out when it
 * carries nothing (void). */
export type PayloadArgs<T> = [T] extends [void] ? [data?: T] : [data: T];
/** a listener or a handler as the bus keeps it: what it is given was checked where it was added (on, handle) */
type Fn = (data: never) => void;
/** what sees every command as it runs (a recorder) */
export type Tap = (name: keyof Commands, data: unknown) => void;

export class Bus {
  /** a flush stops after this many commands (handlers posting each other for ever); the rest wait */
  static readonly FLUSH_CAP = 5000;
  /** how many commands and events the trace keeps */
  static readonly TRACE = 60;

  readonly listeners: Map<keyof Events, Fn[]>;
  readonly handlers: Map<keyof Commands, Fn>;
  readonly queue: Array<[keyof Commands, unknown]>;
  readonly taps: Tap[];
  readonly hush: Set<string>;
  /** the last commands and events, for a look in the console */
  readonly trace: Array<{ kind: 'command' | 'event'; name: string; data: unknown }>;
  dead: boolean;

  /** quiet: names too frequent for the trace (one every frame) */
  constructor({ quiet = [] }: { quiet?: ReadonlyArray<keyof Events | keyof Commands> } = {}) {
    this.listeners = new Map();
    this.handlers = new Map();
    this.queue = [];
    this.taps = [];
    this.hush = new Set(quiet);
    this.trace = [];
    this.dead = false;
  }

  note(kind: 'command' | 'event', name: string, data: unknown): void {
    if (this.hush.has(name)) return;
    this.trace.push({ kind, name, data });
    if (this.trace.length > Bus.TRACE) this.trace.shift();
  }

  /** listens to an event; returns the way to stop listening */
  on<K extends keyof Events>(name: K, fn: (data: Events[K]) => void): () => void {
    if (!this.listeners.has(name)) this.listeners.set(name, []);
    this.listeners.get(name)!.push(fn);
    return () => {
      const l = this.listeners.get(name), i = l ? l.indexOf(fn) : -1;
      if (i >= 0) l!.splice(i, 1);
    };
  }

  emit<K extends keyof Events>(name: K, ...[data]: PayloadArgs<Events[K]>): void {
    if (this.dead) return;
    this.note('event', name, data);
    const l = this.listeners.get(name);
    if (l) for (const fn of l.slice()) { try { fn(data as never); } catch (e) { errors.report(e, 'on ' + name); } }
  }

  /** the one handler of a command */
  handle<K extends keyof Commands>(name: K, fn: (data: Commands[K]) => void): void {
    if (this.handlers.has(name)) throw new Error(`command ${name} has a handler already`);
    this.handlers.set(name, fn);
  }

  post<K extends keyof Commands>(name: K, ...[data]: PayloadArgs<Commands[K]>): void { if (!this.dead) this.queue.push([name, data]); }

  /** carries out the queued commands (and those they post), in order */
  flush(): void {
    for (let n = 0; this.queue.length; n++) {
      if (n >= Bus.FLUSH_CAP) { errors.report(new Error(`more than ${Bus.FLUSH_CAP} commands in one flush (${this.queue[0][0]} next)`), 'bus'); return; }
      const [name, data] = this.queue.shift()!;
      if (this.dead) return;
      this.note('command', name, data);
      for (const fn of this.taps) { try { fn(name, data); } catch (e) { errors.report(e, 'tap'); } }
      const h = this.handlers.get(name);
      if (!h) { console.warn(`command ${name} has no handler`); continue; }
      try { h((data || {}) as never); } catch (e) { errors.report(e, 'command ' + name); }
    }
  }

  /** sees every command as it runs, before its handler */
  tap(fn: Tap): void { this.taps.push(fn); }

  /** the end of a level: nothing is posted, emitted or heard any more */
  clear(): void {
    this.dead = true;
    this.queue.length = 0;
    this.taps.length = 0;
    this.listeners.clear();
  }
}
