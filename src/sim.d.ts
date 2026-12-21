/* The engine's types. The engine itself (sim.js) is plain JavaScript and is kept as it is, byte for byte: it decides
 * how a level plays and what a recording replays to. This file describes what the rest of the game reads and
 * calls; TypeScript takes it in place of sim.js wherever sim.js is imported. */
import type { Build, Cadence, Level, NodeType, Scenario, ScenarioLink, Segment, SkillClass, Tunables, Vuln } from './data.ts';

export type Infection = 'clean' | 'infected' | 'isolated';
export type Outcome = 'eradicated' | 'left';
/** what running a skill came to: 'infected', 'failed' or 'gone' for spreading, else 'done' */
export type SkillOutcome = 'infected' | 'failed' | 'gone' | 'done';
export type LogKind = 'info' | 'infect' | 'ai' | 'cve' | 'defense' | 'detect' | 'end' | 'goal' | 'state';

/** a machine of the level's network, and the worm's copy on it */
export interface Machine {
  id: string;
  /** a key of NODE_TYPES */
  type: string;
  t: NodeType;
  segs: string[];
  x?: number;
  y?: number;
  cu: number;
  mon: number;
  cadence: Cadence;
  value: number;
  stack: string[];
  role?: string;
  /** its own segment (none for routers between segments) */
  home: string | null;
  infection: Infection;
  heat: number;
  inspect: number;
  /** holes (keys of the engine's vulns) patched here */
  patched: Set<string>;
  online: boolean;
  timesCleaned: number;
  strand: string | null;
  /** the holes the copy here knows, while it runs */
  knows: Set<string> | null;
  /** its compute setting: low, medium or high */
  setting: string;
  board: boolean;
  /** the message board it relays to */
  link: string | null;
  autonomous: boolean;
  credentials: boolean;
  admin: boolean;
  parent: string | null;
  infectedVia: string | null;
  acc: number;
  patchAt: Record<string, number>;
  /** lying low until this tick */
  lowUntil: number;
  watchedUntil: number;
}

/** a cluster's recharge after a skill */
export interface Cooldown { skill: string; cost: number; done: number; at?: string }
/** copies that think and pay together (§7.9.6) */
export interface Cluster {
  id: string;
  members: string[];
  boards: string[];
  /** where its bubble sits */
  head: string;
  setting: string;
  /** recharging (null: waiting for a prompt) */
  cool: Cooldown | null;
}

/** a skill a cluster could run, at a place; why: the reason it cannot */
export interface SimOption {
  skill: string;
  cls?: SkillClass;
  cost: number;
  min?: number;
  why?: string;
  at?: string;
  target?: string;
  vuln?: string;
  src?: string;
  seg?: string;
  copies?: number;
  software?: string;
  /** Mutate: the skill it learns */
  gain?: string;
}

export interface Analysis { phase: 'inspect' | 'reverse'; p: number; seg?: string | null }
/** a vulnerability's way from first use to a patch everywhere (stage: an index of CVE_STAGES) */
export interface CveTrack { vuln: string; stage: number; next: number }
export interface LogEntry { day: number; text: string; kind: LogKind }
export interface Card { id: string; title: string; body: string }
export interface HistoryPoint { day: number; infected: number; earned: number; stage?: number }
export interface CommLink { a: string; b: string; cu: number; blocked?: boolean; board?: boolean }
export interface BoardLink { a: string; b: string; blocked: boolean }
export interface SimLink extends ScenarioLink { id: string; closedUntil: number }

export interface Malware { exploits: Set<string>; roles: Set<string>; aggression: number; stealth: number; persistence: boolean }
export interface Defenders {
  /** a hidden value that only rises */
  alert: number;
  /** an index of STAGES */
  stage: number;
  /** one analysis per strand */
  analyses: Record<string, Analysis>;
  reversed: Set<string>;
  foundSegs: Set<string>;
  shut: Set<string>;
  slowUntil: number;
  spamUntil: number;
  mailOfflineUntil: number;
  passwordReset: boolean;
  firewallAt: number;
  firewall: boolean;
  found: boolean;
  foundTick?: number;
}
/** the AI-worm's own state (null in a worm level) */
export interface AiState {
  known: Set<string>;
  scanned: Set<string>;
  boardComp: Record<string, string>;
  compSize: Record<string, number>;
  boardOf: Record<string, string>;
  cutFrom: Record<string, string>;
  boardLinks: BoardLink[];
  holes: Record<string, number>;
  lastResearch: number;
  clusters: Record<string, Cluster>;
  clusterOf: Record<string, string>;
  clusterSeq: number;
  attacked: boolean;
}
export interface Stats {
  peakInfected: number;
  everInfected: Set<string>;
  everOffline: Set<string>;
  decisions: number;
  strands: number;
  researched: number;
}
export interface SimOpts {
  seed?: number;
  build?: Build;
  skills?: string[];
}

export declare class Sim {
  constructor(level: Level, opts?: SimOpts);
  T: Tunables;
  level: Level;
  mode: Level['mode'];
  rng: () => number;
  scn: Scenario;
  vulns: Record<string, Vuln>;
  /** the skills the worm carries */
  skills: Set<string>;
  tick: number;
  log: LogEntry[];
  /** teaching cards waiting to be shown */
  cards: Card[];
  seenCards: Set<string>;
  compute: { rate: number; earned: number; peak: number };
  goal: number;
  goalReached: boolean;
  outcome: Outcome | null;
  history: HistoryPoint[];
  stats: Stats;
  strandSeq: number;
  malware: Malware;
  loadNoise: number;
  loadRel: number;
  segs: Record<string, Segment>;
  links: SimLink[];
  nodes: Record<string, Machine>;
  mailHub: Machine | null;
  def: Defenders;
  timers: Record<string, CveTrack>;
  used: Set<string>;
  ai: AiState | null;

  readonly day: number;
  step(): void;
  end(outcome: Outcome): void;
  stageIdx(): number;
  stageName(): string;
  strandName(i: number): string;
  active(n: Machine): boolean;
  activeNodes(): Machine[];
  canLearn(id: string): boolean;
  learnable(): string[];
  mutateCost(copies: number, id: string): number;
  learn(id: string): void;
  usedCU(n: Machine): number;
  lyingLow(n: Machine): boolean;
  watched(n: Machine): boolean;
  canExploit(S: Machine, T2: Machine, vid: string): boolean;
  /** share of a strand's analysis still to go (1 → 0) */
  remaining(a: Analysis): number;
  activeCMs(): string[];
  revealable(segs: string[], withLinked: boolean): Machine[];
  isKnown(n: Machine): boolean;
  isScanned(n: Machine): boolean;
  clusterFor(n: Machine): Cluster | null;
  clusterNodes(c: Cluster): Machine[];
  awake(c: Cluster): Machine[];
  capacity(c: Cluster): number;
  pool(c: Cluster): number;
  clusterList(): Cluster[];
  setSetting(cid: string, setting: string): void;
  /** why the machine cannot lie low, or null */
  canLieLow(n: Machine): string | null;
  lieLow(n: Machine): boolean;
  /** the machines where a waiting cluster shows its bubble */
  waiting(): Machine[];
  options(c: Cluster, here?: Machine | null): SimOption[];
  pooledBusy(): { why: string } | null;
  /** runs a skill now; null if refused */
  assign(cid: string, o: SimOption): SkillOutcome | null;
  describe(o: SimOption): { title: string; sub: string };
  hasHole(n: Machine): boolean;
  canTalk(a: Machine, b: Machine): boolean;
  blocked(a: Machine, b: Machine): boolean;
  /** why the machine cannot become a message board, or null */
  canLink(a: Machine | undefined): string | null;
  linkable(a: Machine, b: Machine | undefined): boolean;
  link(aId: string, ids: string[]): boolean;
  researchFor(c: Cluster, t: Machine, at: string): SimOption | { why: string };
  commLinks(): CommLink[];
  lessons(): string[];
  summary(): { day: number; infected: number; total: number };
}
