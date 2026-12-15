/* Level definitions (§7.12). Worm levels: one network concept each (draft designs, §7.12.1).
 * AI-worm levels: the campaign arc (§7.12.2). Goals are balanced with tools/balance.js. */
(function (root) {
  'use strict';
  const WG = root.WG;

  const FULL = { aggression: true, stealth: true, strategy: true };

  WG.LEVELS = [
    /* ---------------- Worm tutorial ---------------- */
    {
      id: 'w01', mode: 'worm', index: 1, title: 'Nodes & software', concept: 'Software stacks',
      scenario: 'w-office', zeroDay: 'v-floodgate', entryPoints: ['pc-01'], computeGoal: 40,
      teaches: 'A vulnerability only affects machines that run the vulnerable software. Tap any machine to see its software stack.',
      briefing: 'A small office. You found a flaw in the desktop OS. Your worm is already built: release it and watch which machines it can reach.',
      hint: 'Only the PCs run the Desktop OS. Printers, the TV and the intranet server are immune to Floodgate.',
      build: { fixed: { exploits: [], aggression: 1, stealth: 0, strategy: 'random', persistence: false, roles: [] } },
    },
    {
      id: 'w02', mode: 'worm', index: 2, title: 'Vulnerabilities & exploits', concept: 'Reliability and noise',
      scenario: 'w-design', zeroDay: 'v-whisper', entryPoints: ['pc-01'], computeGoal: 150,
      teaches: 'Exploits do not always work. A failed attempt is not free: it still makes noise. Reliable exploits spread fast, quiet ones survive longer.',
      briefing: 'A design studio with two powerful CAD workstations. Your zero-day Whisper is quiet but unreliable. You can also pack the louder Floodgate.',
      hint: 'Whisper alone is slow. Floodgate spreads faster; balance its noise with stealth.',
      build: { budget: 6, zeroDays: ['v-floodgate'], nDays: [], roles: [], persistence: false, ...FULL },
    },
    {
      id: 'w03', mode: 'worm', index: 3, title: 'Segments', concept: 'Segments and pivots',
      scenario: 'w-pivot', zeroDay: 'v-floodgate', entryPoints: ['pc-01'], computeGoal: 250,
      teaches: 'There is no transit: a machine only reaches its own segment and directly linked ones. To go further, infect a machine in between and pivot.',
      briefing: 'The compute servers sit in the server room. The office has no link to it, but the dev floor does.',
      hint: 'The servers run a file share, not the Desktop OS: pack Spillway. The worm reaches them only through a dev laptop.',
      build: { budget: 6, zeroDays: ['v-spillway'], nDays: [], roles: [], persistence: false, ...FULL },
    },
    {
      id: 'w04', mode: 'worm', index: 4, title: 'Firewall directions', concept: 'Who may initiate',
      scenario: 'w-direction', zeroDay: 'v-floodgate', entryPoints: ['pc-01', 'lap-01'], computeGoal: 300,
      teaches: 'A firewall rule has a direction: it says who may open a connection. Replies are always allowed, but the other side cannot start one.',
      briefing: 'Developers may connect to the office (files, printing). The office may not connect to the developers. Choose patient zero wisely.',
      hint: 'Start on the developer laptop: from the Dev LAN the worm may open connections to the office, not the other way round.',
      build: { fixed: { exploits: [], aggression: 1, stealth: 0, strategy: 'random', persistence: false, roles: [] } },
    },
    {
      id: 'w05', mode: 'worm', index: 5, title: 'Channels', concept: 'Ports and services',
      scenario: 'w-channels', zeroDay: 'v-floodgate', entryPoints: ['pc-01'], computeGoal: 250,
      teaches: 'Firewalls let only certain channels (ports) through. An exploit is only useful if its channel is allowed on the way to its target.',
      briefing: 'The server room only accepts directory traffic (logins) from the office. Tap the link to see its rules, then pick your exploits.',
      hint: 'Only directory traffic crosses: Keymaster reaches the AD server. From there, Spillway works inside the server room.',
      build: { budget: 10, zeroDays: ['v-keymaster', 'v-spillway', 'v-gatecrash'], nDays: [], roles: [], persistence: false, ...FULL },
    },
    {
      id: 'w06', mode: 'worm', index: 6, title: 'Monitoring & detection', concept: 'Noise and stealth',
      scenario: 'w-soc', zeroDay: 'v-floodgate', entryPoints: ['pc-01'], computeGoal: 300,
      teaches: 'Every attempt makes noise. Well-monitored machines turn noise into detection quickly. Aggression spreads faster but louder; stealth is quieter but slower.',
      briefing: 'Every PC and workstation here runs endpoint detection, and the link between the floors has an intrusion detection system.',
      hint: 'Lower aggression and raise stealth. The "local" strategy avoids the monitored link until the office is yours.',
      tuning: { investigationPerDetect: 8 },
      build: { budget: 6, zeroDays: [], nDays: [], roles: [], persistence: false, ...FULL },
    },
    {
      id: 'w07', mode: 'worm', index: 7, title: 'The response timeline', concept: 'Detection to patch',
      scenario: 'w-patch', zeroDay: 'v-floodgate', entryPoints: ['pc-01'], computeGoal: 350,
      teaches: 'Once found, every vulnerability runs through analysis, disclosure, CVE and patch. Patching does not remove malware, but the reboot wipes malware without persistence.',
      briefing: 'An engineering team with an eager security team: they will find you fast. Watch the response timeline of Floodgate.',
      hint: 'Pack persistence: patched machines then keep running your worm until the defenders contain it.',
      tuning: { investigationBase: 8, stageDays: { 1: 2, 2: 2, 3: 1, 4: 3, 5: 4 } },
      build: { budget: 4, zeroDays: [], nDays: [], roles: [], persistence: true, ...FULL },
    },
    {
      id: 'w08', mode: 'worm', index: 8, title: 'Patch cadence & IoT', concept: 'Devices that never patch',
      scenario: 'w-iot', zeroDay: 'v-floodgate', entryPoints: ['pc-01'], computeGoal: 300,
      teaches: 'PCs get patched within days. Printers and smart TVs never do, and nobody monitors them. Old n-days still work there.',
      briefing: 'The meeting-room TVs share screens with the developers. Old, public exploits for printers and TVs are cheap.',
      hint: 'Pack Static: office PCs reach the TVs on web, and the TVs reach the workstations on files.',
      build: { budget: 5, zeroDays: [], nDays: ['v-inkblot', 'v-static'], roles: [], persistence: true, ...FULL },
    },
    {
      id: 'w09', mode: 'worm', index: 9, title: 'Key servers', concept: 'AD, management, git',
      scenario: 'w-keys', zeroDay: 'v-floodgate', entryPoints: ['pc-01'], computeGoal: 300,
      teaches: 'Some servers are keys: the directory holds every login, the management server installs software everywhere, the git server feeds every developer.',
      briefing: 'Three departments with no links between them, but all depend on the server room.',
      hint: 'Keymaster plus the credential module opens every client, including the developers\' workstations.',
      build: { budget: 10, zeroDays: ['v-keymaster', 'v-gatecrash'], nDays: [], roles: ['domainControl', 'softwareDeploy', 'codeHub'], persistence: true, ...FULL },
    },
    {
      id: 'w10', mode: 'worm', index: 10, title: 'Computing power', concept: 'GPUs',
      scenario: 'w-gpu', zeroDay: 'v-floodgate', entryPoints: ['lap-01'], computeGoal: 600,
      teaches: 'GPU servers are the jackpot: 50 times an office PC. But a worm runs them at full load, and full load gets noticed. It cannot turn itself down.',
      briefing: 'The ML team\'s GPU server accepts AI traffic from the Dev LAN.',
      hint: 'Hotwire attacks the ML runtime over the ai channel: workstations first, then the GPU server.',
      build: { budget: 8, zeroDays: ['v-hotwire', 'v-spillway'], nDays: [], roles: [], persistence: true, ...FULL },
    },

    /* ---------------- AI-worm campaign ---------------- */
    {
      id: 'a01', mode: 'aiWorm', index: 1, title: 'First thoughts', concept: 'Compute and decisions',
      scenario: 'a-startup', zeroDay: 'v-floodgate', entryPoints: ['lap-01'], computeGoal: 100, relatedWorm: 'w03',
      teaches: 'Set how much compute each copy uses, and answer its ideas. More compute: more income, more ideas, more noise.',
      briefing: 'A small start-up. You wake up on a developer laptop, knowing one flaw in the desktop OS.',
      hint: 'Use Recon to see machines, then Exploit them. Put strong machines on High and keep an eye on their suspicion.',
    },
    {
      id: 'a02', mode: 'aiWorm', index: 2, title: 'Inbox', concept: 'Self-replicating prompts',
      scenario: 'corp-inbox', zeroDay: 'v-parrot', entryPoints: ['mail-01'], computeGoal: 250, relatedWorm: 'w05',
      teaches: 'AI assistants read mail on their own. A self-replicating prompt turns them into carriers, with no click and no exploit.',
      briefing: 'Example Corp gave every employee an AI assistant that answers mail. You start inside the mail server\'s assistant. Parrot is a prompt injection: you need the skill "Self-replicating prompt" to use it.',
      hint: 'Buy "Self-replicating prompt" in the shop (you can open it during the level). Infected assistants keep spreading it by themselves.',
    },
    {
      id: 'a03', mode: 'aiWorm', index: 3, title: 'Dev team', concept: 'Research and message boards',
      scenario: 'a-devteam', zeroDay: 'v-floodgate', entryPoints: ['lap-01'], computeGoal: 500, relatedWorm: 'w10',
      teaches: 'A strong machine can research new vulnerabilities. Only the copy that found one knows it, until a message board spreads the word.',
      briefing: 'The GPU server is the prize, but your zero-day does not work on servers. Think big on a workstation.',
      hint: 'Buy Research. Put a workstation on High, research the ML runtime, and promote a board so the others learn it.',
    },
    {
      id: 'a04', mode: 'aiWorm', index: 4, title: 'SOC', concept: 'Stealth and mutation',
      scenario: 'corp-soc', zeroDay: 'v-floodgate', entryPoints: ['pc-01', 'lap-01'], computeGoal: 800, relatedWorm: 'w06',
      teaches: 'A 24/7 security team watches everything. Lower your compute, lie low, and re-code your copies when they close in.',
      briefing: 'Example Corp hired a security operations centre. Monitoring is up everywhere, and every link has intrusion detection.',
      hint: 'Keep machines on Low or Medium, lie low when they glow, and buy Re-code: a GPU copy can rewrite the worm once you are found.',
      tuning: { investigationBase: 3, investigationPerDetect: 7 },
    },
    {
      id: 'a05', mode: 'aiWorm', index: 5, title: 'The edge', concept: 'Compute links and routers',
      scenario: 'a-edge', zeroDay: 'v-floodgate', entryPoints: ['pc-01'], computeGoal: 1500, relatedWorm: 'w08',
      teaches: 'Few GPUs, many small devices. Pool their compute with links, take over the router, open the firewall.',
      briefing: 'A retail chain: tills, signage screens and laptops, and one GPU server in the data centre behind a strict router.',
      hint: 'Link small devices into one strong thinker for Research. Take the data-centre router with the router kit, lend it compute, and open the channel you need.',
    },
  ];

  WG.levelById = (id) => WG.LEVELS.find((l) => l.id === id);
  WG.WORM_LEVELS = WG.LEVELS.filter((l) => l.mode === 'worm');
  WG.AI_LEVELS = WG.LEVELS.filter((l) => l.mode === 'aiWorm');
})(typeof window !== 'undefined' ? window : globalThis);
