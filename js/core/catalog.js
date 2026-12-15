/* Catalog: everything shared by all levels (DESIGN.md §7.0 "Catalog" layer).
 * Plain data only, so it can later move to JSON without code changes. */
(function (root) {
  'use strict';
  const WG = root.WG || (root.WG = {});

  /* §7.2 Channels (simplified ports) */
  WG.CHANNELS = {
    web: { name: 'web', real: 'HTTP(S), ports 80/443' },
    mail: { name: 'mail', real: 'SMTP/IMAP, ports 25/143/993' },
    files: { name: 'files', real: 'SMB/NFS, ports 445/2049' },
    remote: { name: 'remote', real: 'SSH/RDP, ports 22/3389' },
    db: { name: 'db', real: 'SQL, ports 3306/5432' },
    directory: { name: 'directory', real: 'LDAP/Kerberos, ports 389/88' },
    mgmt: { name: 'mgmt', real: 'Deployment agents' },
    print: { name: 'print', real: 'IPP/RAW, ports 631/9100' },
    vpn: { name: 'vpn', real: 'IPsec/WireGuard' },
    ai: { name: 'ai', real: 'LLM inference APIs (HTTPS, shown separately for teaching)' },
  };

  /* §7.3 Software */
  WG.SOFTWARE = {
    deskOS: { name: 'Desktop OS', kind: 'os', channel: 'files', info: 'Office operating system with built-in file sharing.' },
    serverOS: { name: 'Server OS', kind: 'os', channel: 'remote', info: 'Server operating system with built-in remote login.' },
    routerFW: { name: 'Router firmware', kind: 'firmware', channel: 'web', info: 'Embedded software with an admin web panel.' },
    printerFW: { name: 'Printer firmware', kind: 'firmware', channel: 'print', info: 'Embedded software that accepts print jobs from anyone.' },
    tvOS: { name: 'Smart-TV OS', kind: 'firmware', channel: 'web', info: 'Embedded TV software with a web interface for screen sharing.' },
    aiAssistant: { name: 'AI assistant', kind: 'ai', channel: 'mail', info: 'An LLM agent that reads, triages and answers emails on its own.' },
    webApp: { name: 'Web application', kind: 'service', channel: 'web', info: 'A web app; also used for admin consoles.' },
    mailService: { name: 'Mail service', kind: 'service', channel: 'mail', info: 'Receives and relays email.' },
    gitService: { name: 'Git hosting', kind: 'service', channel: 'web', info: 'Hosts the company\'s source code.' },
    fileShare: { name: 'File share', kind: 'service', channel: 'files', info: 'Network folders for documents and data.' },
    database: { name: 'Database', kind: 'service', channel: 'db', info: 'Stores structured data for applications.' },
    directoryService: { name: 'Directory service', kind: 'service', channel: 'directory', info: 'Logins and permissions for the whole domain.' },
    mgmtAgent: { name: 'Management agent', kind: 'service', channel: 'mgmt', info: 'Installs whatever the management server sends it.' },
    vpnService: { name: 'VPN service', kind: 'service', channel: 'vpn', info: 'Lets employees connect from home.' },
    mlRuntime: { name: 'ML runtime', kind: 'service', channel: 'ai', info: 'Serves LLMs and notebooks on GPUs.' },
  };

  /* §7.4.1 Node types. cu = compute units (≈ GPU), mon = monitoring 0..3, value 0..3 */
  WG.NODE_TYPES = {
    devLaptop: { name: 'Developer laptop', category: 'client', icon: 'laptop', cu: 2, mon: 2, patch: 'normal', value: 2, stack: ['deskOS', 'aiAssistant'], info: 'Holds SSH keys and tokens; not centrally managed.' },
    devWorkstation: { name: 'Developer workstation', category: 'client', icon: 'workstation', cu: 10, mon: 2, patch: 'normal', value: 2, stack: ['deskOS', 'aiAssistant', 'mlRuntime'], info: 'A gaming-class GPU under the desk.' },
    deptPC: { name: 'Department PC', category: 'client', icon: 'pc', cu: 1, mon: 2, patch: 'fast', value: 1, stack: ['deskOS', 'mgmtAgent'], info: 'Many identical machines: a monoculture.' },
    printer: { name: 'Printer', category: 'iot', icon: 'printer', cu: 0, mon: 0, patch: 'never', value: 1, stack: ['printerFW'], info: 'Unmonitored and never patched: a quiet foothold.' },
    router: { name: 'Router', category: 'network', icon: 'router', cu: 0, mon: 1, patch: 'slow', value: 2, stack: ['routerFW'], role: 'edgeControl', info: 'Enforces the firewall rules between segments.' },
    smartTV: { name: 'Smart TV', category: 'iot', icon: 'tv', cu: 1, mon: 0, patch: 'never', value: 0, stack: ['tvOS'], info: 'Meeting-room screen that everyone forgets.' },
    webServer: { name: 'Web server', category: 'server', icon: 'web', cu: 2, mon: 3, patch: 'fast', value: 2, stack: ['serverOS', 'webApp', 'database'], info: 'Internet-facing website.' },
    gitServer: { name: 'Git server', category: 'server', icon: 'git', cu: 2, mon: 2, patch: 'normal', value: 3, stack: ['serverOS', 'gitService', 'webApp'], role: 'codeHub', info: 'All source code; developers pull from it every day.' },
    mgmtServer: { name: 'Management server', category: 'server', icon: 'mgmt', cu: 2, mon: 3, patch: 'normal', value: 3, stack: ['serverOS', 'webApp'], role: 'softwareDeploy', info: 'Pushes software to every managed PC.' },
    dataServer: { name: 'Data server', category: 'server', icon: 'data', cu: 2, mon: 3, patch: 'normal', value: 3, stack: ['serverOS', 'fileShare', 'database'], info: 'The crown jewels: customer and business data.' },
    gpuServer: { name: 'GPU server', category: 'server', icon: 'gpu', cu: 50, mon: 2, patch: 'slow', value: 3, stack: ['serverOS', 'mlRuntime'], info: 'Runs the internal LLM. The ML team avoids reboots, so patches come slowly.' },
    computeServer: { name: 'Compute server', category: 'server', icon: 'compute', cu: 8, mon: 1, patch: 'slow', value: 2, stack: ['serverOS', 'fileShare'], info: 'Batch jobs that nobody watches.' },
    adServer: { name: 'Directory / AD server', category: 'server', icon: 'ad', cu: 2, mon: 3, patch: 'fast', value: 3, stack: ['serverOS', 'directoryService'], role: 'domainControl', info: 'Holds every login: the keys to the kingdom.' },
    mailServer: { name: 'Mail server', category: 'server', icon: 'mail', cu: 2, mon: 3, patch: 'fast', value: 2, stack: ['serverOS', 'mailService', 'aiAssistant'], role: 'mailHub', info: 'Relays all mail; an AI assistant triages incoming mail.' },
    vpnServer: { name: 'VPN server', category: 'server', icon: 'vpn', cu: 1, mon: 3, patch: 'normal', value: 2, stack: ['vpnService'], info: 'Bridge from the internet into the network.' },
    gateway: { name: 'Gateway / firewall', category: 'network', icon: 'gateway', cu: 0, mon: 3, patch: 'normal', value: 3, stack: ['routerFW'], role: 'edgeControl', info: 'The internet edge.' },
  };

  /* §7.4.2 Roles */
  WG.ROLES = {
    mailHub: { name: 'Mail hub', info: 'Relays all mail. Always active, infected or not.' },
    edgeControl: { name: 'Edge control', module: 'Firewall tamper', info: 'Can add a channel to a link that this device enforces.' },
    domainControl: { name: 'Domain control', module: 'Credential module', info: 'Stolen domain logins open every client that can reach the directory: logging in instead of breaking in.' },
    softwareDeploy: { name: 'Software deployment', module: 'Deployment module', info: 'Pushes the malware to every machine with a management agent.' },
    codeHub: { name: 'Code hub', module: 'Supply-chain module', info: 'A poisoned repository infects developer machines that pull from it.' },
  };

  /* §7.6 Vulnerabilities (fictional) */
  WG.VULNS = {
    'v-postmortem': { name: 'Postmortem', software: 'mailService', vector: 'remote', rel: 0.6, noise: 4, origin: 'zeroDay', info: 'A malformed message crashes the mail service and runs code.' },
    'v-floodgate': { name: 'Floodgate', software: 'deskOS', vector: 'remote', rel: 0.5, noise: 6, origin: 'zeroDay', info: 'A flaw in desktop file sharing.' },
    'v-whisper': { name: 'Whisper', software: 'deskOS', vector: 'remote', rel: 0.25, noise: 2, origin: 'zeroDay', info: 'Another file-sharing flaw: quiet, but it rarely works.' },
    'v-gatecrash': { name: 'Gatecrash', software: 'webApp', vector: 'remote', rel: 0.7, noise: 5, origin: 'zeroDay', info: 'An injection flaw in a common web framework.' },
    'v-keymaster': { name: 'Keymaster', software: 'directoryService', vector: 'remote', rel: 0.4, noise: 8, origin: 'zeroDay', info: 'Forges tickets for the directory service.' },
    'v-spillway': { name: 'Spillway', software: 'fileShare', vector: 'remote', rel: 0.6, noise: 5, origin: 'zeroDay', info: 'A path flaw in the file-share service.' },
    'v-hotwire': { name: 'Hotwire', software: 'mlRuntime', vector: 'remote', rel: 0.5, noise: 5, origin: 'zeroDay', info: 'An unauthenticated notebook endpoint in the ML runtime.' },
    'v-parrot': { name: 'Parrot', software: 'aiAssistant', vector: 'prompt', rel: 0.5, noise: 1, origin: 'zeroDay', info: 'A self-replicating prompt: the assistant obeys it and forwards it.' },
    'v-inkblot': { name: 'Inkblot', software: 'printerFW', vector: 'remote', rel: 0.9, noise: 1, origin: 'nDay', info: 'Public printer flaw from years ago. Printers never got the patch.' },
    'v-static': { name: 'Static', software: 'tvOS', vector: 'remote', rel: 0.9, noise: 1, origin: 'nDay', info: 'Public smart-TV flaw. TVs are never updated.' },
    'v-overpass': { name: 'Overpass', software: 'routerFW', vector: 'remote', rel: 0.7, noise: 2, origin: 'nDay', info: 'Public router admin-panel bypass.' },
    'v-backchannel': { name: 'Backchannel', software: 'vpnService', vector: 'remote', rel: 0.6, noise: 3, origin: 'nDay', info: 'Public VPN flaw; patched slowly on many appliances.' },
  };
  WG.channelOf = (v) => v.channel || WG.SOFTWARE[v.software].channel;
  // names for zero-days the AI-worm researches during a level
  WG.RESEARCH_NAMES = ['Nightshift', 'Hollowpoint', 'Glasshouse', 'Undertow', 'Sleeper', 'Rust Bell', 'Quiet Fox', 'Lantern', 'Tinderbox', 'Low Tide'];

  /* §7.7 Response timeline */
  WG.STAGES = [
    { name: 'Unknown', short: 'zero-day', card: 'stage0', info: 'Nobody but the attacker knows this vulnerability.' },
    { name: 'Misbehaviour detected', short: 'detected', card: 'stage1', info: 'The security team knows this way in.' },
    { name: 'Behaviour analysed', short: 'analysed', card: 'stage2', info: 'The team understands how the exploit works.' },
    { name: 'Disclosure started', short: 'disclosure', card: 'stage3', info: 'The vendor was told in confidence and works on a fix.' },
    { name: 'CVE assigned', short: 'CVE', card: 'stage4', info: 'Advisory published. Fast-patching machines apply a workaround at once.' },
    { name: 'Patch released', short: 'patch', card: 'stage5', info: 'Machines get patched, each at its own pace. Patched machines are immune.' },
    { name: 'Patch applied', short: 'closed', card: 'stage6', info: 'Every machine that ever patches is patched. Only never-patch devices stay open.' },
  ];

  /* §7.15.3 Incident states */
  WG.STATES = ['unknown', 'weirdBehavior', 'suspicionRaised', 'found', 'highPriority', 'patched', 'contained', 'cleaned'];
  WG.STATE_INFO = {
    unknown: { name: 'Unknown', info: 'Nobody has noticed anything. The investigation meter runs at its base rate.' },
    weirdBehavior: { name: 'Weird behaviour', info: 'Helpdesk tickets: "my PC is slow". Monitoring goes up on the affected machines.' },
    suspicionRaised: { name: 'Suspicion raised', info: 'The SOC opened an incident. Analysts work leads; detected machines are isolated.' },
    found: { name: 'Found', info: 'The team knows the worm and its vulnerabilities. The Contained bar runs and cleanup starts.' },
    highPriority: { name: 'High priority', info: 'Management escalates: countermeasures, one more analyst, faster cleanup.' },
    patched: { name: 'Patches applied / worm detection', info: 'Antivirus signatures for the known variants are deployed; patch rollouts are prioritised.' },
    contained: { name: 'Contained', info: 'Every known infected machine is isolated. The round is over.' },
    cleaned: { name: 'Cleaned', info: 'Systems reimaged and services restored.' },
  };

  /* §7.15.4 Countermeasures. minState = earliest state; days = duration (null = permanent) */
  WG.COUNTERMEASURES = {
    blockAI: { name: 'AI traffic blocked', minState: 'found', days: 3, card: 'cmBlockAI', info: 'The ai channel is blocked on every link. AI tools stop working.' },
    shutHops: { name: 'Non-essential hops down', minState: 'highPriority', days: 5, card: 'cmShutHops', info: 'Links the company can live without are closed. Printing and other conveniences stop.' },
    vpnDown: { name: 'VPN down', minState: 'highPriority', days: 4, card: 'cmVpn', info: 'Remote-access links are cut. Home office is impossible.' },
    mailOffline: { name: 'Mail server offline', minState: 'highPriority', days: 3, card: 'cmMail', info: 'The mail relay stops: no mail exploits, no prompts, no syncs over mail.' },
    passwordReset: { name: 'Password reset', minState: 'highPriority', days: null, card: 'cmPassword', info: 'Stolen domain credentials stop working. Everyone has to log in again.' },
  };

  /* §7.10 Skills. price in CU (0 = starting pool); availableFrom = AI-worm level index;
   * rarity 1 = offered often; minUsedCU = thinking node must use this much; hours = task length; noise 0..3 (UI hint) */
  WG.SKILLS = {
    exploit: { name: 'Exploit', kind: 'action', price: 0, rarity: 1, hours: 6, noise: 2, info: 'Use a known vulnerability to infect a known neighbour (+20 % reliability).', teaches: 'Exploitation and lateral movement: moving from machine to machine.' },
    recon: { name: 'Recon', kind: 'action', price: 0, rarity: 2, hours: 4, noise: 1, info: 'Reveal machines in this and linked segments, with their software and the firewall rules.', teaches: 'Reconnaissance: attackers map a network before they move.' },
    lieLow: { name: 'Lie low', kind: 'action', price: 0, rarity: 2, hours: 6, noise: 0, info: '−30 suspicion on this machine.', teaches: 'Stealth: cleaning up traces and keeping quiet.' },
    board: { name: 'Promote to message board', kind: 'upgrade', price: 0, rarity: 2, hours: 8, noise: 1, info: 'Connected copies share findings and earn +5 % compute per copy. Boards draw suspicion.', teaches: 'Decentralised command and control, as in peer-to-peer botnets.' },
    autonomous: { name: 'Autonomous spreading', kind: 'upgrade', price: 30, availableFrom: 1, rarity: 2, hours: 4, noise: 2, info: 'This copy scans and exploits on its own, like a classic worm. Noisy.', teaches: 'The classic worm inside the AI-worm: automation without judgement.' },
    prompt: { name: 'Self-replicating prompt', kind: 'action', price: 40, availableFrom: 2, rarity: 1, hours: 2, noise: 1, info: 'Mail a prompt injection to an AI assistant. Infected assistants keep forwarding it.', teaches: 'Prompt injection and zero-click spreading through AI apps (Morris II).' },
    mailSpam: { name: 'Mail to spam', kind: 'action', price: 50, availableFrom: 2, requires: ['prompt'], rarity: 2, hours: 4, noise: 3, info: 'On the mail server: for 5 days alerts and advisories land in spam. Very noisy.', teaches: 'Abusing mail infrastructure; why alert channels matter.' },
    decoy: { name: 'Decoy', kind: 'action', price: 40, availableFrom: 2, rarity: 3, hours: 2, noise: 3, info: 'Make this machine loud on purpose: ties up one analyst for 3 days.', teaches: 'Distraction: security teams have limited staff.' },
    ticketFlood: { name: 'Ticket flood', kind: 'action', price: 30, availableFrom: 2, requires: ['decoy'], rarity: 3, hours: 4, noise: 2, info: 'Fake alerts: the defenders lose 5 %; +10 suspicion on every board-connected copy.', teaches: 'Alert fatigue: too many alerts hide the real ones.' },
    lowProfile: { name: 'Low profile', kind: 'passive', price: 40, availableFrom: 1, info: '−25 % noise everywhere.', teaches: 'Stealth by design: throttled, blended-in traffic.' },
    efficient: { name: 'Efficient scheduling', kind: 'passive', price: 50, availableFrom: 2, info: '+25 % earned compute.', teaches: 'Resource abuse, as in cryptomining.' },
    kitPrinter: { name: 'Exploit kit: printers', kind: 'tool', price: 10, availableFrom: 1, vuln: 'v-inkblot', info: 'Every copy knows Inkblot (n-day, printers).', teaches: 'Old vulnerabilities are cheap and still work on unpatched devices.' },
    kitTV: { name: 'Exploit kit: smart TVs', kind: 'tool', price: 10, availableFrom: 1, vuln: 'v-static', info: 'Every copy knows Static (n-day, smart TVs).', teaches: 'Old vulnerabilities are cheap and still work on unpatched devices.' },
    research: { name: 'Research vulnerability', kind: 'action', price: 150, availableFrom: 3, rarity: 2, minUsedCU: 10, hours: 12, noise: 1, info: 'Find a new zero-day in software seen nearby. Only this copy knows it. Contained −10 % once Found.', teaches: 'AI-assisted vulnerability discovery, and why GPUs matter.' },
    credentials: { name: 'Steal credentials', kind: 'action', price: 60, availableFrom: 3, rarity: 1, hours: 8, noise: 2, info: 'On the AD server: log in to clients instead of breaking in.', teaches: 'Why AD is the "keys to the kingdom".' },
    poisonRepo: { name: 'Poison repository', kind: 'action', price: 80, availableFrom: 3, rarity: 1, hours: 12, noise: 1, info: 'On the git server: developer machines that pull get infected over time.', teaches: 'Supply-chain attacks.' },
    kitRouter: { name: 'Exploit kit: routers', kind: 'tool', price: 20, availableFrom: 3, vuln: 'v-overpass', info: 'Every copy knows Overpass (n-day, routers).', teaches: 'Network devices are computers too, and rarely patched.' },
    recode: { name: 'Re-code', kind: 'action', price: 60, availableFrom: 4, rarity: 1, minUsedCU: 20, hours: 12, noise: 1, info: 'Once Found: rewrite this copy and every board-connected copy into a new variant. Contained −20 % (in proportion).', teaches: 'Signatures vs. polymorphic code; the cost of adaptation.' },
    hijackDeploy: { name: 'Hijack deployment', kind: 'action', price: 60, availableFrom: 4, rarity: 1, hours: 8, noise: 2, info: 'On the management server: push the worm to every managed PC.', teaches: 'Abusing legitimate admin tools.' },
    kitVPN: { name: 'Exploit kit: VPN', kind: 'tool', price: 20, availableFrom: 4, vuln: 'v-backchannel', info: 'Every copy knows Backchannel (n-day, VPN).', teaches: 'Internet-facing appliances are prime targets.' },
    computeLink: { name: 'Compute link', kind: 'upgrade', price: 60, availableFrom: 5, rarity: 2, hours: 4, noise: 1, info: 'Lend this machine\'s compute to a stronger infected neighbour.', teaches: 'Distributed computing: many small devices add up.' },
    openFirewall: { name: 'Open firewall', kind: 'action', price: 50, availableFrom: 5, requires: ['kitRouter'], rarity: 1, minUsedCU: 2, hours: 6, noise: 2, info: 'On a router or gateway: add one channel to a link it enforces.', teaches: 'Whoever controls the router controls the rules.' },
  };
  WG.START_SKILLS = ['exploit', 'recon', 'lieLow', 'board'];
  WG.RARITY_WEIGHT = { 1: 3, 2: 2, 3: 1 };
  WG.SETTINGS = ['off', 'low', 'medium', 'high'];

  /* §11.1 Tunables. A level can override any of them with `tuning`. */
  WG.TUN = {
    tickMs: 10000 / 24, // 1 in-game day ≈ 10 s at 1×
    monFactor: [0, 0.5, 1, 2],
    noiseScale: 0.3, // global scale on attempt noise (balancing)
    aggressionNoise: 0.5, // noise × (1 + this × aggression)
    decayPerDay: 5, offDecayMul: 3,
    computeNoise: 0.2, // × used CU × monitoringFactor per day
    weirdHeat: 50,
    stageDays: { 1: 3, 2: 3, 3: 2, 4: 7, 5: 10 }, // 1 = after first use, for vulnerabilities first used after Found
    stagePressurePerDetected: 0.05, stagePressurePerV3: 0.1, stagePressureMax: 0.5,
    patchDelay: { fast: 0, normal: 3, slow: 14, never: Infinity }, patchJitter: 0.5,
    cleanupPerDay: 2, isolateHours: 4, analysts: 3,
    investigationBase: 2, investigationPerDetect: 5, investigationPerDetectV3: 10,
    containedBase: 3, containedPerKnown: 0.5, containedPerCM: 1,
    thresholds: { weird: 25, suspicion: 50, highPriority: 30, patched: 60 },
    recodeDrop: 20, recodeCooldownDays: 4, newCveDrop: 10, ticketFloodDrop: 5,
    decoyDays: 3, spamDays: 5, spamPatchDelayDays: 3,
    // worm
    wormAttemptsPerDay: 2, // × (1 + aggression) × (1 − stealthSlowdown × stealth)
    stealthSlowdown: 0.15,
    roleCredentialsPerDay: 2, credentialRel: 0.5, deployRel: 0.5, supplyChainRel: 0.2,
    // AI-worm
    settingShare: { off: 0, low: 0.25, medium: 0.5, high: 1 },
    thinkThreshold: 6, minDecisionGapDays: 1, decisionSeconds: 30, optionsPerDecision: 3,
    aiBonus: 0.2, autonomousAttemptsPerDay: 3,
    boardBase: 2, boardPerItem: 1, boardPerSyncer: 1, boardFoundMul: 2, boardNoiseScale: 0.5,
    boardBonusPer: 0.05, boardBonusMax: 1,
    linkNoise: 0.05,
  };
})(typeof window !== 'undefined' ? window : globalThis);
