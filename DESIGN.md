# Design Document — Educational Worm Game (working title TBD)

> **Status:** Draft 0.1 · **Focus of this revision:** the data model (§7) and the rules that operate on it (§8).
> Everything else is captured from the initial brief and kept deliberately short. Sections marked **TBD** are open and will be continued.

---

## Table of contents

1. [Vision](#1-vision)
2. [Platform & audience](#2-platform--audience)
3. [Visual design](#3-visual-design)
4. [Screens & flow](#4-screens--flow)
5. [Game modes](#5-game-modes)
6. [Core gameplay](#6-core-gameplay)
7. [Data model](#7-data-model)
8. [Simulation rules](#8-simulation-rules)
9. [Example scenario](#9-example-scenario)
10. [Educational layer](#10-educational-layer)
11. [Tunables (initial values)](#11-tunables-initial-values)
12. [Open questions / to be continued](#12-open-questions--to-be-continued)

---

## 1. Vision

An educational browser game for mobile devices. It belongs to the strategy-simulation genre in which **the player is the pathogen** (as popularised by *Plague Inc.*). Here the pathogen is **malware** and the world is **one company network**.

The player creates a **virus**, a **worm** or an **AI-worm**, releases it into the network and tries to spread while **remaining undetected**. The game plays the other side: monitoring, security analysts, the software vendor and the IT department, who detect, analyse, disclose, patch and clean up.

The genre is the only inspiration. The game has its own name, art, terminology and mechanics.

### 1.1 Learning goals

After one or two rounds a player should be able to explain:

1. **What a worm is**, and how it differs from a virus (it spreads by itself, without a user's help).
2. **What an AI-worm is**, and how it differs from a classic worm: it *decides and adapts* instead of following a fixed program. It needs **computing power (GPUs)** or access to an LLM to do so, and it can spread through AI-powered applications with self-replicating prompts.
3. **The vulnerability lifecycle:** zero-day → misbehaviour detected → behaviour analysed → responsible disclosure → CVE → patch released → patch applied. And why some devices, such as printers and smart TVs, stay vulnerable forever.
4. **Basic network defence:** segmentation, firewall rules (direction and ports), monitoring and patch management.
5. **Why some machines are high-value targets:** directory (AD), mail, management and GPU servers.

### 1.2 Non-goals & responsible design

- **This is not a hacking tutorial.** All mechanics are abstract. The game contains no real exploit techniques, commands or code.
- **Software and vulnerability names are fictional.** In-game CVE IDs use an obviously fictional format (e.g. `CVE-GAME-0042`) so they can't be confused with real entries.
- **Every round ends with a debrief from the defender's perspective:** what would have stopped this attack?
- **No accounts and no tracking.** The game runs entirely in the browser (static hosting, no backend).

---

## 2. Platform & audience

- **Browser, mobile first.** Portrait orientation, minimum viewport 360 × 640 CSS px. On desktop the game shows a centred column.
- **Touch first:** one-thumb play, bottom sheets instead of dialogs, touch targets ≥ 44 px, pinch-zoom and pan on the network map.
- **Short sessions:** a round takes about 10–15 minutes and can be paused at any time.
- **Audience:** students, the general public, workshop and lecture participants. No prior knowledge is required.
- **Nice to have:** offline capable (PWA), all strings ready for translation (English first).

---

## 3. Visual design

### 3.1 Mood

The game is **dark mode only**. The look is malicious and toxic, like a lab gone wrong seen through a terminal. Screens are mostly black, and colour is reserved for signalling state. Subtle glows are allowed, and an optional scanline or noise texture. Colours stand for blood (red), poison (green) and danger (yellow).

### 3.2 Palette

| Token | Hex | Use |
|---|---|---|
| `bg` | `#0A0B0D` | App background |
| `surface` | `#121418` | Cards, bottom sheets |
| `surface-2` | `#1A1D23` | Elevated surfaces, pressed states |
| `line` | `#2A2F38` | Dividers, network links, clean-node outlines |
| `text` | `#E8E6E3` | Primary text |
| `text-muted` | `#8B919C` | Secondary text |
| `blood` | `#D7263D` | **Primary action** (INFECT), infected nodes, spread animations |
| `blood-light` | `#FF4D5E` | Red *text* on dark backgrounds (better contrast than `blood`) |
| `blood-dark` | `#7A0E1C` | Glows, pressed state of red buttons |
| `poison` | `#4CE36B` | "Our" code: terminal text, compute (CU), AI-worm decisions, successes |
| `poison-dark` | `#1F6B30` | Glows, compute bar background |
| `danger` | `#FFC233` | Warnings, suspicion, detection, response timers |
| `ice` | `#4FC3F7` | **Defender only** (patches, isolation, cleanup). Used sparingly as the cold counterpart. |

Rules:

- **Red** means "we spread", **green** means "we think or compute", **yellow** means "they are on to us" and **ice blue** means "they fight back".
- Small text is never set in `blood`; use `blood-light` instead. Light text on a `blood` fill is fine (contrast ≥ 4.5 : 1).

### 3.3 Node state encoding

State is shown by **colour and shape**, never by colour alone, so it stays readable for colour-blind players.

| State | Colour | Shape / badge |
|---|---|---|
| Unknown (fog of war, AI-worm) | `line` at 40 % opacity | Dashed outline, no icon detail |
| Clean | `line` outline, `text-muted` icon | — |
| Infected | `blood` fill | Pulsing ring |
| Suspicion rising | `blood` fill plus a `danger` arc | Arc around the node shows suspicion from 0 to 100 % |
| Detected | `danger` fill | `!` badge |
| Isolated | `ice` outline | Broken-link badge, links greyed out |
| Patched / immune (for the selected vulnerability) | `ice` | Shield badge |
| Offline | Any state at 30 % opacity | Moon badge |

### 3.4 Typography & icons

- **UI text:** a neutral sans-serif (e.g. Inter). **Numbers, logs and the news ticker:** a monospace font (e.g. JetBrains Mono). Fonts are self-hosted.
- **Icons:** simple line icons, one per node type (§7.4) and one per channel (§7.2).

### 3.5 Motion & feedback

- The INFECT button pulses slowly, like a heartbeat.
- A new infection sends a short red "ink bleed" along the link. Detection makes the node flash yellow, and a patch sweeps it with blue.
- Haptic feedback (Vibration API) on important events, where available.
- When the system setting `prefers-reduced-motion` is on, pulses and animations are replaced by static badges.

---

## 4. Screens & flow

### 4.1 Start screen

The start screen is mostly empty. It has only a mode selector at the top, a menu button at the top right and one central INFECT button.

```
┌──────────────────────────────────┐
│  [ Virus | Worm | AI-Worm ]   ☰  │  mode selector (segmented control) + menu
│                                  │
│                                  │
│                                  │
│               ╭────╮             │
│               │ ☣  │             │
│            ( INFECT )            │  large, round, blood red, pulsing
│               ╰────╯             │
│                                  │
│      spreads by itself · static  │  optional: one muted line for the selected mode
│                                  │
│                                  │
└──────────────────────────────────┘
```

### 4.2 Menu (top right)

| Entry | Content |
|---|---|
| **Modes** | A detailed explanation of Virus, Worm and AI-Worm (comparison table from §5, with a short animation per mode). |
| **Difficulty** | Easy, Normal or Hard (§11.2). |
| **How to play** | A short illustrated guide and the glossary (§10). |
| **Credits** | Team, institute, licences of fonts and icons. |
| **About / Research** | Links to the institute and its papers (`<institute URL>`, `<paper links>`). **TBD:** the list of links. |
| **Settings** *(optional)* | Sound, haptics, reduced motion, language. |

### 4.3 Round flow

1. **Start screen:** choose a mode and tap INFECT.
2. **Discovery:** a card announces *"You discovered a vulnerability in \<software\>"* (§7.6). It names the affected software, the attack vector and the kinds of machines that run it. *Proposal:* the player chooses one of three cards.
3. **Construction** (Virus and Worm only): the build screen (§7.8.1), with a limited budget. In AI-worm mode this step is skipped, because the AI writes its own tools.
4. **Patient zero:** the player chooses the entry node; eligible nodes are highlighted (§7.10).
5. **Play:** the simulation runs in real time, with pause and three speeds.
6. **Debrief:** a timeline, the outcome, and "what would have stopped this?" (§10.3).

### 4.4 Game screen (draft)

```
┌──────────────────────────────────┐
│ Day 12  ⏸ ▶ ▶▶   ⚡ 34 CU   ☣ 7/25 │  time and speed · controlled compute · infected/total
│ Postmortem ◉─◉─◉─○─○─○  CVE soon │  response timer per active vulnerability (collapsible)
│ Parrot     ◉─○─○─○─○─○           │
│                                  │
│        ┌ network map ┐           │  segments as rounded regions, nodes as icons,
│        │  pan / zoom │           │  links as lines with lock badges
│        └─────────────┘           │
│                                  │
│ » SOC notices unusual traffic …  │  news ticker (tap to open the log)
├──────────────────────────────────┤
│  node sheet: mail-01 · infected  │  bottom sheet: node details, stack, actions (AI-worm)
└──────────────────────────────────┘
```

---

## 5. Game modes

| | **Virus** | **Worm** | **AI-Worm** |
|---|---|---|---|
| How it spreads | Infected files, documents and attachments that a **user opens** | **Automatically**, by exploiting reachable network services | By **LLM-driven decisions**: exploits, plus self-replicating prompts against AI-powered apps |
| User action needed | Yes | No | No ("zero-click") |
| Behaviour | Fixed at creation | **Fixed at creation (static)** | **Adaptive:** decides per infected node |
| Knows the network? | No | No; it scans blindly | Yes; it observes and reasons (fog of war) |
| Reacts to defence? | No | No | Yes: mutates, lies low, finds new vulnerabilities |
| Needs | Users | Reachable vulnerable services | **Computing power (GPU)** or access to an LLM |
| Player role | Designer: build, release, watch | Designer: build, release, watch | **The worm's LLM** ("the brain") |
| Real-world reference | Brain (1986), Melissa (1999) | Morris worm (1988), Code Red (2001), Slammer (2003), WannaCry (2017) | Morris II (2024, research prototype) |

- **Virus** is the simplest mode. It might become the tutorial (open question §12).
- **Worm:** the player builds the worm before the round, choosing exploits, aggressiveness, stealth, persistence and payload, and then releases it. **After release there is no control.** The player only watches the race against the response timers, can change the game speed, and learns from the debrief. The lesson: a classic worm is fire-and-forget. It can't react when its vulnerability gets patched.
- **AI-Worm:** the player **is the LLM**. For each infected node the player decides what the AI does there (§7.9). Thinking costs computing power, so GPU-rich machines become prime targets. The lesson: an AI-worm adapts. It can change its appearance and find new ways in. It can't undo a patch, though, and **without its "brain" it degrades to a plain, static worm.**

---

## 6. Core gameplay

- **Goal:** spread through the company network and reach the scenario's objectives (§7.10) while staying undetected for as long as possible.
- **Opponent:** the game itself. It runs one **response timer per active vulnerability** (the counterpart to *Plague Inc.*'s cure bar, §7.7), plus a simple **defender model**: suspicion, isolation and cleanup (§7.11, §8).
- **Core tension:** spreading creates **noise**. Noise on monitored machines turns into **detection**, and detection feeds the response timers. The player trades speed against stealth.
- **Fundamental resources and mechanics:**
  - **Computing power (CU):** what infected machines contribute (§7.5).
  - **Software stacks:** which machines a given vulnerability affects (§7.3).
  - **Network topology and firewall rules:** who can reach whom (§7.4.3).
  - **Response timers:** how long each vulnerability stays usable (§7.7).
- **Win and loss:** see §8.7.

---

## 7. Data model

### 7.0 Overview

The data model has three layers. The two static layers are plain JSON, so new content can be authored without code.

| Layer | Contains | Changes during a round? |
|---|---|---|
| **Catalog** | Channels, software, node types, the vulnerability pool, response stages and info cards. Shared by all scenarios. | No |
| **Scenario** | One company network: segments, nodes, links, entry points and objectives. | No |
| **Run state** | Everything that changes during a round: infections, timers, compute, the defender and the event log. | Yes. It is serialisable, which allows saving, resuming, replays and the debrief. |

The types below use TypeScript notation for precision. They describe the data and do not commit to an implementation. All IDs are strings.

```ts
type Mode       = 'virus' | 'worm' | 'aiWorm';
type Difficulty = 'easy' | 'normal' | 'hard';
type Level      = 0 | 1 | 2 | 3;          // none / low / medium / high
```

### 7.1 Time

- **1 tick = 1 in-game hour.** The UI shows days.
- At speed 1×, one in-game day lasts about 10 seconds; 2× and 3× are also available, and the game can be paused.
- A typical round covers 30–60 in-game days.

### 7.2 Channels (simplified ports)

Instead of real ports and protocols the game uses about ten **channels**. A firewall rule is just a set of channels per direction (§7.4.3).

```ts
type Channel =
  | 'web'        // HTTP(S)
  | 'mail'       // SMTP / IMAP
  | 'files'      // file sharing (SMB/NFS)
  | 'remote'     // remote login / administration (SSH/RDP)
  | 'db'         // database protocols
  | 'directory'  // login & domain services (LDAP/Kerberos)
  | 'mgmt'       // software deployment / device management
  | 'print'      // printing
  | 'vpn'        // VPN tunnels
  | 'ai';        // LLM / AI-agent APIs (technically HTTPS, separated for teaching)
```

| Channel | Real-world analogue (shown in info cards only) | Icon idea |
|---|---|---|
| `web` | HTTP(S), ports 80/443 | Globe |
| `mail` | SMTP/IMAP, ports 25/143/993 | Envelope |
| `files` | SMB/NFS, ports 445/2049 | Folder |
| `remote` | SSH/RDP, ports 22/3389 | Terminal |
| `db` | SQL, ports 3306/5432 | Cylinder |
| `directory` | LDAP/Kerberos, ports 389/88 | Key |
| `mgmt` | Deployment agents | Package |
| `print` | IPP/RAW, ports 631/9100 | Printer |
| `vpn` | IPsec/WireGuard | Tunnel |
| `ai` | LLM inference APIs | Spark |

### 7.3 Software (the stack)

Every node runs a short **stack** of 1–5 software items from a small catalog. The stack decides **which vulnerabilities affect the node**. Versions are not modelled; whether a node is patched against a given vulnerability is tracked per node in the run state (§7.11).

```ts
type SoftwareKind = 'os' | 'firmware' | 'service' | 'client' | 'ai';

interface Software {
  id: SoftwareId;
  name: string;          // generic / fictional
  kind: SoftwareKind;
  channel: Channel;      // where (untrusted) input reaches it: the attack surface
  info: string;          // one-line explanation shown in the node sheet
}
```

The **kind** of software decides *what sort of malware* can use it. This is the core of the educational distinction:

| Kind | Attack surface | Needs a user? | Typical malware |
|---|---|---|---|
| `service` | Listens on its channel; anything allowed to connect can talk to it | No | Worm |
| `os` | Built-in network functions, e.g. file sharing | No | Worm |
| `firmware` | Embedded devices that are rarely or never patched | No | Worm |
| `client` | Processes content that a user opens (mail, documents, web pages) | **Yes** | Virus |
| `ai` | An LLM agent that **automatically** reads untrusted content (e.g. answers emails) and can act | No (zero-click) | AI-worm |

**Software catalog (draft, about 20 items maximum):**

| ID | Name | Kind | Channel | Note |
|---|---|---|---|---|
| `deskOS` | Desktop OS | os | files | Built-in file sharing |
| `serverOS` | Server OS | os | remote | Built-in remote login |
| `routerFW` | Router firmware | firmware | web | Admin web panel |
| `printerFW` | Printer firmware | firmware | print | |
| `tvOS` | Smart-TV OS | firmware | web | |
| `browser` | Web browser | client | web | |
| `office` | Office suite | client | files | Documents and macros |
| `mailClient` | Mail client | client | mail | Attachments |
| `devTools` | Developer tools | client | web | Packages and plugins |
| `aiAssistant` | AI assistant | ai | mail | Reads, triages and answers emails on its own |
| `webApp` | Web application | service | web | Also used for admin consoles |
| `mailService` | Mail service | service | mail | |
| `gitService` | Git hosting | service | web | |
| `fileShare` | File share | service | files | |
| `database` | Database | service | db | |
| `directoryService` | Directory service | service | directory | |
| `mgmtAgent` | Management agent | service | mgmt | Receives software from the management server |
| `vpnService` | VPN service | service | vpn | |
| `mlRuntime` | ML runtime | service | ai | Serves LLMs and notebooks |

### 7.4 Nodes & network

#### 7.4.1 Node types (catalog)

```ts
type NodeCategory = 'client' | 'server' | 'iot' | 'network';
type PatchCadence = 'fast' | 'normal' | 'slow' | 'never';

interface NodeType {
  id: NodeTypeId;
  name: string;
  category: NodeCategory;
  icon: string;
  compute: number;             // computing power in CU (≈ GPU), §7.5
  stack: SoftwareId[];         // default software stack
  hasUser: boolean;            // a human works here → virus vector
  monitoring: Level;           // logging/EDR coverage → how fast noise becomes detection
  patchCadence: PatchCadence;  // how quickly released patches are applied
  value: Level;                // worth of data/credentials → objectives, score
  role?: NodeRole;             // special ability when infected, §7.4.2
  info: string;                // educational blurb
}
```

| Type (`id`) | Cat. | CU | User | Monitoring | Patching | Value | Default stack | Role / why it matters |
|---|---|---|---|---|---|---|---|---|
| Developer laptop (`devLaptop`) | client | 2 | ✓ | 2 | normal | 2 | deskOS, browser, mailClient, devTools, aiAssistant | Holds SSH keys and tokens; not centrally managed; sometimes offline |
| Developer workstation (`devWorkstation`) | client | 10 | ✓ | 2 | normal | 2 | deskOS, browser, devTools, aiAssistant, mlRuntime | Gaming-class GPU |
| Department PC (`deptPC`) | client | 1 | ✓ | 2 | fast | 1 | deskOS, browser, office, mailClient, mgmtAgent | Many identical machines (monoculture) |
| Printer (`printer`) | iot | 0 | – | 0 | never | 1 | printerFW | Unmonitored foothold, good pivot |
| Router (`router`) | network | 0 | – | 1 | slow | 2 | routerFW | `edgeControl` |
| Smart TV (`smartTV`) | iot | 1 | – | 0 | never | 0 | tvOS, browser | Meeting rooms; everyone forgets it |
| Web server (`webServer`) | server | 2 | – | 3 | fast | 2 | serverOS, webApp, database | Internet-facing |
| Git server (`gitServer`) | server | 2 | – | 2 | normal | 3 | serverOS, gitService, webApp | `codeHub` |
| Management server (`mgmtServer`) | server | 2 | – | 3 | normal | 3 | serverOS, webApp | `softwareDeploy` |
| Data server (`dataServer`) | server | 2 | – | 3 | normal | 3 | serverOS, fileShare, database | The crown jewels |
| GPU server (`gpuServer`) | server | **50** | – | 2 | slow | 3 | serverOS, mlRuntime | Runs the internal LLM; the ML team avoids reboots, so patches come slowly |
| Compute server (`computeServer`) | server | 8 | – | 1 | slow | 2 | serverOS, fileShare | Batch jobs that nobody watches |
| Directory / AD server (`adServer`) | server | 2 | – | 3 | fast | 3 | serverOS, directoryService | `domainControl` |
| Mail server (`mailServer`) | server | 2 | – | 3 | fast | 2 | serverOS, mailService, aiAssistant | `mailHub`; an AI assistant triages incoming mail |
| VPN server (`vpnServer`) | server | 1 | – | 3 | normal | 2 | vpnService | Bridge from the internet into the network |
| Gateway / firewall (`gateway`) | network | 0 | – | 3 | normal | 3 | routerFW | `edgeControl`; the internet edge |

All values are starting points for balancing (§11).

#### 7.4.2 Special roles (phase 2, but reserved in the model)

Roles teach *why* attackers go after specific machines. A role takes effect while its node is infected.

| Role | Node type | Effect |
|---|---|---|
| `mailHub` | Mail server | Relays the `mail` channel (§8.2). **Active from phase 1.** |
| `edgeControl` | Router, gateway | AI-worm can add a channel to a link that this node enforces (§7.9). |
| `domainControl` | AD server | Domain credentials: infect any client that can reach the AD server on `directory`, **without a vulnerability** ("logging in instead of breaking in"). |
| `softwareDeploy` | Management server | Push the malware to every node that runs `mgmtAgent`, over `mgmt`. |
| `codeHub` | Git server | Poisoned repository: developer machines that reach it on `web` get infected over time (supply chain). |

#### 7.4.3 Segments, nodes and links (scenario)

The network is made of **segments** (LANs). Inside a segment, nodes reach each other according to the segment's internal policy. Between segments, traffic only flows over **links**, and each link carries a simple **directional firewall rule**.

This also suits a small screen: segments are drawn as rounded regions with node icons inside, and links as lines between regions.

```ts
type Zone = 'internet' | 'dmz' | 'office' | 'dev' | 'server' | 'remote' | 'guest';
type Rule = Channel[] | '*';          // [] = blocked, '*' = everything

interface Segment {
  id: SegmentId;
  name: string;                       // "Office LAN"
  zone: Zone;                         // colour/icon and default rules
  internal: Rule;                     // what nodes inside may use among each other (default '*')
  pos: { x: number; y: number };      // layout hint for the map
}

interface NodeDef {
  id: NodeId;                         // 'pc-03'
  type: NodeTypeId;
  segment: SegmentId;
  label?: string;                     // "Reception PC"
  stack?: { add?: SoftwareId[]; remove?: SoftwareId[] };   // deviations from the type
  compute?: number;                   // overrides of type defaults …
  monitoring?: Level;
  patchCadence?: PatchCadence;
  pos?: { x: number; y: number };     // position inside the segment
}

interface Link {
  id: LinkId;
  a: SegmentId;
  b: SegmentId;
  aToB: Rule;                         // connections nodes in A may OPEN towards B
  bToA: Rule;                         // … and vice versa
  via?: NodeId;                       // router/gateway enforcing this link
  monitored?: boolean;                // IDS: cross-segment traffic adds noise at `via`
}
```

Semantics, kept simple on purpose:

- **Direction means who may *initiate*.** Replies are always allowed (stateful firewall), so they need no modelling. Example: `office → internet: [web]` means PCs may browse the web, but the internet can't connect to the PCs.
- **No transit.** A node reaches only nodes in its own segment or in a **directly linked** segment. To go further, the malware must first infect a node in between (a **pivot**). This makes segmentation meaningful and lateral movement visible.
- **The `via` node belongs to both segments** of every link it enforces. For example, a router's admin panel can be reached from each side, subject to that side's rule.
- **The `internet` segment is the attacker's origin.** It contains no attackable nodes.
- **Effective node values** are the node-type defaults, then the `NodeDef` overrides, then the difficulty modifiers (§11.2).

### 7.5 Computing power (CU)

Computing power is a fundamental mechanic. It stands for **GPU capacity in reality**.

- **Unit:** CU (compute unit). 1 CU is roughly an office PC without a dedicated GPU, and a GPU server is around 50 CU (§7.4.1).
- **Controlled compute** is the sum of CU over all infected, online, non-isolated nodes. It is shown in the top bar in every mode, and it is a typical objective and score metric: real attackers want GPUs for mining or for running AI.
- **Virus and worm:** compute is **not spent**, because the malware can't think. It only counts towards objectives and the score. *Optional:* nodes with more CU scan faster.
- **AI-worm:** compute is the **currency of thought**.
  - **Compute bank:** each in-game day the bank gains the controlled compute (in CU·days), and every AI action costs CU from it (§7.9).
  - **Brain location and model tier:** the AI must run its model somewhere (§7.9.1). A GPU server lets it run a large model locally, quietly. Without enough local compute it has to call a remote API, which is noisy and can be cut off.

### 7.6 Vulnerabilities

```ts
type Vector = 'remote' | 'user' | 'prompt';

interface Vulnerability {
  id: VulnId;
  name: string;              // fictional, e.g. "Postmortem"
  software: SoftwareId;      // affected software
  vector: Vector;            // default derived from software.kind
  channel: Channel;          // default = software.channel
  reliability: number;       // 0..1 success chance per attempt
  noise: number;             // 1..10 suspicion caused per attempt
  origin: 'zeroDay' | 'nDay';
  info: string;
}
```

- **Vectors:**
  - `remote`: a network-exploitable flaw in a service, OS or firmware. This makes a worm possible.
  - `user`: someone must open a file, attachment or page. This is the virus vector.
  - `prompt`: prompt injection into `ai` software. It is zero-click and spreads through content (AI-worm).
- **Zero-day:** discovered *by us* at the start, or researched by the AI-worm. Nobody else knows about it, so its response timer starts at stage 0 (§7.7).
- **N-day:** already public, with a CVE and a patch. It is cheap and available from the start, but at scenario start every node is already patched against it **except those that never patch** (and a random half of `slow` nodes). This teaches why old vulnerabilities still work on printers and TVs.

**Example vulnerability pool:**

| ID | Name | Software | Vector | Channel | Reliability | Noise | Origin |
|---|---|---|---|---|---|---|---|
| `v-postmortem` | Postmortem | mailService | remote | mail | 0.6 | 4 | zero-day |
| `v-floodgate` | Floodgate | deskOS | remote | files | 0.5 | 6 | zero-day |
| `v-gatecrash` | Gatecrash | webApp | remote | web | 0.7 | 5 | zero-day |
| `v-keymaster` | Keymaster | directoryService | remote | directory | 0.4 | 8 | zero-day |
| `v-macrophage` | Macrophage | office | user | files | 0.3 | 2 | zero-day |
| `v-parrot` | Parrot | aiAssistant | prompt | mail | 0.5 | 1 | zero-day |
| `v-inkblot` | Inkblot | printerFW | remote | print | 0.9 | 1 | n-day |
| `v-static` | Static | tvOS | remote | web | 0.9 | 1 | n-day |
| `v-overpass` | Overpass | routerFW | remote | web | 0.7 | 2 | n-day |
| `v-backchannel` | Backchannel | vpnService | remote | vpn | 0.6 | 3 | n-day |

### 7.7 Response timeline (the "vaccine timer")

For each **active** vulnerability, meaning one the malware has used at least once, the game runs a timer through fixed stages. Each stage that is reached appears as an event in the news ticker, applies a defender effect and unlocks an info card.

```ts
type Stage =
  | 'unknown'              // 0  zero-day – nobody knows
  | 'misbehaviorDetected'  // 1
  | 'behaviorAnalyzed'     // 2
  | 'disclosureStarted'    // 3
  | 'cveAssigned'          // 4
  | 'patchReleased'        // 5
  | 'patchApplied';        // 6  rollout complete – vulnerability closed

interface StageDef {
  stage: Stage;
  reachedBy: 'evidence' | 'time' | 'rollout';
  baseDays?: number;            // for 'time': delay after the previous stage
  effects: DefenderEffect[];
  headline: string;             // ticker template, e.g. "{vuln}: CVE-GAME-{n} assigned"
  infoCard: InfoCardId;
}

interface VulnTimer {
  vuln: VulnId;
  stage: Stage;
  progress: number;             // 0..1 towards the next stage
  evidence: number;             // stage 0 only: detections attributed to this vuln
  history: { stage: Stage; tick: number }[];   // for the debrief timeline
}
```

| # | Stage (event) | Reached when (Normal difficulty) | Defender effect | Info card topic |
|---|---|---|---|---|
| 0 | **Unknown** (zero-day) | The vulnerability is first used | — | Zero-days |
| 1 | **Misbehaviour detected** | Evidence ≥ threshold: detected nodes that were infected via this vulnerability (§8.4) | SOC on alert. Monitoring +1 in affected segments. Detected nodes get **isolated**. | Monitoring and anomaly detection |
| 2 | **Behaviour analysed** | 3 days after stage 1 | **Signature** for the current malware version (§7.8): antivirus raises suspicion on every infected node. Cleanup (reimaging) starts. Outbound `ai` traffic from infected hosts is blocked. | Malware analysis and signatures |
| 3 | **Responsible disclosure started** | 2 days after stage 2 | None yet (the vendor is working on a fix) | Coordinated disclosure and embargo |
| 4 | **CVE assigned** | 7 days after stage 3 | Advisory published; nodes with `fast` patch cadence apply a **workaround** (they count as patched) | The CVE system |
| 5 | **Patch released** | 10 days after stage 4 | **Rollout:** each node gets patched after a delay set by its cadence (§11.1). Patched nodes are immune. | Patch management |
| 6 | **Patch applied** | Every node that ever patches is patched | The vulnerability is **closed**. Only `never`-patch nodes stay vulnerable. | Why IoT stays vulnerable |

Notes:

- **Durations of time-based stages** are multiplied by the difficulty and shortened by pressure: more detected nodes, or detections on high-value nodes (§11.1).
- **Vulnerability and malware are different things.** Stages 3–6 concern the *vulnerability*, which only the vendor's patch fixes. Stage 2 also produces a *signature* of the malware. An AI-worm can **mutate** to make the signature useless, and can slow down analysis during stage 1, **but nothing undoes a patch.** That is the key learning moment.
- **Patching doesn't clean an infection.** It prevents re-infection. Exception: malware without `persistence` is wiped by the reboot that comes with a patch.
- **N-day timers** start directly at stage 6.
- **UI:** one compact row per active vulnerability with six stage pips. The current stage is yellow, and a fill shows progress towards the next one. Tapping a row opens the explanation.

### 7.8 Malware

```ts
interface MalwareBuild {
  mode: Mode;
  version: number;                 // signature version; AI-worm 'mutate' increments it
  exploits: VulnId[];              // vulnerabilities the malware can use
  // Virus & worm: fixed at release (static)
  strategy?: 'random' | 'local' | 'hubs';   // target selection when scanning
  aggression?: Level;              // attempts per tick ↔ noise
  stealth?: Level;                 // less noise ↔ slower
  persistence?: boolean;           // survives patch reboots
  payload?: 'none' | 'computeTheft' | 'dataTheft';
  carrier?: 'attachment' | 'document' | 'usb';   // virus only
}
```

#### 7.8.1 Worm and virus construction

- The player gets a **budget of build points**, e.g. 10.
- **Costs:**
  - each exploit: zero-day 4, n-day 1 (the starting zero-day is free);
  - aggression and stealth: 1 per level;
  - persistence: 2;
  - payload: 1–2.
- After release the build is **locked**, and the UI shows a lock on it. The worm then behaves strictly by its build (§8.3). It is blind: with `random` strategy many attempts hit machines that don't run the vulnerable software, so they make noise for nothing.
- **Virus:** only `user`-vector exploits are allowed. The `carrier` decides the route:
  - `attachment`: mail, through the mail relay;
  - `document`: files on shares;
  - `usb`: slow random hops between nodes that have users, **ignoring firewalls**. This teaches that segmentation doesn't stop physical media.

### 7.9 AI-worm (the player is the LLM)

```ts
interface AiWormState {
  brain: { location: 'remote' | NodeId; tier: 1 | 2 | 3 };
  bank: number;                                // CU·days available to spend
  known: Record<NodeId, 'seen' | 'scanned'>;   // fog of war: what the AI knows
  orders: Record<NodeId, AiOrder>;             // standing order per infected node
  tasks: AiTask[];                             // running actions
}

type AiOrder = 'quiet' | 'spread' | 'harvest';  // autopilot when not micro-managed

type AiAction =
  | { kind: 'recon' }
  | { kind: 'exploit'; target: NodeId; vuln: VulnId }
  | { kind: 'injectPrompt'; target: NodeId }
  | { kind: 'research'; software: SoftwareId }
  | { kind: 'mutate' }
  | { kind: 'lieLow' }
  | { kind: 'harvest' }
  | { kind: 'openFirewall'; link: LinkId }
  | { kind: 'hostBrain' };

interface AiTask { node: NodeId; action: AiAction; start: number; end: number; }
```

**How the player interacts:** tap an infected node and pick an action from the bottom sheet. Nodes the player doesn't manage follow their **standing order**, so a large infection doesn't require micro-management. *Proposal:* the game auto-pauses on important events.

| Action | Requires (tier) | Cost (CU) | Duration | Noise | Effect |
|---|---|---|---|---|---|
| Recon | 1 | 2 | 2 h | Low | Reveals nodes in the node's own and linked segments, including their stacks and the link rules |
| Exploit | 1 · target known, vulnerability applies, target reachable | 3 | 1 h | Vulnerability's noise | Infection attempt; reliability +20 % (the AI picks its moment), +30 % at tier 3 |
| Inject prompt | 1 · target runs `aiAssistant`, mail relay reachable | 2 | 1 h | Very low | Infects the target's AI assistant with a **self-replicating prompt**. That node then spreads the prompt further by itself, like a mini-worm. |
| Lie low | 1 | 0 | Until cancelled | — | The node's suspicion decays 3× faster; no other actions |
| Harvest | 1 | 1 | 6 h | Medium | Collects data and credentials (objectives; on the AD server it unlocks `domainControl`) |
| Host brain | 1 · node CU ≥ 10 | 10 | 12 h | Low | Moves inference onto this node: tier is set by local CU, and no more remote-API traffic |
| Mutate | 2 | 15 | 12 h | — | `version + 1`: known signatures become useless; any timer in stage 1 loses 50 % of its progress |
| Open firewall | 2 · node has `edgeControl` | 5 | 2 h | High | Adds one channel to a link that this node enforces |
| Research | 2 · software has been seen on a known node | 40 (20 at tier 3) | 2 days | None | **Finds a new zero-day** in that software. Adds a new vulnerability and starts a **new response timer**. |

#### 7.9.1 The brain

- **Remote brain (start).** The AI calls a cloud LLM API and runs at tier 2. It works as long as **any** infected node can open an `ai` connection to the internet. Every action then adds noise at the gateway, and there is a limit of about 3 actions per in-game day.
  - When any timer reaches stage 2, defenders block outbound AI traffic, and the remote brain is **cut off**.
- **Local brain.** Use *Host brain* on a node with enough compute. The tier depends on the node's CU:

  | Node CU | Tier |
  |---|---|
  | ≥ 10 | 1 |
  | ≥ 25 | 2 |
  | ≥ 50 (GPU server) | 3 |

  A local brain is quiet. If the brain node is isolated or cleaned, the brain is lost.
- **Headless.** Without any brain, infected nodes fall back to fixed worm behaviour: they use known exploits automatically, as a static worm would. The lesson: an AI-worm without its LLM is just a worm.

### 7.10 Scenario

```ts
interface Scenario {
  id: ScenarioId;
  name: string;
  blurb: string;
  segments: Segment[];
  nodes: NodeDef[];
  links: Link[];
  entryPoints: { node: NodeId; modes: Mode[] }[];   // eligible patient-zero nodes
  zeroDayPool: VulnId[];                            // discoverable at round start
  nDays: VulnId[];                                  // public vulns available
  objectives: Objective[];
}

type Objective =
  | { kind: 'infectCount';    count: number }
  | { kind: 'controlCompute'; cu: number }
  | { kind: 'infectNode';     node: NodeId }       // e.g. data-01, ad-01
  | { kind: 'harvest';        node: NodeId }
  | { kind: 'survive';        days: number };
```

Typical entry points per mode:

| Mode | Entry point |
|---|---|
| Worm | An internet-facing service: web, mail or VPN server |
| Virus | A phishing mail that reaches a node with a user |
| AI-worm | A mail to an AI assistant, or an internet-facing service |

Patient zero is infected at round start by definition, and the starting vulnerability's timer begins.

### 7.11 Run state

```ts
type Infection = 'clean' | 'infected' | 'detected' | 'isolated';

interface NodeState {
  infection: Infection;
  infectedAt?: number;
  infectedVia?: VulnId | 'credentials' | 'deployment' | 'supplyChain';
  version?: number;            // malware version running here (signatures)
  suspicion: number;           // 0..100
  patched: VulnId[];
  online: boolean;
  timesCleaned: number;        // debrief
}

interface DefenderState {
  alert: number;               // 0..100, global "threat level"
  cleanupPerDay: number;       // nodes the IT team can reimage per day
  signatures: number[];        // malware versions with a known signature
  aiEgressBlocked: boolean;    // remote brain cut off
}

interface RunState {
  seed: number;                // deterministic RNG → replays & debrief
  scenario: ScenarioId;
  mode: Mode;
  difficulty: Difficulty;
  tick: number;
  speed: 0 | 1 | 2 | 3;        // 0 = paused
  nodes: Record<NodeId, NodeState>;
  links: Record<LinkId, { aToB: Rule; bToA: Rule }>;  // current rules (can change)
  malware: MalwareBuild;
  ai?: AiWormState;
  timers: Record<VulnId, VulnTimer>;
  defender: DefenderState;
  compute: { controlled: number };
  objectives: Record<number, { done: boolean; progress: number }>;
  log: GameEvent[];
  outcome?: 'won' | 'lost';
}
```

Node state machine:

```
           exploit / prompt / credentials / deployment
  clean ───────────────────────────────────────────────▶ infected
    ▲                                                       │ suspicion ≥ 100
    │  reimaged by IT (patched if a patch exists)           ▼
    └──────────────── isolated ◀──── SOC isolates ───── detected
    ▲
    └──── patch reboot (only if malware has no persistence) ◀── infected / detected
```

### 7.12 Events & info cards

```ts
interface GameEvent {
  tick: number;
  type: 'infection' | 'detection' | 'stage' | 'patch' | 'isolation' | 'cleanup'
      | 'objective' | 'ai' | 'system';
  node?: NodeId;
  vuln?: VulnId;
  text: string;                // ticker headline
  card?: InfoCardId;           // educational card, shown on first occurrence
}

interface InfoCard {
  id: InfoCardId;
  title: string;
  body: string;                // ≤ 60 words, plain language
  links?: { label: string; url: string }[];
}
```

---

## 8. Simulation rules

### 8.1 Tick order

1. **Compute:** update controlled compute. On the hour that closes each day, add it to the AI bank (`ai.bank`).
2. **Malware acts.**
   - Virus or worm: automatic attempts per infected node (§8.3).
   - AI-worm: finish due tasks, then run the standing orders of idle nodes.
3. **Resolve infections and noise** (§8.3, §8.4).
4. **Detection:** suspicion ≥ 100 marks the node as detected, adds evidence and raises the alert level.
5. **Timers:** add evidence and time, then apply the effects of any stage reached (§7.7).
6. **Defender:** isolate detected nodes, reimage isolated nodes, roll out patches (§8.5).
7. **Events:** append to the log, update the ticker and show any new info cards.
8. **Check** win and loss (§8.7).

### 8.2 Reachability

```
reachable(S, T, c):
  if T is isolated or offline:            false
  if segment(S) == segment(T):            return allows(segment.internal, c)
  L = direct link between the two segments   (none → false: no transit, pivot first)
  return allows(L.rule(segment(S) → segment(T)), c)
```

**Mail relay rule.** Mail is never delivered machine to machine. For `mail` from S to T, two conditions must hold:

- S can reach the mail hub on `mail`, and
- T can reach the mail hub on `mail`, because T's client fetches its mailbox from the hub.

This one rule is enough for phishing (virus), mail-server worms and self-replicating prompts (AI-worm).

### 8.3 Infection attempt

```
valid = T runs v.software
      ∧ v ∉ T.patched
      ∧ reachable(S, T, v.channel)          (mail: relay rule)
      ∧ (v.vector ≠ 'user' ∨ T.hasUser)

p     = v.reliability × difficulty.reliability
        × (v.vector == 'user' ? difficulty.userClickChance : 1)
        × AI bonus (§7.9)
```

- **Virus and worm attempts per infected node per tick:** `aggression + 1`. Targets are chosen by strategy:
  - `random`: any node in a reachable segment, whether or not the attempt is valid;
  - `local`: same segment first;
  - `hubs`: servers first.
- **Invalid attempts** (wrong software, blocked channel) still create **noise on the source node**. This is blind scanning.
- **Roles** (§7.4.2) create extra attempts that don't need a vulnerability: `credentials`, `deployment` and `supplyChain`.

### 8.4 Noise, suspicion & detection

```
noise                    = v.noise × (1 + aggression) × (1 − 0.25 × stealth)
suspicion(node)         += noise × monitoringFactor[node.monitoring]   // source and target
suspicion(via)          += noise × monitoringFactor[via.monitoring]    // cross-segment, monitored link
daily decay             : −5 per day (×3 while lying low)
signature known (stage 2, same version): +10 × monitoringFactor per day on every infected node
```

- At **suspicion ≥ 100** the node becomes **detected**. The vulnerability timer that infected it gains 1 evidence, and `alert` rises by `5 × (1 + value)`.
- **Unmonitored nodes** (printers, TVs) are never detected. They are realistic safe havens, which the debrief points out.

### 8.5 Defender: isolation, cleanup, patching

- **Isolation:** from stage 1 of any timer, detected nodes are isolated within a few hours. Isolated nodes can't act and can't be reached.
- **Cleanup:** from stage 2, the IT team reimages up to `cleanupPerDay` isolated nodes per day, highest value first. A reimaged node is clean and receives every patch already released.
- **Patch rollout:** from stage 5, each node is patched after its cadence delay ± 50 % (§11.1). A node with `never` cadence is never patched.
- **Alert level** scales `cleanupPerDay` and shortens the time-based stages (§11.1).

### 8.6 AI-worm specifics

- Actions are queued per node; one action per node at a time. Cost is paid at the start of an action, and noise is applied at its end.
- **Fog of war:** the AI knows patient zero, its segment, and whatever *Recon* reveals. Exploits need a known target.
- **Infected AI assistants** spread the self-replicating prompt automatically. At most one attempt per day per assistant, through the mail relay, at low noise. It is a "worm inside the AI-worm".

### 8.7 Win & loss

- **Win:** every scenario objective is complete.
- **Loss:**
  - **Eradicated:** no node is infected and running (all are clean or isolated); or
  - **Incident closed:** every vulnerability the malware has used is at stage 6, and there has been no new infection for 10 days.
- **Score** (for the debrief): objectives, days survived, peak infected nodes, peak controlled compute, and stealth (the share of infected nodes that were never detected).

---

## 9. Example scenario

**"Example Corp" (tutorial size, 25 nodes).**

```
                            ┌──────────────┐
                            │   INTERNET   │   attacker origin
                            └──────┬───────┘
                                   │ gw-01 (gateway)
          ┌────────────────┬───────┼──────────────────┬────────────────┐
     ┌────┴─────┐   ┌──────┴──────┐ │           ┌──────┴─────┐    ┌──────┴─────┐
     │   DMZ    │   │REMOTE ACCESS│ │           │ OFFICE LAN │    │  DEV LAN   │
     │ web-01   │   │   vpn-01    │ │           │ pc-01…06   │    │ lap-01…03  │
     │ mail-01  │   └─────────────┘ │           │ prn-01,02  │    │ ws-01,02   │
     └────┬─────┘                   │           │ tv-01      │    │ git-01     │
          │                         │           └──────┬─────┘    └──────┬─────┘
          └────────────── rt-01 (core router) ─────────┴─────────────────┘
                                    │
                             ┌──────┴──────┐
                             │ SERVER LAN  │  ad-01 · data-01 · mgmt-01 · cmp-01 · gpu-01
                             └─────────────┘
```

**Nodes:**

| Segment (zone) | Nodes |
|---|---|
| Internet (`internet`) | — |
| DMZ (`dmz`) | `web-01` (webServer), `mail-01` (mailServer, role `mailHub`) |
| Remote access (`remote`) | `vpn-01` (vpnServer) |
| Office LAN (`office`) | `pc-01`…`pc-06` (deptPC), `prn-01`, `prn-02` (printer), `tv-01` (smartTV, meeting room) |
| Dev LAN (`dev`) | `lap-01`…`lap-03` (devLaptop), `ws-01`, `ws-02` (devWorkstation), `git-01` (gitServer) |
| Server LAN (`server`) | `ad-01`, `data-01`, `mgmt-01`, `cmp-01` (computeServer), `gpu-01` |
| Enforcing devices | `gw-01` (gateway) for internet links; `rt-01` (router) for internal links |

**Links.** Every segment's internal rule is `'*'`. Rules are written as *A → B* (connections A may open) and *B → A*.

| A ↔ B | A → B | B → A | via | Monitored |
|---|---|---|---|---|
| Internet ↔ DMZ | web, mail | mail, web, ai | gw-01 | ✓ |
| Internet ↔ Remote access | vpn | — | gw-01 | ✓ |
| Internet ↔ Office | — | web, ai | gw-01 | ✓ |
| Internet ↔ Dev | — | web, ai | gw-01 | ✓ |
| DMZ ↔ Office | — | web, mail | gw-01 | ✓ |
| DMZ ↔ Dev | — | web, mail | gw-01 | ✓ |
| DMZ ↔ Server | db, directory | mgmt | rt-01 | – |
| Remote access ↔ Dev | remote, web, files | — | rt-01 | – |
| Office ↔ Server | files, directory | mgmt | rt-01 | – |
| Dev ↔ Server | files, directory, remote, db, ai | mgmt | rt-01 | – |
| Dev ↔ Office | print | — | rt-01 | – |

**Objectives (example):** infect `data-01` **and** control ≥ 60 CU.

The scenario contains several intended stories, which make good tutorial hints:

- **Worm, "stuck in the DMZ".** The worm uses *Postmortem* to infect `mail-01`. The DMZ can only reach the server LAN on `db` and `directory`, so the worm goes nowhere unless the build also carries *Keymaster*. Keymaster takes it to `ad-01`, and the `domainControl` role then opens every client. Lesson: segmentation works, and worms must be planned in advance.
- **Printer pivot.** An infected developer machine can reach office printers on `print` and infect them with the n-day *Inkblot*. From there, a PC exploit such as *Floodgate* reaches every PC in the segment (internal rule `'*'`), and nobody monitors printers.
- **AI-worm, "follow the GPUs".**
  1. *Parrot* is a prompt injection mailed to `mail-01`'s AI assistant.
  2. The self-replicating prompt reaches the developer laptops' assistants through the mail relay.
  3. The AI uses *Host brain* on `ws-01` (10 CU, tier 1), or keeps the remote brain at tier 2.
  4. It researches a zero-day in `mlRuntime` and exploits `gpu-01` over `ai`.
  5. It hosts its brain on `gpu-01`, reaching tier 3.

  Lesson: AI-worms need compute and can adapt, but every new vulnerability starts a new timer.
- **Virus.** *Macrophage* documents arrive by mail from the internet via `mail-01` and get opened on PCs. They spread from PC to PC over shared folders within the office.

---

## 10. Educational layer

### 10.1 Mode explanations

Shown in Menu → Modes and before the first round in each mode: the comparison table from §5, a 3-step illustration per mode, and one real-world reference.

### 10.2 Info cards (first occurrence)

Short (≤ 60 words), plain-language cards. They pop up the first time something happens, can be dismissed with one tap, and are collected in the glossary.

| Trigger | Card |
|---|---|
| Discovery card | What is a vulnerability? What is a zero-day? |
| First infection via `remote` / `user` / `prompt` | Worm vs virus vs prompt injection |
| First invalid attempt | Why blind scanning is noisy |
| First blocked channel | Firewalls and segmentation |
| Each timer stage (§7.7) | One card per stage: detection, analysis, disclosure, CVE, patch, rollout |
| First infected printer or TV | Why IoT devices are rarely patched or monitored |
| First role used (AD, mgmt, git) | Why attackers target these servers |
| AI-worm: first action, remote brain cut, *Host brain*, *Research*, *Mutate* | How AI agents work, why they need compute (GPU), self-replicating prompts, adaptivity |

### 10.3 Debrief

- **Timeline chart:** infected nodes over time, with the stages of every response timer overlaid.
- **"What would have stopped this?"** Generated from the run, e.g.:
  - the printers sat in the same segment as the PCs;
  - `tv-01` was never patched;
  - the AI assistant answered external mail automatically.
- **Score summary** (§8.7) and a suggestion to replay the same scenario in another mode, to compare worm and AI-worm directly.

### 10.4 Background reading (to curate)

- Morris II: Cohen, Bitton, Nassi — *"Here Comes the AI Worm: Unleashing Zero-click Worms that Target GenAI-Powered Applications"* (2024).
- Papers of the institute: **TBD** (`<paper links>`).

---

## 11. Tunables (initial values)

### 11.1 Global

| Parameter | Value |
|---|---|
| Tick | 1 in-game hour |
| Speed 1× | ≈ 10 s per in-game day (2×, 3×, pause) |
| `monitoringFactor[0..3]` | 0, 0.5, 1, 2 |
| Suspicion decay | −5 per day (×3 when lying low) |
| Signature pressure | +10 × monitoringFactor per day |
| Stage delays (2 → 3 → 4 → 5) | 3 d, 2 d, 7 d, 10 d |
| Stage pressure | −5 % duration per detected node (max −50 %); −10 % per detected node with value 3 |
| Patch delay after release: fast / normal / slow / never | 0 d (workaround already applied) / 3 d / 14 d / ∞, each ± 50 % |
| Remote brain | Tier 2, ≤ 3 actions per day, +3 noise at the gateway per action |
| Brain tiers by local CU | ≥ 10 → 1, ≥ 25 → 2, ≥ 50 → 3 |
| Worm build budget | 10 points |

### 11.2 Difficulty

| | Easy | Normal | Hard |
|---|---|---|---|
| Stage durations × | 1.5 | 1.0 | 0.6 |
| Evidence threshold (stage 0 → 1) | 3 | 2 | 1 |
| Monitoring level modifier | −1 | ±0 | +1 |
| Patch delays × | 1.5 | 1.0 | 0.6 |
| Cleanup per day (base) | 1 | 2 | 4 |
| Exploit reliability × | 1.2 | 1.0 | 0.8 |
| User click chance per attempt | 0.4 | 0.25 | 0.1 |

---

## 12. Open questions / to be continued

1. **Working title and branding.**
2. **Virus mode:** a full mode or only the tutorial?
3. **Fog of war in worm and virus mode:** show the full map, since the player is a spectator after release? Or keep the fog for consistency?
4. **Worm mode engagement:** after release the player only watches. Is that enough for 10 minutes? Options: shorter rounds, fast-forward, focus on replaying builds.
5. **AI-worm controls:** per-node micro-management versus standing orders; which events auto-pause; real-time versus turn-based.
6. **Credentials as a general mechanic** (lateral movement without vulnerabilities) beyond the AD role.
7. **Scenarios:** how many, which sizes, and whether to generate them procedurally.
8. **Sound design.**
9. **Content of the institute and paper links** (§4.2, §10.4).
10. **Languages** beyond English.
11. **Local high scores** (no accounts) or none at all.
12. **Tech stack:** not decided. Constraints: static hosting, no backend, smooth on low-end phones with ≤ 50 nodes on screen.

*To be continued.*
