/* Static game data: catalog, scenarios, levels, tunables (DESIGN.md §7, §9, §11). */

/* ---------- the tables' types ---------- */
export type SoftwareKind = 'os' | 'firmware' | 'ai' | 'service';
export interface Software { name: string; kind: SoftwareKind; channel: string }
export interface Kind { name: string; icon: string; cu: number }
export type Cadence = 'fast' | 'normal' | 'slow' | 'never';
export interface NodeType {
  name: string;
  abbr: string;
  /** a key of KINDS */
  kind: string;
  cu: number;
  /** how closely it is monitored, 0..3 */
  mon: number;
  patch: Cadence;
  value: number;
  /** keys of SOFTWARE */
  stack: string[];
  role?: string;
}
export interface Vuln { name: string; software: string; vector: 'remote' | 'prompt'; rel: number; noise: number; origin: 'zeroDay' | 'nDay' }
export type SkillClass = 'attack' | 'stealth' | 'recon' | 'coord';
export interface Skill {
  name: string;
  cls: SkillClass;
  kind: 'action' | 'passive' | 'tool' | 'upgrade';
  /** compute (CU) a cluster gathers after running it */
  cost: number;
  /** compute (CU) a cluster needs to run it at all */
  min?: number;
  price: number;
  info: string;
  /** the hole an exploit kit carries (a key of VULNS) */
  vuln?: string;
}
export interface SkillClassInfo { name: string; info: string }
export interface Tunables {
  tickMs: number;
  monFactor: number[];
  noiseScale: number;
  heatBase: number;
  intensity: Record<string, number>;
  cool: number;
  lieLowDays: number;
  spawnHeat: number;
  watchDays: number;
  watchMul: number;
  commNoise: number;
  boardNoise: number;
  alertAt: number[];
  stageMul: number[];
  alertPerHeat: number;
  alertOffline: number;
  alertFound: number;
  alertReversed: number;
  inspectDays: number[];
  reverseDays: number[];
  slowDays: number;
  ticketFloodSetback: number;
  fakeLogsHeat: number;
  stageDays: Record<number, number>;
  patchDelay: Record<Cadence, number>;
  settingShare: Record<string, number>;
  loadBase: number;
  encryptNoise: number;
  adminBase: number;
  loadNoisePer: number;
  loadRelPer: number;
  firewallDelayDays: number;
  fwHoleDays: number;
  mutatePerCopy: number;
  mutatePrice: number;
  researchCooldownDays: number;
  boardBonusPer: number;
  boardBonusMax: number;
  wormAttemptsPerDay: number;
}
/** what a segment lets through inside itself: every channel, or these */
export type ChannelRule = '*' | string[];
export interface Segment { id: string; name: string; x: number; y: number; w: number; h: number; internal: ChannelRule }
export interface ScenarioNode { id: string; type: string; seg: string | null; x?: number; y?: number }
export interface ScenarioLink { a: string; b: string; aToB: ChannelRule; bToA: ChannelRule; via: string; monitored?: boolean; essential?: boolean }
export interface Scenario { name: string; segments: Segment[]; nodes: ScenarioNode[]; links: ScenarioLink[] }
/** the malware a worm level starts with */
export interface Build { aggression?: number; stealth?: number; persistence?: boolean; exploits?: string[]; roles?: string[] }
export interface Level {
  id: string;
  mode: 'worm' | 'aiWorm';
  index: number;
  title: string;
  /** a key of SCENARIOS */
  scenario: string;
  zeroDay: string;
  entry: string[];
  goal: number;
  tuning?: Partial<Tunables>;
  teaches: string;
  preset?: Build;
  firewallTip?: boolean;
}

/* ---------- the tables ---------- */

export const CHANNELS: string[] = ['web', 'mail', 'files', 'remote', 'db', 'directory', 'mgmt', 'print', 'vpn', 'ai'];

export const SOFTWARE: Record<string, Software> = {
  deskOS: { name: 'Desktop OS', kind: 'os', channel: 'files' },
  serverOS: { name: 'Server OS', kind: 'os', channel: 'remote' },
  routerFW: { name: 'Router firmware', kind: 'firmware', channel: 'web' },
  printerFW: { name: 'Printer firmware', kind: 'firmware', channel: 'print' },
  tvOS: { name: 'Smart-TV OS', kind: 'firmware', channel: 'web' },
  aiAssistant: { name: 'AI assistant', kind: 'ai', channel: 'mail' },
  webApp: { name: 'Web application', kind: 'service', channel: 'web' },
  mailService: { name: 'Mail service', kind: 'service', channel: 'mail' },
  gitService: { name: 'Git hosting', kind: 'service', channel: 'web' },
  fileShare: { name: 'File share', kind: 'service', channel: 'files' },
  database: { name: 'Database', kind: 'service', channel: 'db' },
  directoryService: { name: 'Directory service', kind: 'service', channel: 'directory' },
  mgmtAgent: { name: 'Management agent', kind: 'service', channel: 'mgmt' },
  vpnService: { name: 'VPN service', kind: 'service', channel: 'vpn' },
  mlRuntime: { name: 'ML runtime', kind: 'service', channel: 'ai' },
};

// Four kinds of systems, drawn as simple shapes, from least to most compute (prototype simplification)
export const KINDS: Record<string, Kind> = {
  printer: { name: 'Printer / IoT', icon: 'printer', cu: 1 },
  router: { name: 'Router', icon: 'router', cu: 2 },
  laptop: { name: 'Laptop / PC', icon: 'laptop', cu: 4 },
  server: { name: 'Server', icon: 'database', cu: 8 },
};
// kind, cu, monitoring 0..3, patch cadence, value 0..3, default stack, short label
export const NODE_TYPES: Record<string, NodeType> = {
  devLaptop: { name: 'Developer laptop', abbr: 'LAP', kind: 'laptop', cu: 4, mon: 2, patch: 'normal', value: 2, stack: ['deskOS', 'aiAssistant'] },
  devWorkstation: { name: 'Developer workstation', abbr: 'WS', kind: 'laptop', cu: 4, mon: 2, patch: 'normal', value: 2, stack: ['deskOS', 'aiAssistant', 'mlRuntime'] },
  deptPC: { name: 'Department PC', abbr: 'PC', kind: 'laptop', cu: 4, mon: 2, patch: 'fast', value: 1, stack: ['deskOS', 'mgmtAgent'] },
  printer: { name: 'Printer', abbr: 'PRN', kind: 'printer', cu: 1, mon: 0, patch: 'never', value: 1, stack: ['printerFW'] },
  router: { name: 'Router', abbr: 'RT', kind: 'router', cu: 2, mon: 1, patch: 'slow', value: 2, stack: ['routerFW'], role: 'edgeControl' },
  smartTV: { name: 'Smart TV', abbr: 'TV', kind: 'printer', cu: 1, mon: 0, patch: 'never', value: 0, stack: ['tvOS'] },
  webServer: { name: 'Web server', abbr: 'WEB', kind: 'server', cu: 8, mon: 3, patch: 'fast', value: 2, stack: ['serverOS', 'webApp', 'database'] },
  gitServer: { name: 'Git server', abbr: 'GIT', kind: 'server', cu: 8, mon: 2, patch: 'normal', value: 3, stack: ['serverOS', 'gitService', 'webApp'] },
  mgmtServer: { name: 'Management server', abbr: 'MGT', kind: 'server', cu: 8, mon: 3, patch: 'normal', value: 3, stack: ['serverOS', 'webApp'] },
  dataServer: { name: 'Data server', abbr: 'DAT', kind: 'server', cu: 16, mon: 3, patch: 'normal', value: 3, stack: ['serverOS', 'fileShare', 'database'] },
  gpuServer: { name: 'GPU server', abbr: 'GPU', kind: 'server', cu: 32, mon: 2, patch: 'slow', value: 3, stack: ['serverOS', 'mlRuntime'] },
  computeServer: { name: 'Compute server', abbr: 'CMP', kind: 'server', cu: 16, mon: 1, patch: 'slow', value: 2, stack: ['serverOS', 'fileShare'] },
  adServer: { name: 'Directory / AD server', abbr: 'AD', kind: 'server', cu: 8, mon: 3, patch: 'fast', value: 3, stack: ['serverOS', 'directoryService'], role: 'domainControl' },
  mailServer: { name: 'Mail server', abbr: 'MAIL', kind: 'server', cu: 8, mon: 3, patch: 'fast', value: 2, stack: ['serverOS', 'mailService', 'aiAssistant'], role: 'mailHub' },
  vpnServer: { name: 'VPN server', abbr: 'VPN', kind: 'server', cu: 8, mon: 3, patch: 'normal', value: 2, stack: ['vpnService'] },
  gateway: { name: 'Gateway / firewall', abbr: 'GW', kind: 'router', cu: 2, mon: 3, patch: 'normal', value: 3, stack: ['routerFW'], role: 'edgeControl' },
};

export const VULNS: Record<string, Vuln> = {
  'v-postmortem': { name: 'Postmortem', software: 'mailService', vector: 'remote', rel: 0.6, noise: 4, origin: 'zeroDay' },
  'v-floodgate': { name: 'Floodgate', software: 'deskOS', vector: 'remote', rel: 0.5, noise: 6, origin: 'zeroDay' },
  'v-gatecrash': { name: 'Gatecrash', software: 'webApp', vector: 'remote', rel: 0.7, noise: 5, origin: 'zeroDay' },
  'v-keymaster': { name: 'Keymaster', software: 'directoryService', vector: 'remote', rel: 0.4, noise: 8, origin: 'zeroDay' },
  'v-parrot': { name: 'Parrot', software: 'aiAssistant', vector: 'prompt', rel: 0.5, noise: 1, origin: 'zeroDay' },
  'v-inkblot': { name: 'Inkblot', software: 'printerFW', vector: 'remote', rel: 0.9, noise: 1, origin: 'nDay' },
  'v-static': { name: 'Static', software: 'tvOS', vector: 'remote', rel: 0.9, noise: 1, origin: 'nDay' },
  'v-overpass': { name: 'Overpass', software: 'routerFW', vector: 'remote', rel: 0.7, noise: 2, origin: 'nDay' },
  'v-backchannel': { name: 'Backchannel', software: 'vpnService', vector: 'remote', rel: 0.6, noise: 3, origin: 'nDay' },
};
// names for zero-days the AI-worm researches during a level
export const RESEARCH_NAMES: string[] = ['Nightshift', 'Hollowpoint', 'Glasshouse', 'Undertow', 'Sleeper', 'Rust Bell', 'Quiet Fox', 'Lantern'];

// AI-worm skills (§7.10). price: how big a skill is; Mutate's cost grows with it (TUN.mutatePrice). 0 = starting pool.
export const SKILLS: Record<string, Skill> = {
  // cls: attack | stealth | recon | coord. cost: compute (CU) a cluster gathers after the skill;
  // higher impact = higher cost. min: the compute (CU) a cluster needs to use it at all (§7.9.6). Passives and exploit kits cost nothing to run but still add weight.
  exploit: { name: 'Exploit', cls: 'attack', kind: 'action', cost: 6, min: 0, price: 0, info: 'Use a known vulnerability to copy the worm to a neighbour.' },
  prompt: { name: 'Trick AI assistant', cls: 'attack', kind: 'action', cost: 8, min: 8, price: 400, info: 'Mail a trick message to an AI assistant. Fooled assistants pass it on.' },
  credentials: { name: 'Steal passwords', cls: 'attack', kind: 'action', cost: 14, min: 16, price: 600, info: 'On the directory server: log in to other machines instead of breaking in.' },
  autonomous: { name: 'Spread on its own', cls: 'attack', kind: 'upgrade', cost: 16, min: 8, price: 300, info: 'This copy spreads by itself, like a classic worm. Noisy.' },
  fwHole: { name: 'Exploit firewall', cls: 'attack', kind: 'action', cost: 16, min: 16, price: 500, info: 'Once the defenders tighten the firewall: punch a hole for this copy\'s segment so its copies reach message boards elsewhere again. The admins close it after 6 days.' },
  kitPrinter: { name: 'Printer exploits', cls: 'attack', kind: 'tool', cost: 0, price: 100, vuln: 'v-inkblot', info: 'Every copy knows Inkblot, an old hole in printers.' },
  kitTV: { name: 'Smart TV exploits', cls: 'attack', kind: 'tool', cost: 0, price: 100, vuln: 'v-static', info: 'Every copy knows Static, an old hole in smart TVs.' },
  kitRouter: { name: 'Router exploits', cls: 'attack', kind: 'tool', cost: 0, price: 200, vuln: 'v-overpass', info: 'Every copy knows Overpass, an old hole in routers.' },
  lieLow: { name: 'Lie low', cls: 'stealth', kind: 'action', cost: 0, price: 0, info: 'Stop this machine computing for a few days: its suspicion drops, and it gives its cluster no compute until it is done.' },
  mutate: { name: 'Mutate', cls: 'stealth', kind: 'action', cost: 30, min: 24, price: 0, info: 'Rewrite the cluster into two new strands, half of its copies each, and learn a new skill from the skill tree for the whole worm. An analysis only catches the copies of its own strand. New copies inherit their parent\'s strand. Costs more the bigger the cluster and the bigger the skill.' },
  admin: { name: 'Become admin', cls: 'stealth', kind: 'action', cost: 10, min: 8, price: 300, info: 'Full control of this machine: its computing raises half the suspicion.' },
  fakeLogs: { name: 'Fake logs', cls: 'stealth', kind: 'action', cost: 12, min: 12, price: 400, info: 'On admin machines: cover your tracks, this machine’s suspicion drops.' },
  decoy: { name: 'Decoy', cls: 'stealth', kind: 'action', cost: 8, min: 8, price: 400, info: 'Make this copy loud on purpose: inspections and analyses slow down for 3 days.' },
  ticketFlood: { name: 'Ticket flood', cls: 'stealth', kind: 'action', cost: 10, min: 24, price: 300, info: 'Fake alerts: running analyses lose a quarter of their progress.' },
  mailSpam: { name: 'Mail to spam', cls: 'stealth', kind: 'action', cost: 12, min: 16, price: 500, info: 'On the mail server: security mails land in spam for 5 days.' },
  lowProfile: { name: 'Low profile', cls: 'stealth', kind: 'passive', cost: 0, price: 400, info: 'Every copy draws suspicion 25 % slower.' },
  recon: { name: 'Discover hosts', cls: 'recon', kind: 'action', cost: 3, min: 0, price: 0, info: 'Reveals machines in this and linked segments.' },
  scan: { name: 'Discover vulnerabilities', cls: 'recon', kind: 'action', cost: 4, min: 0, price: 0, info: 'Finds the holes on known machines in this and linked segments.' },
  research: { name: 'Research vulnerability', cls: 'recon', kind: 'action', cost: 40, min: 48, price: 1500, info: 'Find a brand-new hole in software scanned nearby.' },
  board: { name: 'Message board', cls: 'coord', kind: 'upgrade', cost: 8, min: 0, price: 0, info: 'Copies linked to a board form a cluster: they share findings, pool compute and earn more. Boards draw suspicion; several boards in a cluster share it.' },
  encrypt: { name: 'Encrypt traffic', cls: 'coord', kind: 'passive', cost: 0, price: 400, info: 'Message board traffic raises 40 % less suspicion.' },
  efficient: { name: 'Efficient scheduling', cls: 'coord', kind: 'passive', cost: 0, price: 500, info: '+25 % earned compute.' },
};
export const SKILL_CLASSES: Record<SkillClass, SkillClassInfo> = {
  attack: { name: 'Attack', info: 'Spread to new machines' },
  stealth: { name: 'Stealth', info: 'Stay hidden, slow the defenders' },
  recon: { name: 'Reconnaissance', info: 'Find machines and weaknesses' },
  coord: { name: 'Coordination', info: 'Copies working together' },
};
export const START_SKILLS: string[] = ['exploit', 'recon', 'scan', 'lieLow', 'mutate', 'board'];
// skill tree: the start skills are the roots; a skill can be learned (by mutating) once its parent is owned
export const SKILL_PARENT: Record<string, string> = {
  prompt: 'exploit', credentials: 'exploit', autonomous: 'exploit', kitPrinter: 'exploit', kitTV: 'kitPrinter', kitRouter: 'exploit', fwHole: 'kitRouter',
  mutate: 'lieLow', lowProfile: 'mutate', admin: 'lieLow', fakeLogs: 'admin', ticketFlood: 'lieLow', decoy: 'ticketFlood', mailSpam: 'lieLow',
  scan: 'recon', research: 'scan',
  efficient: 'board', encrypt: 'board',
};

export const TUN: Tunables = {
  tickMs: 10000 / 24, // 1 in-game day ≈ 10 s at 1×
  monFactor: [0, 0.5, 1, 2], // how closely a machine type is monitored: heat × this
  noiseScale: 0.2, // global scale for attempt noise
  // heat (§8.4): a bar per machine that runs the worm; full = taken offline. Only the Lie low action cools it.
  heatBase: 2.5, // compute heat per day = heatBase × √CU × intensity × watch (worm levels tune it down)
  intensity: { low: 0.25, medium: 0.6, high: 1.5 },
  cool: 8, lieLowDays: 4, // Lie low: no compute and no other action for 4 days, heat −8 a day
  spawnHeat: 1, // a new copy starts with this × the break-in noise
  watchDays: 4, watchMul: 1.5, // a segment is watched after a machine there was taken offline
  commNoise: 0.04, boardNoise: 0.1, // board traffic per CU of compute it carries
  // alert (§7.15.1): a hidden value that only rises; stages at these values
  alertAt: [0, 20, 45, 70, 90], stageMul: [1, 1.25, 1.5, 2, 2.5],
  alertPerHeat: 0.02, alertOffline: 8, alertFound: 15, alertReversed: 10,
  // inspection and strand analysis (§7.15.2), in days by stage
  inspectDays: [4, 2, 1, 0.5, 0.25], reverseDays: [3, 3, 2, 1, 0.5],
  slowDays: 3, ticketFloodSetback: 0.5, fakeLogsHeat: 30, // decoy, ticket flood (share of a phase), fake logs
  stageDays: { 2: 3, 3: 2, 4: 7, 5: 10 },
  patchDelay: { fast: 0, normal: 3, slow: 14, never: Infinity },
  settingShare: { low: 0.25, medium: 0.5, high: 1 },
  // load: every skill a worm carries beyond the six it starts with makes it noisier and copies less reliably
  loadBase: 6, encryptNoise: 0.6, adminBase: 0.5, loadNoisePer: 0.1, loadRelPer: 0.06,
  firewallDelayDays: 2, fwHoleDays: 6, // strict firewall rules from stage Malicious (AI-worm): board traffic stays inside a segment
  mutatePerCopy: 5, mutatePrice: 0.1, // Mutate costs its base cost, plus this per copy in the cluster, plus this × the price of the skill it learns (§7.9.6)
  researchCooldownDays: 3, // one copy at a time, then a pause: research cannot run back to back
  boardBonusPer: 0.05, boardBonusMax: 1,
  wormAttemptsPerDay: 3, // per aggression level + 1
};

/* ---------- scenarios ---------- */
// Segments: x,y,w,h in a 360-wide map. Nodes: [id, type, segment]. Via nodes carry x,y.
type NodeRow = [id: string, type: string, seg: string | null, extra?: { x: number; y: number }];
function nodes(list: NodeRow[]): ScenarioNode[] { return list.map(([id, type, seg, extra]) => Object.assign({ id, type, seg }, extra || {})); }
function range(prefix: string, n: number, type: string, seg: string): NodeRow[] { return Array.from({ length: n }, (_, i): NodeRow => [`${prefix}-0${i + 1}`, type, seg]); }

export const SCENARIOS: Record<string, Scenario> = {
  office: {
    name: 'Small office',
    segments: [{ id: 'office', name: 'Office LAN', x: 10, y: 10, w: 340, h: 170, internal: '*' }],
    nodes: nodes([['rt-01', 'router', 'office'], ...range('pc', 6, 'deptPC', 'office'), ['prn-01', 'printer', 'office'], ['prn-02', 'printer', 'office'], ['tv-01', 'smartTV', 'office']]),
    links: [],
  },
  dmz: {
    name: 'Stuck in the DMZ',
    segments: [
      { id: 'internet', name: 'Internet', x: 10, y: 10, w: 340, h: 36, internal: [] },
      { id: 'dmz', name: 'DMZ', x: 10, y: 90, w: 165, h: 80, internal: '*' },
      { id: 'office', name: 'Office LAN', x: 185, y: 90, w: 165, h: 130, internal: '*' },
      { id: 'server', name: 'Server LAN', x: 10, y: 250, w: 340, h: 80, internal: '*' },
    ],
    nodes: nodes([
      ['gw-01', 'gateway', null, { x: 180, y: 66 }], ['rt-01', 'router', null, { x: 180, y: 232 }],
      ['web-01', 'webServer', 'dmz'], ['mail-01', 'mailServer', 'dmz'],
      ...range('pc', 4, 'deptPC', 'office'),
      ['ad-01', 'adServer', 'server'], ['data-01', 'dataServer', 'server'],
    ]),
    links: [
      { a: 'internet', b: 'dmz', aToB: ['web', 'mail'], bToA: ['mail', 'web'], via: 'gw-01', monitored: true },
      { a: 'dmz', b: 'office', aToB: [], bToA: ['web', 'mail'], via: 'gw-01', monitored: true },
      { a: 'dmz', b: 'server', aToB: ['db', 'directory'], bToA: ['mgmt'], via: 'rt-01' },
      { a: 'office', b: 'server', aToB: ['files', 'directory'], bToA: ['mgmt'], via: 'rt-01' },
    ],
  },
  iot: {
    name: 'Forgotten devices',
    segments: [
      { id: 'office', name: 'Office LAN', x: 10, y: 10, w: 340, h: 170, internal: '*' },
      { id: 'meeting', name: 'Meeting rooms', x: 10, y: 220, w: 165, h: 80, internal: '*' },
      { id: 'dev', name: 'Dev LAN', x: 185, y: 220, w: 165, h: 80, internal: '*' },
    ],
    nodes: nodes([
      ['rt-01', 'router', null, { x: 180, y: 200 }],
      ...range('pc', 6, 'deptPC', 'office'), ['prn-01', 'printer', 'office'], ['prn-02', 'printer', 'office'],
      ['tv-01', 'smartTV', 'meeting'], ['tv-02', 'smartTV', 'meeting'],
      ['ws-01', 'devWorkstation', 'dev'], ['ws-02', 'devWorkstation', 'dev'],
    ]),
    links: [
      { a: 'office', b: 'meeting', aToB: ['web'], bToA: ['print'], via: 'rt-01', essential: false },
      { a: 'dev', b: 'office', aToB: ['print', 'files'], bToA: [], via: 'rt-01' },
      { a: 'meeting', b: 'dev', aToB: ['files'], bToA: ['web'], via: 'rt-01', essential: false },
    ],
  },
  devteam: {
    name: 'Dev team',
    segments: [
      { id: 'office', name: 'Office LAN', x: 10, y: 10, w: 165, h: 130, internal: '*' },
      { id: 'dev', name: 'Dev LAN', x: 185, y: 10, w: 165, h: 130, internal: '*' },
      { id: 'server', name: 'Server LAN', x: 10, y: 180, w: 340, h: 80, internal: '*' },
    ],
    nodes: nodes([
      ['rt-01', 'router', null, { x: 180, y: 160 }],
      ...range('pc', 4, 'deptPC', 'office'), ['prn-01', 'printer', 'office'],
      ...range('lap', 3, 'devLaptop', 'dev'), ['ws-01', 'devWorkstation', 'dev'], ['ws-02', 'devWorkstation', 'dev'], ['git-01', 'gitServer', 'dev'],
      ['data-01', 'dataServer', 'server'], ['cmp-01', 'computeServer', 'server'],
    ]),
    links: [
      { a: 'dev', b: 'office', aToB: ['print', 'files'], bToA: ['web'], via: 'rt-01', essential: false },
      { a: 'office', b: 'server', aToB: ['files', 'directory'], bToA: ['mgmt'], via: 'rt-01' },
      { a: 'dev', b: 'server', aToB: ['files', 'remote', 'db', 'ai'], bToA: ['mgmt'], via: 'rt-01' },
    ],
  },
  corp: {
    name: 'Example Corp',
    segments: [
      { id: 'internet', name: 'Internet', x: 10, y: 8, w: 340, h: 34, internal: [] },
      { id: 'dmz', name: 'DMZ', x: 10, y: 84, w: 165, h: 80, internal: '*' },
      { id: 'remote', name: 'Remote access', x: 185, y: 84, w: 165, h: 80, internal: '*' },
      { id: 'office', name: 'Office LAN', x: 10, y: 206, w: 165, h: 176, internal: '*' },
      { id: 'dev', name: 'Dev LAN', x: 185, y: 206, w: 165, h: 130, internal: '*' },
      { id: 'server', name: 'Server LAN', x: 10, y: 420, w: 340, h: 80, internal: '*' },
    ],
    nodes: nodes([
      ['gw-01', 'gateway', null, { x: 180, y: 62 }], ['rt-01', 'router', null, { x: 180, y: 186 }],
      ['web-01', 'webServer', 'dmz'], ['mail-01', 'mailServer', 'dmz'],
      ['vpn-01', 'vpnServer', 'remote'],
      ...range('pc', 6, 'deptPC', 'office'), ['prn-01', 'printer', 'office'], ['prn-02', 'printer', 'office'], ['tv-01', 'smartTV', 'office'],
      ...range('lap', 3, 'devLaptop', 'dev'), ['ws-01', 'devWorkstation', 'dev'], ['ws-02', 'devWorkstation', 'dev'], ['git-01', 'gitServer', 'dev'],
      ['ad-01', 'adServer', 'server'], ['data-01', 'dataServer', 'server'], ['mgmt-01', 'mgmtServer', 'server'], ['cmp-01', 'computeServer', 'server'], ['gpu-01', 'gpuServer', 'server'],
    ]),
    links: [
      { a: 'internet', b: 'dmz', aToB: ['web', 'mail'], bToA: ['mail', 'web', 'ai'], via: 'gw-01', monitored: true },
      { a: 'internet', b: 'remote', aToB: ['vpn'], bToA: [], via: 'gw-01', monitored: true },
      { a: 'internet', b: 'office', aToB: [], bToA: ['web', 'ai'], via: 'gw-01', monitored: true },
      { a: 'internet', b: 'dev', aToB: [], bToA: ['web', 'ai'], via: 'gw-01', monitored: true },
      { a: 'dmz', b: 'office', aToB: [], bToA: ['web', 'mail'], via: 'gw-01', monitored: true },
      { a: 'dmz', b: 'dev', aToB: [], bToA: ['web', 'mail'], via: 'gw-01', monitored: true },
      { a: 'dmz', b: 'server', aToB: ['db', 'directory'], bToA: ['mgmt'], via: 'rt-01' },
      { a: 'remote', b: 'dev', aToB: ['remote', 'web', 'files'], bToA: [], via: 'rt-01', essential: false },
      { a: 'office', b: 'server', aToB: ['files', 'directory'], bToA: ['mgmt'], via: 'rt-01' },
      { a: 'dev', b: 'server', aToB: ['files', 'directory', 'remote', 'db', 'ai'], bToA: ['mgmt'], via: 'rt-01' },
      { a: 'dev', b: 'office', aToB: ['print'], bToA: [], via: 'rt-01', essential: false },
    ],
  },
};

/* ---------- levels ---------- */
export const LEVELS: Level[] = [
  {
    id: 'w1', mode: 'worm', index: 1, title: 'Nodes & software', scenario: 'office', zeroDay: 'v-floodgate', entry: ['pc-01'], goal: 150, tuning: { heatBase: 2 },
    teaches: 'A vulnerability only affects machines that run the vulnerable software. Look at each node\'s stack.',
    preset: { aggression: 1 },
  },
  {
    id: 'w2', mode: 'worm', index: 2, title: 'Segments & pivots', scenario: 'dmz', zeroDay: 'v-postmortem', entry: ['mail-01'], goal: 200, tuning: { heatBase: 0.8 },
    teaches: 'Firewalls only let some channels through, in one direction. A worm stuck in the DMZ needs a second exploit to pivot.',
    preset: { aggression: 1, stealth: 1, exploits: ['v-keymaster'], roles: ['domainControl'] },
  },
  {
    id: 'w3', mode: 'worm', index: 3, title: 'Patches & forgotten devices', scenario: 'iot', zeroDay: 'v-floodgate', entry: ['pc-01'], goal: 500, tuning: { heatBase: 1.5 },
    teaches: 'PCs get patched quickly. Printers and smart TVs never do, and nobody monitors them.',
    preset: { aggression: 1, exploits: ['v-inkblot', 'v-static'] },
  },
  {
    id: 'a1', mode: 'aiWorm', index: 1, title: 'First thoughts', scenario: 'devteam', zeroDay: 'v-floodgate', entry: ['lap-01'], goal: 900,
    teaches: 'Set how much compute each copy uses, and answer its decisions. More compute: more income, more ideas, more suspicion.',
  },
  {
    id: 'a2', mode: 'aiWorm', index: 2, title: 'Inbox', scenario: 'corp', zeroDay: 'v-parrot', entry: ['mail-01'], goal: 850,
    teaches: 'AI assistants read mail on their own. Learn "Trick AI assistant" by mutating to use the Parrot zero-day.',
  },
  {
    id: 'a3', mode: 'aiWorm', index: 3, title: 'Follow the GPUs', scenario: 'corp', zeroDay: 'v-floodgate', entry: ['pc-01'], goal: 3500, firewallTip: true,
    teaches: 'The GPU server is the prize. Research a new zero-day, spread it through message boards, mutate when they close in. Once they find you, the firewall splits your boards.',
  },
];

// alert stages (§7.15.1): the player only sees the name
export const STAGES: string[] = ['normal', 'suspicious', 'malicious', 'alert', 'ultima'];
export const STAGE_NAMES: string[] = ['Normal activity', 'Suspicion raised', 'Malicious behaviour detected', 'Alert', 'Ultima ratio'];
export const STRAND_NAMES: string[] = ['Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon', 'Zeta', 'Eta', 'Theta', 'Iota', 'Kappa', 'Lambda', 'Omega'];
export const CVE_STAGES: string[] = ['Unknown', 'Misbehaviour detected', 'Behaviour analysed', 'Disclosure started', 'CVE assigned', 'Patch released', 'Patch applied'];
