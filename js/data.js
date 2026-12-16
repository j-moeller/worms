/* Static game data: catalog, scenarios, levels, tunables (DESIGN.md §7, §9, §11). */
(function (root) {
  const WG = root.WG || (root.WG = {});

  WG.CHANNELS = ['web', 'mail', 'files', 'remote', 'db', 'directory', 'mgmt', 'print', 'vpn', 'ai'];

  WG.SOFTWARE = {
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
  WG.KINDS = {
    printer: { name: 'Printer / IoT', icon: 'printer', cu: 1 },
    router: { name: 'Router', icon: 'router', cu: 2 },
    laptop: { name: 'Laptop / PC', icon: 'laptop', cu: 4 },
    server: { name: 'Server', icon: 'database', cu: 8 },
  };
  // kind, cu, monitoring 0..3, patch cadence, value 0..3, default stack, short label
  WG.NODE_TYPES = {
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

  WG.VULNS = {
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
  WG.RESEARCH_NAMES = ['Nightshift', 'Hollowpoint', 'Glasshouse', 'Undertow', 'Sleeper', 'Rust Bell', 'Quiet Fox', 'Lantern'];

  // AI-worm skills (§7.10). price in ⚡ compute; 0 = starting pool.
  WG.SKILLS = {
    // cls: attack | stealth | recon | coord. cost: compute (CU) a copy gathers to carry the skill out;
    // higher impact = higher cost. Passives and exploit kits cost nothing to run but still add weight.
    exploit: { name: 'Exploit', cls: 'attack', kind: 'action', cost: 6, price: 0, info: 'Use a known vulnerability to copy the worm to a neighbour.' },
    prompt: { name: 'Trick AI assistant', cls: 'attack', kind: 'action', cost: 8, price: 400, info: 'Mail a trick message to an AI assistant. Fooled assistants pass it on.' },
    credentials: { name: 'Steal passwords', cls: 'attack', kind: 'action', cost: 14, price: 600, info: 'On the directory server: log in to other machines instead of breaking in.' },
    autonomous: { name: 'Spread on its own', cls: 'attack', kind: 'upgrade', cost: 16, price: 300, info: 'This copy spreads by itself, like a classic worm. Noisy.' },
    fwHole: { name: 'Exploit firewall', cls: 'attack', kind: 'action', cost: 16, price: 500, info: 'Once the defenders tighten the firewall: punch a hole for this copy\'s segment so its copies reach message boards elsewhere again. The admins close it after 6 days.' },
    kitPrinter: { name: 'Printer exploits', cls: 'attack', kind: 'tool', cost: 0, price: 100, vuln: 'v-inkblot', info: 'Every copy knows Inkblot, an old hole in printers.' },
    kitTV: { name: 'Smart TV exploits', cls: 'attack', kind: 'tool', cost: 0, price: 100, vuln: 'v-static', info: 'Every copy knows Static, an old hole in smart TVs.' },
    kitRouter: { name: 'Router exploits', cls: 'attack', kind: 'tool', cost: 0, price: 200, vuln: 'v-overpass', info: 'Every copy knows Overpass, an old hole in routers.' },
    lieLow: { name: 'Lie low', cls: 'stealth', kind: 'action', cost: 3, price: 0, info: 'Wipe recent traces: this copy\'s suspicion drops.' },
    admin: { name: 'Become admin', cls: 'stealth', kind: 'action', cost: 10, price: 300, info: 'Full control of this machine: its computing draws half the suspicion.' },
    fakeLogs: { name: 'Fake logs', cls: 'stealth', kind: 'action', cost: 12, price: 400, info: 'On admin machines: cover your tracks, the detection bar drops.' },
    decoy: { name: 'Decoy', cls: 'stealth', kind: 'action', cost: 8, price: 400, info: 'Make this copy loud on purpose to tie up an analyst for 3 days.' },
    ticketFlood: { name: 'Ticket flood', cls: 'stealth', kind: 'action', cost: 10, price: 300, info: 'Fake alerts: the defenders lose 5 % progress.' },
    mailSpam: { name: 'Mail to spam', cls: 'stealth', kind: 'action', cost: 12, price: 500, info: 'On the mail server: security mails land in spam for 5 days.' },
    recode: { name: 'Mutate', cls: 'stealth', kind: 'action', cost: 24, price: 600, info: 'Once found: change the worm so virus scanners miss it again; the containment bar drops. Boards pool compute for it.' },
    lowProfile: { name: 'Low profile', cls: 'stealth', kind: 'passive', cost: 0, price: 400, info: 'Every copy draws 25 % less suspicion.' },
    recon: { name: 'Discover hosts', cls: 'recon', kind: 'action', cost: 3, price: 0, info: 'Reveals machines in this and linked segments.' },
    scan: { name: 'Discover vulnerabilities', cls: 'recon', kind: 'action', cost: 4, price: 0, info: 'Finds the holes on known machines in this and linked segments.' },
    research: { name: 'Research vulnerability', cls: 'recon', kind: 'action', cost: 40, price: 1500, info: 'Find a brand-new hole in software scanned nearby. Boards pool compute for it.' },
    board: { name: 'Message board', cls: 'coord', kind: 'upgrade', cost: 8, price: 0, info: 'Connected copies share findings, pool compute and earn more. Boards draw suspicion.' },
    encrypt: { name: 'Encrypt traffic', cls: 'coord', kind: 'passive', cost: 0, price: 400, info: 'Message board traffic draws 40 % less suspicion.' },
    efficient: { name: 'Efficient scheduling', cls: 'coord', kind: 'passive', cost: 0, price: 500, info: '+25 % earned compute.' },
  };
  WG.SKILL_CLASSES = {
    attack: { name: 'Attack', info: 'Spread to new machines' },
    stealth: { name: 'Stealth', info: 'Stay hidden, slow the defenders' },
    recon: { name: 'Reconnaissance', info: 'Find machines and weaknesses' },
    coord: { name: 'Coordination', info: 'Copies working together' },
  };
  WG.START_SKILLS = ['exploit', 'recon', 'scan', 'lieLow', 'board'];
  // skill tree: the start skills are the roots; a skill can be bought once its parent is owned
  WG.SKILL_PARENT = {
    prompt: 'exploit', credentials: 'exploit', autonomous: 'exploit', kitPrinter: 'exploit', kitTV: 'kitPrinter', kitRouter: 'exploit', fwHole: 'kitRouter',
    lowProfile: 'lieLow', recode: 'lowProfile', admin: 'lieLow', fakeLogs: 'admin', ticketFlood: 'lieLow', decoy: 'ticketFlood', mailSpam: 'lieLow',
    scan: 'recon', research: 'scan',
    efficient: 'board', encrypt: 'board',
  };

  WG.TUN = {
    tickMs: 10000 / 24, // 1 in-game day ≈ 10 s at 1×
    monFactor: [0, 0.5, 1, 2],
    noiseScale: 0.2, // global scale for attempt noise
    activityFade: 0.25, // share of a machine's activity suspicion that fades per day (stops once the worm is found)
    computeBase: 1.2, // base suspicion (%) per CU in use, × monitoring: computing is visible (CPU/GPU load)
    // detection: a daily check per machine; suspicion = chance to be noticed (no base rate: quiet worms stay hidden)
    noticeGain: 6, watchDays: 3, investigationPerDetect: 5, investigationPerDetectV3: 10,
    commNoise: 0.04, boardNoise: 0.1, // board traffic per CU of compute it carries
    containedBase: 3, containedPerKnown: 0.5, containedPerCM: 1,
    recodeDrop: 20, newCveDrop: 10, ticketFloodDrop: 5,
    stageDays: { 2: 3, 3: 2, 4: 7, 5: 10 },
    patchDelay: { fast: 0, normal: 3, slow: 14, never: Infinity },
    cleanupPerDay: 2,
    settingShare: { off: 0, low: 0.25, medium: 0.5, high: 1 },
    // load: every skill a worm carries beyond the five it starts with makes it noisier and copies less reliably
    loadBase: 5, fakeLogsDrop: 8, encryptNoise: 0.6, adminBase: 0.5, loadNoisePer: 0.1, loadRelPer: 0.06,
    firewallDelayDays: 2, fwHoleDays: 6, // strict firewall rules after Found (AI-worm): board traffic stays inside a segment
    recodeCooldownDays: 5, researchCooldownDays: 3, // one copy at a time, then a pause: pooled skills cannot run back to back
    boardBonusPer: 0.05, boardBonusMax: 1,
    containedRampPerDay: 0.15, // defenders escalate over time
    wormAttemptsPerDay: 3, // per aggression level + 1
  };

  /* ---------- scenarios ---------- */
  // Segments: x,y,w,h in a 360-wide map. Nodes: [id, type, segment]. Via nodes carry x,y.
  function nodes(list) { return list.map(([id, type, seg, extra]) => Object.assign({ id, type, seg }, extra || {})); }
  function range(prefix, n, type, seg) { return Array.from({ length: n }, (_, i) => [`${prefix}-0${i + 1}`, type, seg]); }

  WG.SCENARIOS = {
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
  WG.LEVELS = [
    {
      id: 'w1', mode: 'worm', index: 1, title: 'Nodes & software', scenario: 'office', zeroDay: 'v-floodgate', entry: ['pc-01'], goal: 150,
      teaches: 'A vulnerability only affects machines that run the vulnerable software. Look at each node\'s stack.',
      preset: { aggression: 1 },
    },
    {
      id: 'w2', mode: 'worm', index: 2, title: 'Segments & pivots', scenario: 'dmz', zeroDay: 'v-postmortem', entry: ['mail-01'], goal: 250,
      teaches: 'Firewalls only let some channels through, in one direction. A worm stuck in the DMZ needs a second exploit to pivot.',
      preset: { aggression: 1, stealth: 1, exploits: ['v-keymaster'], roles: ['domainControl'] },
    },
    {
      id: 'w3', mode: 'worm', index: 3, title: 'Patches & forgotten devices', scenario: 'iot', zeroDay: 'v-floodgate', entry: ['pc-01'], goal: 1100,
      teaches: 'PCs get patched quickly. Printers and smart TVs never do, and nobody monitors them.',
      preset: { aggression: 1, exploits: ['v-inkblot', 'v-static'] },
    },
    {
      id: 'a1', mode: 'aiWorm', index: 1, title: 'First thoughts', scenario: 'devteam', zeroDay: 'v-floodgate', entry: ['lap-01'], goal: 900,
      teaches: 'Set how much compute each copy uses, and answer its decisions. More compute: more income, more ideas, more noise.',
    },
    {
      id: 'a2', mode: 'aiWorm', index: 2, title: 'Inbox', scenario: 'corp', zeroDay: 'v-parrot', entry: ['mail-01'], goal: 850,
      teaches: 'AI assistants read mail on their own. Buy "Self-replicating prompt" on the Skills screen to use the Parrot zero-day.',
    },
    {
      id: 'a3', mode: 'aiWorm', index: 3, title: 'Follow the GPUs', scenario: 'corp', zeroDay: 'v-floodgate', entry: ['pc-01'], goal: 3500, firewallTip: true,
      teaches: 'The GPU server is the prize. Research a new zero-day, spread it through message boards, re-code when they close in. Once they find you, the firewall splits your boards.',
    },
  ];

  WG.STATES = ['unknown', 'weirdBehavior', 'suspicionRaised', 'found', 'highPriority', 'patched', 'contained'];
  WG.STATE_NAMES = {
    unknown: 'Unknown', weirdBehavior: 'Weird behaviour', suspicionRaised: 'Suspicion raised', found: 'Found',
    highPriority: 'High priority', patched: 'Patches applied / worm detection', contained: 'Contained',
  };
  WG.CVE_STAGES = ['Unknown', 'Misbehaviour detected', 'Behaviour analysed', 'Disclosure started', 'CVE assigned', 'Patch released', 'Patch applied'];
})(typeof window !== 'undefined' ? window : globalThis);
