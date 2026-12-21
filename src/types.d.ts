/* Shared types for the JavaScript sources (checked through JSDoc, `npm run typecheck`). When a file moves to
 * TypeScript it imports these directly. Data types are read off the data tables themselves, so they cannot
 * drift from them. */

import type * as Data from './data.js';
import type { Sim } from './sim.js';
import type { Bus } from './game/core/bus.js';
import type { GameState } from './game/state.js';
import type { Modes } from './game/modes.js';
import type { Skills } from './game/skills.js';
import type { MapView } from './game/map.js';
import type { Input } from './game/input.js';
import type { Gesture } from './game/gesture.js';
import type { Rules } from './game/rules.js';
import type { Controls } from './game/controls.js';
import type { Actions } from './game/actions.js';
import type { Orders } from './game/orders.js';
import type { Clock } from './game/clock.js';
import type { Recorder } from './game/record.js';
import type { Replayer } from './game/replay.js';
import type { Watch } from './game/watch.js';
import type { Effects } from './game/fx.js';
import type { Traffic } from './game/traffic.js';
import type { Anim } from './game/anim.js';
import type { Renderer } from './game/render.js';
import type { Fan } from './game/fan.js';
import type { MutateTree } from './game/tree.js';
import type { Dialogs } from './game/dialogs.js';
import type { Opening } from './game/opening.js';
import type { Haptics } from './game/haptics.js';
import type { Loop } from './game/loop.js';
import type { Ui } from './ui/ui.js';
import type { Track } from './game/tracks/track.js';

/* ---------- data ---------- */
export type Level = (typeof Data.LEVELS)[number];
export type Scenario = (typeof Data.SCENARIOS)[keyof typeof Data.SCENARIOS];
export type SkillId = keyof typeof Data.SKILLS;
export type Tunables = typeof Data.TUN;
/** a timer's handle (a number in the browser, an object in Node) */
export type Timer = ReturnType<typeof setTimeout>;
export type NodeId = string;
export type ClusterId = string;
/** A skill the engine can run for a cluster (sim.options), as the fan and the orders pass it on. */
export type SkillOption = { skill: string; src?: NodeId; at?: NodeId; target?: NodeId; vuln?: string; why?: string; [k: string]: unknown };
/** Level options: what shapes the engine (recorded) and how the screen runs it. */
export interface LevelOpts {
  seed?: number;
  build?: unknown;
  skills?: string[];
  seenCards?: string[];
  speed?: number;
  replay?: Recording;
}

/* ---------- recordings (record.js, replay.js) ---------- */
export type RecordedCommand = [tick: number, name: keyof Commands, data: unknown];
export interface Recording {
  v: 1;
  level: string;
  seed: number;
  opts: { build?: unknown; skills?: string[] };
  rules: string;
  exact: boolean;
  commands: RecordedCommand[];
  end: { tick: number; outcome: string | null; digest: string | null };
}
export interface ReplayResult {
  match: boolean | null;
  digest: string | null;
  expected: string | null;
  rules: boolean;
  error: string | null;
  tick?: number;
}
/** What Games.verify says about a recording checked with the rules alone. */
export interface VerifyResult extends ReplayResult {
  outcome: string | null;
  /** the parts it built */
  built: string[];
  /** the same commands ran at the same ticks */
  sameCommands: boolean;
  ms: number;
}

/* ---------- modes (modes.js) ---------- */
export type ModeName = 'play' | 'opening' | 'replay' | 'teach' | 'mutate' | 'leave' | 'inside' | 'zoom';
export interface ModeSettings {
  clock?: boolean;
  gestures?: boolean;
  cards?: boolean;
  escape?: keyof Commands | null;
  clicks?: string;
}
export type ModeEntry = Readonly<{ name: ModeName; id?: NodeId; card?: string; cid?: ClusterId }>;

/* ---------- the bus: commands (one handler each) and events (any listeners) ---------- */
export interface Commands {
  select: { id: NodeId };
  poke: { id: NodeId };
  closePanels: void;
  openDefense: void;
  toggleStrand: { name: string | null };
  enter: { id: NodeId };
  exit: void;
  setCompute: { id: NodeId; setting: string };
  link: { board: NodeId; ids: NodeId[] };
  run: { cid: ClusterId; o: SkillOption };
  lieLow: { id: NodeId };
  mutate: { cid: ClusterId; o: SkillOption };
  learn: { cid: ClusterId; o: SkillOption; gain: string };
  askLeave: void;
  leave: void;
  closeMenu: void;
  begin: void;
  order: { src: NodeId; target: NodeId };
}
type GestureEvent = { gs: any; id: NodeId | null };
export interface Events {
  'gesture:tap': GestureEvent;
  'gesture:holdStart': GestureEvent;
  'gesture:holdCancel': GestureEvent;
  'gesture:hold': GestureEvent;
  'gesture:heldMove': GestureEvent;
  'gesture:heldEnd': GestureEvent;
  'gesture:heldCancel': GestureEvent;
  'gesture:swipeStart': GestureEvent;
  'gesture:swipeEnter': GestureEvent;
  'gesture:swipeLeave': GestureEvent;
  'gesture:swipeEnd': GestureEvent;
  'gesture:swipeCancel': GestureEvent;
  'swipe:target': { id: NodeId | null };
  'swipe:picked': { id: NodeId };
  'fan:open': { id: NodeId };
  'fan:close': { id: NodeId };
  'fan:opened': { id: NodeId };
  'fan:aim': { cls: string | null; item: unknown; what: string | null };
  selected: { id: NodeId; again: boolean };
  poked: { id: NodeId };
  entered: { id: NodeId };
  exited: { id: NodeId };
  linked: { board: NodeId; ids: NodeId[] };
  lowered: { id: NodeId };
  'mutate:opened': { cid: ClusterId; o: SkillOption };
  'menu:closed': void;
  'leave:asked': void;
  begun: void;
  'mode:entered': ModeEntry;
  'mode:left': ModeEntry;
  'order:given': { src: NodeId; target: NodeId };
  'order:stopped': { src: NodeId; target: NodeId };
  'skill:ran': { cid: ClusterId; o: SkillOption; outcome: any; src: NodeId; found: NodeId[]; scanned: NodeId[] };
  'select:landed': { id: NodeId; again: boolean };
  'bounce:landed': { id: NodeId };
  'zoom:start': { id: NodeId };
  'zoom:end': { id: NodeId };
  'engine:changed': { captured: any[]; discovered: any[]; marks: any };
  'map:mounted': void;
  'map:resized': void;
  'opening:aim': { id: NodeId };
  'opening:dropped': { id: NodeId };
  'opening:landed': { id: NodeId };
  'panel:touch': { down: boolean };
  'replay:done': ReplayResult;
  'clock:broken': { tick: number; message: string };
  'level:over': { sim: Sim };
}

/* ---------- parts (the container) ---------- */
/** What hold does on a copy: zoom into it, or open the skill fan. */
export interface GameConfig { hold: 'zoom' | 'fan' }
/** The INFECT widget, as the opening and the tutorial use it (charge.js). */
export interface Charge { drag(btn: HTMLElement, opts: { box: HTMLElement; target: () => { x: number; y: number; r: number } | null; onGlow?: () => void }): Promise<{ sink(): Promise<void>; fade(): Promise<void> }> }

/** Values the composition root provides; every part can name them in its needs. */
export interface Provided {
  level: Level;
  opts: LevelOpts;
  bus: Bus;
  config: GameConfig;
  fingerprint: string;
  tracks: Array<typeof Track>;
  ui: Ui;
  charge: Charge;
  buzz: (ms: number) => void;
}
/** Every part, by the key it is built under. */
export interface PartMap {
  state: GameState;
  modes: Modes;
  skills: Skills;
  map: MapView;
  input: Input;
  gesture: Gesture;
  rules: Rules;
  controls: Controls;
  actions: Actions;
  orders: Orders;
  clock: Clock;
  record: Recorder;
  replay: Replayer;
  watch: Watch;
  fx: Effects;
  traffic: Traffic;
  anim: Anim;
  render: Renderer;
  fan: Fan;
  tree: MutateTree;
  dialogs: Dialogs;
  opening: Opening;
  haptics: Haptics;
  loop: Loop;
}
export type Parts = Provided & PartMap;
/** What a part may name in its needs. */
export type PartKey = keyof Parts;
/** A part class: built once per level from the parts it names. */
export interface PartClass<K extends keyof PartMap = keyof PartMap> {
  new (deps: any): PartMap[K];
  readonly key: K;
  readonly needs: readonly PartKey[];
}
/** The parts of one level, as the container built them (all, or only some), with the provided values. */
export type Built = Partial<Parts> & {
  /** each part built, with the parts it needed, in build order */
  readonly parts: Record<string, readonly string[]>;
  /** takes every part apart (dispose()), the last built first; then clears the bus */
  dispose(): void;
  gone?: boolean;
};

/* ---------- build-time constants (scripts/build.js) ---------- */
declare global {
  /** the colour plans' stylesheets as data: URLs, in the single-file build only */
  const WORMLAB_PLANS: Record<string, string> | undefined;
}
