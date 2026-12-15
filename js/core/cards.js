/* Info cards (§10.2): short, plain-language cards shown the first time something happens,
 * then collected in the glossary. Bodies stay under 60 words. */
(function (root) {
  'use strict';
  const WG = root.WG;

  WG.CARDS = {
    // modes
    wormIntro: { title: 'What is a worm?', body: 'A worm is a program that copies itself from machine to machine on its own, by exploiting vulnerabilities in machines it can reach. Nobody has to click anything. Its behaviour is fixed when it is built: once released, it cannot change its mind.' },
    aiIntro: { title: 'What is an AI-worm?', body: 'An AI-worm carries a language model in every copy. Each copy can look around, choose targets, hide and even find new vulnerabilities. You play these LLMs. Thinking needs computing power, and every copy thinks for itself: what one copy learns must travel to the others.' },
    zeroDay: { title: 'Vulnerabilities and zero-days', body: 'A vulnerability is a flaw in software that lets an attacker do something it should not allow. A zero-day is one that nobody else knows about yet: the vendor has had zero days to fix it. It works until defenders notice and a patch arrives.' },
    nDay: { title: 'N-days', body: 'An n-day is a vulnerability that is already public, with a patch. Most machines are patched against it, but devices that never get updates, such as printers and smart TVs, stay vulnerable for years. That makes old exploits cheap and still useful.' },
    // spreading
    exploitRemote: { title: 'Exploits', body: 'An exploit sends crafted input to a vulnerable service over the network and makes it run the attacker\'s code. It only works if the target runs the vulnerable software, has not been patched, and the firewall lets the connection through.' },
    exploitPrompt: { title: 'Prompt injection', body: 'AI assistants read untrusted content such as email and act on it. A hidden instruction in a mail can make the assistant obey the attacker and forward the same instruction to others: a self-replicating prompt. No click needed. Researchers showed this with Morris II in 2024.' },
    blindScan: { title: 'Blind scanning is noisy', body: 'A classic worm does not know what software a machine runs. It just tries. Most attempts hit machines that are not vulnerable, and every attempt leaves traces in logs. That is why worms are often caught by the noise they make.' },
    firewall: { title: 'Firewalls and segmentation', body: 'Networks are split into segments. Between them, firewall rules say which channels (ports) may pass, and in which direction a connection may be opened. Replies are always allowed. A blocked attempt is not just wasted: an intrusion detection system may log it.' },
    noTransit: { title: 'No transit: pivots', body: 'A machine can only reach its own segment and segments directly linked to it. To go further, the malware must first infect a machine in between and continue from there. Attackers call that a pivot; defenders call it lateral movement.' },
    iot: { title: 'Nobody watches the printer', body: 'Printers, smart TVs and other embedded devices are rarely monitored and almost never patched. Many cannot be updated at all. Malware can hide there for years and use them as stepping stones into the rest of the network.' },
    compute: { title: 'Why attackers want compute', body: 'Infected machines give the attacker computing power: for cryptomining, for cracking passwords, or to run AI models. GPU servers are the jackpot. But a machine working at full load is slow and hot, and someone may notice.' },
    persistence: { title: 'Patching is not cleaning', body: 'A patch closes the door, but malware already inside stays. Only the reboot that comes with many patches can wipe malware that does not survive restarts. Malware with persistence reinstalls itself after the reboot and keeps running on a patched machine.' },
    // detection and response
    detect: { title: 'Detected', body: 'Every action makes noise in logs. Monitoring (EDR, log analysis) turns noise into alerts: the better a machine is monitored, the faster. A detected machine gives the security team a lead, and it will soon be isolated from the network.' },
    weird: { title: 'Weird behaviour', body: 'Users report slow machines and odd traffic. The security team starts to look closer. Its investigation never stops: even a perfectly quiet worm is found eventually, by routine audits and pentests. Stealth buys time, not immunity.' },
    suspicion: { title: 'Incident opened', body: 'The security operations centre (SOC) opened an incident. Analysts follow leads, and every detected machine is isolated: unplugged from the network so it can neither spread nor be reached.' },
    found: { title: 'Found!', body: 'The security team knows the worm and the vulnerabilities it used. Each vulnerability goes to its vendor: analysis, disclosure, CVE, patch. The Contained bar now fills; when it is full, the round ends. Isolated machines get reimaged.' },
    highPriority: { title: 'High priority', body: 'Management escalates. The team gets more people and may take drastic steps: shutting down links, the VPN or the mail server. Such countermeasures hurt the company too, so most are temporary. Waiting one out can be a strategy.' },
    patchedState: { title: 'Antivirus signatures', body: 'Analysts turned the worm\'s code into signatures for antivirus scanners. Machines running a known variant now raise alarms faster. Patch rollouts are prioritised.' },
    contained: { title: 'Contained', body: 'The defenders isolated every machine they know is infected and quarantined segments. Afterwards the IT team reimages machines and restores services. In real incidents this takes weeks.' },
    // timeline stages
    stage0: { title: 'Zero-day in use', body: 'The moment malware uses a vulnerability, a clock starts. Nobody knows about it yet, but every use leaves traces that the defenders can later follow back.' },
    stage1: { title: 'Misbehaviour detected', body: 'Monitoring flagged strange behaviour and analysts tied it to this vulnerability. They know this way in, but not yet how it works.' },
    stage2: { title: 'Malware analysis', body: 'Analysts take the malware apart in a lab to understand exactly how the exploit works and which software is affected.' },
    stage3: { title: 'Responsible disclosure', body: 'The defenders report the flaw to the software vendor in confidence. Details stay under embargo until a fix is ready, so that other attackers cannot copy it.' },
    stage4: { title: 'The CVE system', body: 'The flaw gets a public ID (here CVE-GAME-…) and an advisory. Well-run machines apply a workaround at once. Everyone can now look up whether they are affected.' },
    stage5: { title: 'Patch management', body: 'The vendor released a patch. Each machine is patched at its own pace: some at once, some after testing, some after weeks. Patched machines cannot be infected through this vulnerability again.' },
    stage6: { title: 'Why IoT stays vulnerable', body: 'Rollout is complete: every machine that ever patches is patched. Devices that never patch, such as printers and smart TVs, stay vulnerable forever. That is why n-days still work years later.' },
    // roles
    roleAD: { title: 'Keys to the kingdom', body: 'The directory (AD) server knows every login. An attacker who controls it does not need exploits: they simply log in to other machines with valid credentials. That is why AD servers are the top target in real attacks.' },
    roleMgmt: { title: 'Abusing admin tools', body: 'The management server installs software on every managed PC. If attackers control it, the company\'s own tool distributes the malware, trusted and signed.' },
    roleGit: { title: 'Supply-chain attacks', body: 'Developers pull code from the git server every day and run it. Poison the repository and the malware reaches every developer machine, through a channel everyone trusts.' },
    roleEdge: { title: 'Routers are computers too', body: 'Routers and firewalls enforce the rules between segments. Whoever controls one can change those rules. They are rarely monitored and slowly patched.' },
    // AI-worm
    decision: { title: 'You are the LLM', body: 'A copy of the worm had an idea and asks its model what to do. AI agents choose between actions much like this. Pick one within 30 seconds, or the model picks on its own. The game keeps running while you think.' },
    timeout: { title: 'Acting without oversight', body: 'Nobody answered, so the LLM chose on its own. Autonomous AI agents act without a human in the loop, for better or worse. In a real attack nobody would be watching at all.' },
    board: { title: 'Message boards', body: 'Decentralised malware has no single control server. Copies leave findings on message boards (dead drops) that other copies read. Connected copies coordinate and earn more. But traffic and stored data are visible: a rich board is a conspicuous board.' },
    recode: { title: 'Polymorphic code', body: 'The worm rewrote its own code. Antivirus signatures no longer match the new variant. It buys time, but it needs a strong machine to think it up, only reaches connected copies, and it cannot undo a patch.' },
    research: { title: 'AI finds vulnerabilities', body: 'Language models can help find new vulnerabilities in code. A new zero-day opens new paths, and the defenders have to start over. But only the copy that found it knows it, until a message board spreads the word.' },
    decoy: { title: 'Limited staff', body: 'Security teams have only a few analysts. A deliberately loud decoy makes one of them chase the wrong machine for days, at the cost of losing that machine.' },
    tickets: { title: 'Alert fatigue', body: 'Security teams drown in alerts. A flood of fake ones hides the real ones, at least for a while. Tuning alerts is one of the hardest jobs in a SOC.' },
    spam: { title: 'Alert channels matter', body: 'Security alerts and vendor advisories arrive by mail. An attacker who controls the mail server can send them to spam, and nobody notices that the warnings stopped.' },
    computeLink: { title: 'Distributed computing', body: 'Many small devices together make one capable machine. Botnets pool thousands of weak devices for big tasks. Here a copy lends its compute to another copy, which can then think bigger.' },
    // countermeasures
    cmBlockAI: { title: 'Blocking AI traffic', body: 'The defenders block AI API traffic at the gateway and the core router. Every AI tool in the company stops working, but so does anything the worm does over that channel.' },
    cmShutHops: { title: 'Shutting non-essential links', body: 'The company closes links it can live without for a few days, such as printing between departments. It slows the worm, and annoys everyone.' },
    cmVpn: { title: 'VPN down', body: 'The VPN is taken down to cut a possible way in or out. Nobody can work from home until it comes back.' },
    cmMail: { title: 'Mail server offline', body: 'Taking the mail server offline stops anything that travels by mail, including self-replicating prompts. The company is unreachable by mail meanwhile.' },
    cmPassword: { title: 'Password reset', body: 'Every account must set a new password. Stolen credentials become worthless overnight.' },
  };

  /* Glossary terms (Menu → How to play) */
  WG.GLOSSARY = [
    ['Worm', 'Malware that copies itself to other machines on its own, without human help.'],
    ['AI-worm', 'A worm with a language model in every copy, so it can decide and adapt.'],
    ['Vulnerability', 'A flaw in software that lets an attacker do something it should not allow.'],
    ['Exploit', 'Input crafted to use a vulnerability, e.g. to run code on another machine.'],
    ['Zero-day', 'A vulnerability that nobody but the attacker knows yet.'],
    ['N-day', 'A public vulnerability with a patch; unpatched devices stay open.'],
    ['CVE', 'The public ID of a vulnerability. In this game: CVE-GAME-…'],
    ['Patch', 'A software update that fixes a vulnerability.'],
    ['Prompt injection', 'Hidden instructions in content that an AI assistant reads and obeys.'],
    ['Segment', 'A part of the network (LAN). Machines in it can usually reach each other.'],
    ['Firewall rule', 'Which channels may pass between two segments, and who may open the connection.'],
    ['Channel', 'A simplified port: web, mail, files, remote, db, directory, mgmt, print, vpn, ai.'],
    ['Pivot', 'Using an infected machine to reach segments that were out of reach before.'],
    ['Monitoring / EDR', 'Logging and detection software that turns noise into alerts.'],
    ['SOC', 'Security operations centre: the team that watches alerts and responds.'],
    ['Signature', 'A pattern that antivirus software uses to recognise known malware.'],
    ['Polymorphic code', 'Malware that rewrites itself so signatures no longer match.'],
    ['Message board', 'A dead drop where copies of decentralised malware share findings.'],
    ['Compute (CU)', 'Computing power, roughly GPU capacity. 1 CU ≈ an office PC.'],
    ['Supply-chain attack', 'Attacking trusted software sources to reach everyone who uses them.'],
  ];

  /* Mode comparison (§5) for Menu → Modes */
  WG.MODE_TABLE = [
    ['Role', 'Tutorial: one network concept per level', 'Campaign with progression'],
    ['Levels', 'All open; goal reached = played', 'Sequential; goal reached = next level'],
    ['Spreads', 'Automatically, blindly', 'By the decisions of its LLMs'],
    ['Behaviour', 'Fixed when built', 'Adapts per infected machine'],
    ['Knows the network?', 'No, it scans blindly', 'Partly: what its copies have seen'],
    ['Reacts to defence?', 'No', 'Re-codes, lies low, researches'],
    ['You are', 'The designer: build, release, watch', 'The LLMs of all its copies'],
    ['Compute', 'Measure of success', 'Currency for skills'],
    ['Real world', 'Morris worm (1988), Code Red, Slammer, WannaCry', 'Morris II (2024, research prototype)'],
  ];
})(typeof window !== 'undefined' ? window : globalThis);
