// The game's rules without a screen: the engine, the parts that change the game, recordings and their replay.
// Run with `npm test` (node --test). Nothing here needs a browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, START_SKILLS, type Level } from '../src/data.ts';
import { Sim } from '../src/sim.js';
import { Bus } from '../src/game/core/bus.ts';
import { Container } from '../src/game/core/container.ts';
import { errors } from '../src/game/core/report.ts';
import { Games } from '../src/game/games.ts';
import { RULE_KEYS } from '../src/game/parts.ts';
import { digest } from '../src/game/record.ts';
import type { Charge, LevelOpts, PartClass, Recording } from '../src/types.ts';
import type { Ui } from '../src/ui/ui.ts';

/** a stand-in that has only what the rule parts read of the real thing */
const standIn = <T>(part: unknown) => part as T;
/** a launcher without screens: only what the rule parts read */
const games = () => new Games({ ui: standIn<Ui>({ progress: { cards: [] } }), charge: standIn<Charge>(null), buzz: () => {} });
const optsFor = (level: Level): LevelOpts => (level.mode === 'worm' ? { build: level.preset } : { skills: START_SKILLS.slice() });
const levelOf = (mode: Level['mode']) => {
  const level = LEVELS.find((l) => l.mode === mode);
  assert.ok(level, `a level of mode ${mode}`);
  return level;
};

/**
 * A level played by a simple player: it begins the game, and now and then every copy runs the first skill it can.
 * Returns the recording.
 */
function play(g: Games, level: Level, seed: number, ticks: number): Recording {
  const p = g.compose({ level, opts: Object.assign({ seed }, optsFor(level)), bus: new Bus() }, { only: [...RULE_KEYS, 'skills'] });
  try {
    const { bus, clock, state } = p;
    assert.ok(state, 'the rules need the state');
    const sim = state.sim;
    bus.post('begin');
    for (let n = 0; n < ticks && !sim.outcome; n++) {
      if (sim.ai && n % 40 === 20) {
        for (const c of Object.values(sim.ai.clusters)) {
          const o = sim.options(c).find((x) => !x.why && x.skill !== 'lieLow');
          if (o) bus.post('run', { cid: c.id, o });
        }
      }
      if (!clock.tick()) {
        if (sim.outcome) clock.settle();
        else break;
      }
    }
    assert.equal(clock.broken, null, 'the clock did not break');
    return p.record.log();
  } finally { p.dispose(); }
}

test('the engine is deterministic for a seed', () => {
  for (const level of LEVELS) {
    const a = new Sim(level, Object.assign({ seed: 7 }, optsFor(level)));
    const b = new Sim(level, Object.assign({ seed: 7 }, optsFor(level)));
    for (let i = 0; i < 300 && !a.outcome; i++) { a.step(); b.step(); }
    assert.equal(digest(a), digest(b), level.id);
  }
});

test('a recorded game replays exactly without the screen', () => {
  const g = games();
  for (const level of LEVELS) {
    const log = play(g, level, 12345, 1500);
    assert.ok(log.commands.length >= 1, `${level.id}: commands were recorded`);
    assert.equal(log.rules, g.fingerprint);
    const r = g.verify(log);
    assert.equal(r.error, null, `${level.id}: ${r.error}`);
    assert.equal(r.rules, true, `${level.id}: same rules`);
    assert.equal(r.match, true, `${level.id}: ends where the recording did`);
    assert.equal(r.sameCommands, true, `${level.id}: the same commands at the same ticks`);
    assert.equal(r.tick, log.end.tick, level.id);
  }
});

test('a recording with a changed command plays out differently', () => {
  const g = games();
  const log = play(g, levelOf('aiWorm'), 99, 1500);
  const runs = log.commands.filter((c) => c[1] === 'run');
  assert.ok(runs.length > 1, 'skills were run');
  const changed = Object.assign({}, log, { commands: log.commands.filter((c) => c !== runs[0]) });
  const r = g.verify(changed);
  assert.equal(r.match, false);
});

test('the fingerprint is a short hash, the same every time', () => {
  const a = games().fingerprint, b = games().fingerprint;
  assert.match(a, /^[0-9a-f]{8}$/);
  assert.equal(a, b);
});

test('the rules can be built without anything that draws', () => {
  const g = games();
  const p = g.compose({ level: LEVELS[3], opts: { seed: 1 }, bus: new Bus() }, { only: RULE_KEYS });
  try {
    assert.deepEqual(Object.keys(p.parts).sort(), ['actions', 'clock', 'modes', 'orders', 'record', 'replay', 'skills', 'state']);
    assert.equal(p.replay.active, false);
    assert.ok(p.state, 'the rules need the state');
    assert.equal(p.state.allows('clock'), false, 'the opening holds the clock');
    p.bus.post('begin');
    assert.equal(p.clock.tick(), true);
  } finally { p.dispose(); }
});

test('the container refuses a part declared twice, a missing part and parts that need each other', () => {
  // parts the game does not have: the container checks names at run time, which is what is tested here
  class A { static key = 'a'; static needs = ['b']; }
  class B { static key = 'b'; static needs = ['a']; }
  class A2 { static key = 'a'; static needs = []; }
  class C { static key = 'c'; static needs = ['nothing']; }
  const make = (classes: unknown[]) => new Container(classes as PartClass[]);
  assert.throws(() => make([A, A2]), /declared twice/);
  assert.throws(() => make([A, B]).build({}), /need each other: a → b → a/);
  assert.throws(() => make([C]).build({}), /no part named nothing \(needed by c\)/);
});

test('the bus runs commands in order, those posted while flushing in the same flush', () => {
  const bus = new Bus(), seen: string[] = [];
  bus.handle('begin', () => { seen.push('begin'); bus.post('closeMenu'); });
  bus.handle('closeMenu', () => seen.push('closeMenu'));
  bus.handle('exit', () => seen.push('exit'));
  bus.on('begun', () => seen.push('begun'));
  bus.post('begin');
  bus.post('exit');
  bus.emit('begun');
  assert.deepEqual(seen, ['begun']);
  bus.flush();
  assert.deepEqual(seen, ['begun', 'begin', 'exit', 'closeMenu']);
  bus.clear();
  bus.post('exit');
  bus.flush();
  assert.equal(seen.length, 4, 'a cleared bus is dead');
});

test('an error in a listener is reported once, and the other listeners go on', () => {
  const bus = new Bus(), seen: string[] = [];
  // a report throws the error again from a timer: catch the timers instead
  const timer = globalThis.setTimeout, later: Array<() => void> = [];
  globalThis.setTimeout = standIn<typeof setTimeout>((fn: () => void) => { later.push(fn); return 0; });
  try {
    errors.reset();
    bus.on('begun', () => { throw new Error('boom'); });
    bus.on('begun', () => seen.push('second'));
    bus.emit('begun');
    bus.emit('begun');
  } finally { globalThis.setTimeout = timer; }
  assert.deepEqual(seen, ['second', 'second']);
  assert.equal(later.length, 1, 'reported once');
  assert.throws(later[0], /^Error: \[on begun\] boom$/);
});
