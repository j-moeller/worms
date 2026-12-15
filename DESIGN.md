# Design Document — Educational Worm Game (working title TBD)

> **Status:** Draft 0.3 · **Focus:** the data model (§7) and the rules that operate on it (§8).
> **New in 0.3:** every level has a **compute goal**. Reaching it marks a worm level as played, or unlocks the next AI-worm level. Both modes are open from the start. There is no global difficulty setting; difficulty comes from level design (§4, §5, §7.5, §7.12).
> Sections marked **TBD** are open and will be continued.

---

## Table of contents

1. [Vision](#1-vision)
2. [Platform & audience](#2-platform--audience)
3. [Visual design](#3-visual-design)
4. [Screens & navigation](#4-screens--navigation)
5. [Game modes & progression](#5-game-modes--progression)
6. [Core gameplay](#6-core-gameplay)
7. [Data model](#7-data-model)
8. [Simulation rules](#8-simulation-rules)
9. [Example scenario](#9-example-scenario)
10. [Educational layer](#10-educational-layer)
11. [Tunables (initial values)](#11-tunables-initial-values)
12. [Open questions / to be continued](#12-open-questions--to-be-continued)

---

## 1. Vision

An educational browser game for mobile devices. It belongs to the strategy-simulation genre in which **the player is the pathogen** (as popularised by *Plague Inc.*). Here the pathogen is **malware** and the world is **a company network**.

The player builds a **worm** or controls an **AI-worm**. The malware spreads through the network, and the goal is to stay **undetected** while doing so. The game plays the other side: monitoring, security analysts, the software vendor and the IT department, who detect, analyse, disclose, patch and clean up.

The game has two modes:

- **Worm:** a tutorial. Each level teaches one concept or component of a network.
- **AI-Worm:** a campaign. The player is the AI's "brain" (the LLM), earns computing power and uses it to unlock levels and buy new skills.

The genre is the only inspiration. The game has its own name, art, terminology and mechanics.

### 1.1 Learning goals

After playing, a player should be able to explain:

1. **What a worm is:** a self-replicating program that spreads automatically by exploiting vulnerabilities in reachable machines, without human help. Its behaviour is fixed when it is built.
2. **What an AI-worm is**, and how it differs from a classic worm: it *decides and adapts* instead of following a fixed program. It needs **computing power (GPUs)** or access to an LLM to do so, and it can spread through AI-powered applications with self-replicating prompts.
3. **The building blocks of a network:** nodes, software stacks, segments, firewall rules (direction and ports), monitoring and patch management. The worm tutorial teaches these one level at a time.
4. **The vulnerability lifecycle:** zero-day → misbehaviour detected → behaviour analysed → responsible disclosure → CVE → patch released → patch applied. And why some devices, such as printers and smart TVs, stay vulnerable forever.
5. **Why some machines are high-value targets:** directory (AD), mail, management and GPU servers.

### 1.2 Non-goals & responsible design

- **This is not a hacking tutorial.** All mechanics are abstract. The game contains no real exploit techniques, commands or code.
- **Software and vulnerability names are fictional.** In-game CVE IDs use an obviously fictional format (e.g. `CVE-GAME-0042`) so they can't be confused with real entries.
- **Every level ends with a debrief from the defender's perspective:** what would have stopped this attack?
- **No accounts and no tracking.** The game runs entirely in the browser (static hosting, no backend). Progress is stored locally on the device.

---

## 2. Platform & audience

- **Browser, mobile first.** Portrait orientation, minimum viewport 360 × 640 CSS px. On desktop the game shows a centred column.
- **Touch first:** one-thumb play, bottom sheets instead of dialogs, touch targets ≥ 44 px, pinch-zoom and pan on the network map.
- **Short sessions:** a worm tutorial level takes about 3–8 minutes and an AI-worm level about 10–15 minutes. Every level can be paused.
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
| `surface` | `#121418` | Cards, panes, bottom sheets |
| `surface-2` | `#1A1D23` | Elevated surfaces, pressed states |
| `line` | `#2A2F38` | Dividers, network links, clean-node outlines, locked levels |
| `text` | `#E8E6E3` | Primary text |
| `text-muted` | `#8B919C` | Secondary text |
| `blood` | `#D7263D` | **Primary action** (INFECT), infected nodes, spread animations, **Worm** pane and played worm levels |
| `blood-light` | `#FF4D5E` | Red *text* on dark backgrounds (better contrast than `blood`) |
| `blood-dark` | `#7A0E1C` | Glows, pressed state of red buttons |
| `poison` | `#4CE36B` | "Our" thinking and computing: compute (CU) and the currency, AI-worm decisions, skills, the **AI-Worm** pane |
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
- **Icons:** simple line icons, one per node type (§7.4) and one per channel (§7.2). Compute and currency use a lightning icon: ⚡ CU.

### 3.5 Motion & feedback

- The INFECT button pulses slowly, like a heartbeat.
- A new infection sends a short red "ink bleed" along the link. Detection makes the node flash yellow, and a patch sweeps it with blue.
- Each unit of compute earned floats up as a small green "+CU" towards the counter.
- Haptic feedback (Vibration API) on important events, where available.
- When the system setting `prefers-reduced-motion` is on, pulses and animations are replaced by static badges.

---

## 4. Screens & navigation

```
Start screen ──▶ Worm levels ────▶ Level briefing ──▶ (Build) ──▶ Play ──▶ Debrief ──▶ back to Worm levels
     │                                                                                   (level now highlighted)
     └─────▶ AI-Worm levels ──▶ Level briefing ──▶ Play ──▶ Debrief ──▶ back to AI-Worm levels
                  │                                                     (compute added; next level unlocked)
                  └──▶ Skills & tools (shop)
```

### 4.1 Start screen

The start screen has **two large panes**, Worm and AI-Worm, stacked vertically so each fills about half of a portrait screen. A menu button sits at the top right. Tapping a pane opens that mode's level selection.

```
┌──────────────────────────────────┐
│                               ☰  │  menu
│ ╔══════════════════════════════╗ │
│ ║                              ║ │
│ ║  WORM                        ║ │  red accent (blood)
│ ║  Build it. Release it.       ║ │
│ ║  Learn how networks work.    ║ │
│ ║                              ║ │
│ ║  TUTORIAL       3/10 played  ║ │  tutorial label and progress
│ ╚══════════════════════════════╝ │
│ ╔══════════════════════════════╗ │
│ ║                              ║ │
│ ║  AI-WORM                     ║ │  green accent (poison)
│ ║  You are the brain.          ║ │
│ ║                              ║ │
│ ║  Level 2 / 5      ⚡ 340 CU   ║ │  campaign progress and wallet
│ ╚══════════════════════════════╝ │
└──────────────────────────────────┘
```

- Each pane has a subtle animated background: for the worm, a few nodes turning red one after the other; for the AI-worm, a slowly "thinking" glow.
- **Both panes are available from the start.** Players can begin with the worm tutorial or go straight to the AI-worm. The Worm pane is labelled "Tutorial" so newcomers know where the basics are.

### 4.2 Menu (top right)

| Entry | Content |
|---|---|
| **Modes** | A detailed explanation of Worm and AI-Worm (comparison table from §5, with a short animation per mode). |
| **How to play** | A short illustrated guide and the glossary (§10). |
| **Credits** | Team, institute, licences of fonts and icons. |
| **About / Research** | Links to the institute and its papers (`<institute URL>`, `<paper links>`). **TBD:** the list of links. |
| **Settings** *(optional)* | Sound, haptics, reduced motion, language, reset progress. |

### 4.3 Worm level selection

All worm levels are **playable from the start**. A level counts as **played**, and is **highlighted**, once the worm has earned the level's **compute goal** in one run (§7.12). Each card names the concept that its level teaches and shows the best compute earned against the goal.

```
┌──────────────────────────────────┐
│ ←  WORM · Learn the network      │
│ ┌─────────────┐ ┌─────────────┐  │
│ │ 01        ✓ │ │ 02        ✓ │  │  played: highlighted
│ │ Nodes &     │ │ Vulnera-    │  │  (blood fill + glow + check mark)
│ │ software    │ │ bilities    │  │
│ └─────────────┘ └─────────────┘  │
│ ┌─────────────┐ ┌─────────────┐  │
│ │ 03          │ │ 04          │  │  not yet played: outline only,
│ │ Segments    │ │ Firewall    │  │  still playable
│ │      12/40  │ │ directions  │  │  best compute / goal
│ └─────────────┘ └─────────────┘  │
│               …                  │
└──────────────────────────────────┘
```

### 4.4 AI-Worm level selection

AI-worm levels are **sequential**. A level unlocks once the player has **earned enough compute in the previous level** (§7.12). The current wallet balance and the entry to the skills shop sit at the top.

```
┌──────────────────────────────────┐
│ ←  AI-WORM      ⚡ 340 CU [Skills]│
│                                  │
│  ◉ 1  First thoughts    ✓ best 160 CU  │  cleared (highlighted)
│  │                               │
│  ◉ 2  Inbox             best 48 / 250  │  current: progress towards unlock
│  │                               │
│  ○ 3  Dev team          🔒 earn 250 CU in level 2
│  │                               │
│  ○ 4  …                 🔒        │  locked: dimmed (line colour)
└──────────────────────────────────┘
```

The **Skills & tools** screen is a list or small tree of purchasable upgrades (§7.10). Each entry shows its cost, what it unlocks and a one-line explanation of the real-world concept. Items the player can't afford or hasn't unlocked yet are dimmed. The shop can also be opened during a level; the game pauses while it is open.

### 4.5 Level briefing

Tapping a level opens its briefing. The INFECT button lives here: it starts the level.

```
┌──────────────────────────────────┐
│ ←  Worm · Level 04               │
│  ┌ network preview ───────────┐  │
│  │  (segments and nodes)      │  │
│  └────────────────────────────┘  │
│  You'll learn: firewall rules     │  worm: the concept of the level
│  have a direction. Goal: 40 CU    │  AI-worm: "Goal: earn 250 CU"
│  ┌ ZERO-DAY DISCOVERED ───────┐  │
│  │ Postmortem · Mail service  │  │  the vulnerability "we" just found (§7.6)
│  │ remote · channel: mail     │  │
│  └────────────────────────────┘  │
│            ( INFECT )            │  large, round, blood red, pulsing
└──────────────────────────────────┘
```

After INFECT:

| Step | Worm | AI-Worm |
|---|---|---|
| 1 | **Build:** construct the worm within the level's budget and options (§7.8). Some early levels skip this step. | — (the player's skills are the "build", §7.10) |
| 2 | **Patient zero:** choose the entry node among highlighted candidates, or the level fixes it. | Same |
| 3 | **Play:** the worm runs on its own; the player watches and can change the speed. | **Play:** the player makes decisions per infected node (§7.9). |
| 4 | **Debrief** (§10.3). The level is highlighted if the compute goal was reached. | **Debrief.** Earned compute goes to the wallet, and the next level is unlocked if the goal was reached. |

### 4.6 Game screen (draft)

```
┌──────────────────────────────────┐
│ Day 12  ⏸ ▶ ▶▶   ⚡ 34 CU   ☣ 7/25 │  time and speed · compute · infected/total
│ Postmortem ◉─◉─◉─○─○─○  CVE soon │  response timer per active vulnerability (collapsible)
│ Parrot     ◉─○─○─○─○─○           │
│ Goal ▓▓▓▓▓▓░░░░ 160/250 CU       │  progress towards the level's compute goal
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

## 5. Game modes & progression

| | **Worm** | **AI-Worm** |
|---|---|---|
| Role in the game | **Tutorial** for the platform: one level per network concept | **Campaign** with progression |
| Level access | All levels playable from the start; reaching a level's compute goal marks it as played (highlighted) | Sequential; reaching a level's compute goal unlocks the next |
| How it spreads | **Automatically**, by exploiting reachable vulnerable services | By **LLM-driven decisions**: exploits, self-replicating prompts, and abilities bought with compute |
| Behaviour | **Fixed at creation (static)** | **Adaptive:** decides per infected node |
| Knows the network? | No; it scans blindly | Yes; it observes and reasons (fog of war) |
| Reacts to defence? | No | Yes: mutates, goes quiet, researches new vulnerabilities |
| Player role | Designer: build, release, watch | **The worm's LLM** ("the brain") |
| Compute (CU) | **The measure of success:** earned by infected machines; reaching the goal marks the level as played. Not a currency. | **The currency:** earned by infected machines; spent on actions, skills and tools; reaching the goal unlocks the next level |
| Real-world reference | Morris worm (1988), Code Red (2001), Slammer (2003), WannaCry (2017) | Morris II (2024, a research prototype that spreads through GenAI-powered apps) |

### 5.1 Worm: the tutorial

- **Purpose:** teach the platform and, level by level, **each concept and component of a network**. The worm is the simplest possible malware, so the network itself is the focus.
- **Mechanics:** the player **builds the worm before the level** (exploits, aggressiveness, stealth, persistence) and then releases it. **After release there is no control.** The player watches the race against the response timers and can change the game speed. A classic worm is fire-and-forget: it can't react when its vulnerability gets patched.
- **Access:** every level is playable at any time, in any order. A level counts as **played** once the worm reaches the level's **compute goal**, a minimum amount of compute earned in one run. Played levels are **highlighted** on the level selection.
- **Level design: TBD.** Each level will be designed individually later. The candidate list in §7.12.1 is only a starting point.

### 5.2 AI-Worm: the campaign

- **Purpose:** show what changes when malware can think. The player **is the LLM**: for each infected node they decide what the AI does there (§7.9).
- **Compute is the currency.** Infected machines produce compute (CU), GPU-rich machines most of all. The player spends it on:
  - **actions** during a level (thinking costs compute), and
  - **skills and tools** that permanently extend the AI-worm (§7.10).
- **Unlocking:** each level has a **compute goal**. Once the player has earned that much compute *in this level*, the next level unlocks. Spending doesn't count against the goal (§7.12).
- **The lesson:** an AI-worm adapts. It can change its appearance and find new ways in. It can't undo a patch, though, and **without its "brain" it degrades to a plain, static worm.**

---

## 6. Core gameplay

- **Goal:**
  - In every level: earn the level's **compute goal** before being found (§7.12).
    - In a **worm** level this marks the level as played.
    - In an **AI-worm** level it unlocks the next level, and every extra CU is currency for skills.
- **Opponent:** the game itself. It runs one **response timer per active vulnerability** (the counterpart to *Plague Inc.*'s cure bar, §7.7), plus a simple **defender model**: suspicion, isolation and cleanup (§7.13, §8).
- **Core tension:** spreading and computing create **noise**. Noise on monitored machines turns into **detection**, and detection feeds the response timers. The player trades speed and income against stealth.
- **Fundamental resources and mechanics:**
  - **Computing power (CU):** what infected machines contribute. It decides whether a level's goal is reached, and in AI-worm mode it is also the currency (§7.5).
  - **Software stacks:** which machines a given vulnerability affects (§7.3).
  - **Network topology and firewall rules:** who can reach whom (§7.4.3).
  - **Response timers:** how long each vulnerability stays usable (§7.7).
- **End of a level:** see §8.7.

---

## 7. Data model

### 7.0 Overview

The data model has four layers. The two static layers are plain JSON, so new content can be authored without code.

| Layer | Contains | Changes? |
|---|---|---|
| **Catalog** | Channels, software, node types, the vulnerability pool, response stages, AI-worm skills and info cards. Shared by all levels. | No |
| **Levels** | Scenarios (company networks: segments, nodes, links) and level definitions (mode, order, starting zero-day, compute goal). | No |
| **Run state** | Everything that changes during one level: infections, timers, compute, the defender and the event log. | Yes. It is serialisable, which allows pausing, resuming, replays and the debrief. |
| **Player progress** | Played worm levels, unlocked AI-worm levels, the compute wallet, owned skills and settings. Both modes are open from the start. | Yes. Stored locally on the device (e.g. `localStorage`); no account. |

The types below use TypeScript notation for precision. They describe the data and do not commit to an implementation. All IDs are strings.

```ts
type Mode  = 'worm' | 'aiWorm';
type Level = 0 | 1 | 2 | 3;          // none / low / medium / high
```

### 7.1 Time

- **1 tick = 1 in-game hour.** The UI shows days.
- At speed 1×, one in-game day lasts about 10 seconds; 2× and 3× are also available, and the game can be paused.
- A typical level covers 15–60 in-game days.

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

Every node runs a short **stack** of 1–4 software items from a small catalog. The stack decides **which vulnerabilities affect the node**. Versions are not modelled; whether a node is patched against a given vulnerability is tracked per node in the run state (§7.13).

```ts
type SoftwareKind = 'os' | 'firmware' | 'service' | 'ai';

interface Software {
  id: SoftwareId;
  name: string;          // generic / fictional
  kind: SoftwareKind;
  channel: Channel;      // where (untrusted) input reaches it: the attack surface
  info: string;          // one-line explanation shown in the node sheet
}
```

The **kind** of software decides *how* it can be attacked. All attacks work without a human's help:

| Kind | Attack surface | Who can use it |
|---|---|---|
| `service` | Listens on its channel; anything allowed to connect can talk to it | Worm, AI-worm |
| `os` | Built-in network functions, e.g. file sharing | Worm, AI-worm |
| `firmware` | Embedded devices that are rarely or never patched | Worm, AI-worm |
| `ai` | An LLM agent that **automatically** reads untrusted content (e.g. answers emails) and can act. Attacked with prompt injection. | AI-worm (needs the *Self-replicating prompts* skill, §7.10) |

**Software catalog (draft, about 20 items maximum):**

| ID | Name | Kind | Channel | Note |
|---|---|---|---|---|
| `deskOS` | Desktop OS | os | files | Built-in file sharing |
| `serverOS` | Server OS | os | remote | Built-in remote login |
| `routerFW` | Router firmware | firmware | web | Admin web panel |
| `printerFW` | Printer firmware | firmware | print | |
| `tvOS` | Smart-TV OS | firmware | web | |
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
  monitoring: Level;           // logging/EDR coverage → how fast noise becomes detection
  patchCadence: PatchCadence;  // how quickly released patches are applied
  value: Level;                // importance → defender priorities
  role?: NodeRole;             // special ability when infected, §7.4.2
  info: string;                // educational blurb
}
```

| Type (`id`) | Cat. | CU | Monitoring | Patching | Value | Default stack | Role / why it matters |
|---|---|---|---|---|---|---|---|
| Developer laptop (`devLaptop`) | client | 2 | 2 | normal | 2 | deskOS, aiAssistant | Holds SSH keys and tokens; not centrally managed; sometimes offline |
| Developer workstation (`devWorkstation`) | client | 10 | 2 | normal | 2 | deskOS, aiAssistant, mlRuntime | Gaming-class GPU |
| Department PC (`deptPC`) | client | 1 | 2 | fast | 1 | deskOS, mgmtAgent | Many identical machines (monoculture) |
| Printer (`printer`) | iot | 0 | 0 | never | 1 | printerFW | Unmonitored foothold, good pivot |
| Router (`router`) | network | 0 | 1 | slow | 2 | routerFW | `edgeControl` |
| Smart TV (`smartTV`) | iot | 1 | 0 | never | 0 | tvOS | Meeting rooms; everyone forgets it |
| Web server (`webServer`) | server | 2 | 3 | fast | 2 | serverOS, webApp, database | Internet-facing |
| Git server (`gitServer`) | server | 2 | 2 | normal | 3 | serverOS, gitService, webApp | `codeHub` |
| Management server (`mgmtServer`) | server | 2 | 3 | normal | 3 | serverOS, webApp | `softwareDeploy` |
| Data server (`dataServer`) | server | 2 | 3 | normal | 3 | serverOS, fileShare, database | The crown jewels |
| GPU server (`gpuServer`) | server | **50** | 2 | slow | 3 | serverOS, mlRuntime | Runs the internal LLM; the ML team avoids reboots, so patches come slowly |
| Compute server (`computeServer`) | server | 8 | 1 | slow | 2 | serverOS, fileShare | Batch jobs that nobody watches |
| Directory / AD server (`adServer`) | server | 2 | 3 | fast | 3 | serverOS, directoryService | `domainControl` |
| Mail server (`mailServer`) | server | 2 | 3 | fast | 2 | serverOS, mailService, aiAssistant | `mailHub`; an AI assistant triages incoming mail |
| VPN server (`vpnServer`) | server | 1 | 3 | normal | 2 | vpnService | Bridge from the internet into the network |
| Gateway / firewall (`gateway`) | network | 0 | 3 | normal | 3 | routerFW | `edgeControl`; the internet edge |

All values are starting points for balancing (§11).

#### 7.4.2 Special roles

Roles teach *why* attackers go after specific machines. Apart from `mailHub`, a role takes effect only while its node is infected and the malware can use it:

- In **worm** levels, a level can offer the matching build module (§7.8).
- In **AI-worm** levels, it needs the matching skill (§7.10).

| Role | Node type | Effect |
|---|---|---|
| `mailHub` | Mail server | Relays the `mail` channel (§8.2). **Always active**, whether infected or not. |
| `edgeControl` | Router, gateway | Add a channel to a link that this node enforces. |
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
- **Effective node values** are the node-type defaults, overridden by the `NodeDef`. There is no global difficulty setting: a level becomes harder through its design (network, monitoring, goal) and, if needed, its own `tuning` (§7.12).

### 7.5 Computing power & currency (CU)

Computing power is a fundamental mechanic. It stands for **GPU capacity in reality**.

- **Unit:** CU (compute unit). 1 CU is roughly an office PC without a dedicated GPU, and a GPU server is around 50 CU (§7.4.1).
- **Compute rate:** the sum of CU over all infected, online, non-isolated nodes that are producing. In worm mode every infected node produces; in AI-worm mode, nodes on standing order `quiet` don't (§7.9). The rate is shown in the top bar.
- **Earned compute:** every in-game day, the rate is added to the compute **earned** in this run. Earned compute is measured against the level's **compute goal** (§7.12) in both modes.

How compute is used in each mode:

| | Worm | AI-Worm |
|---|---|---|
| What it means | The measure of success; not a currency | **The currency** |
| Earning | Every in-game day, the compute rate is added to `earned` | Same, and it is also added to the wallet |
| Spending | — (the worm can't think) | **Actions** during a level (thinking costs compute, §7.9) and **skills and tools** (§7.10) |
| Goal reached (`earned ≥ computeGoal`) | The level counts as **played** and is highlighted | The **next level unlocks**. Spending never reduces `earned`. |
| Cost of using it | Producing compute makes noise: a GPU at full load is visible (§8.4) | Same |

**The brain.** The AI must run its LLM somewhere, and that again depends on compute. A remote API is noisy and can be cut off, while a strong local GPU lets the AI think quietly and more often (§7.9.1).

### 7.6 Vulnerabilities

```ts
type Vector = 'remote' | 'prompt';

interface Vulnerability {
  id: VulnId;
  name: string;              // fictional, e.g. "Postmortem"
  software: SoftwareId;      // affected software
  vector: Vector;            // 'prompt' for software of kind 'ai', otherwise 'remote'
  channel: Channel;          // default = software.channel
  reliability: number;       // 0..1 success chance per attempt
  noise: number;             // 1..10 suspicion caused per attempt
  origin: 'zeroDay' | 'nDay';
  info: string;
}
```

- **Vectors:**
  - `remote`: a network-exploitable flaw in a service, OS or firmware.
  - `prompt`: prompt injection into `ai` software. It is zero-click and spreads through content (mail). In AI-worm levels it needs the *Self-replicating prompts* skill.
- **Zero-day:** **discovered by us at the start of each level** (the level defines which one, §7.12), or researched by the AI-worm during a level. Nobody else knows about it, so its response timer starts at stage 0 (§7.7). A researched zero-day exists only within that level.
- **N-day:** already public, with a CVE and a patch. At level start every node is already patched against it **except those that never patch** (and a random half of `slow` nodes). This teaches why old vulnerabilities still work on printers and TVs.
  - **Worm levels** offer n-days as cheap build options.
  - **AI-worm levels:** the player buys them as **tools** in the shop (§7.10).

**Example vulnerability pool:**

| ID | Name | Software | Vector | Channel | Reliability | Noise | Origin |
|---|---|---|---|---|---|---|---|
| `v-postmortem` | Postmortem | mailService | remote | mail | 0.6 | 4 | zero-day |
| `v-floodgate` | Floodgate | deskOS | remote | files | 0.5 | 6 | zero-day |
| `v-gatecrash` | Gatecrash | webApp | remote | web | 0.7 | 5 | zero-day |
| `v-keymaster` | Keymaster | directoryService | remote | directory | 0.4 | 8 | zero-day |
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

| # | Stage (event) | Reached when (default tuning) | Defender effect | Info card topic |
|---|---|---|---|---|
| 0 | **Unknown** (zero-day) | The vulnerability is first used | — | Zero-days |
| 1 | **Misbehaviour detected** | Evidence ≥ threshold: detected nodes that were infected via this vulnerability (§8.4) | SOC on alert. Monitoring +1 in affected segments. Detected nodes get **isolated**. | Monitoring and anomaly detection |
| 2 | **Behaviour analysed** | 3 days after stage 1 | **Signature** for the current malware version (§7.8): endpoint security raises suspicion on every infected node. Cleanup (reimaging) starts. Outbound `ai` traffic from infected hosts is blocked. | Malware analysis and signatures |
| 3 | **Responsible disclosure started** | 2 days after stage 2 | None yet (the vendor is working on a fix) | Coordinated disclosure and embargo |
| 4 | **CVE assigned** | 7 days after stage 3 | Advisory published; nodes with `fast` patch cadence apply a **workaround** (they count as patched) | The CVE system |
| 5 | **Patch released** | 10 days after stage 4 | **Rollout:** each node gets patched after a delay set by its cadence (§11.1). Patched nodes are immune. | Patch management |
| 6 | **Patch applied** | Every node that ever patches is patched | The vulnerability is **closed**. Only `never`-patch nodes stay vulnerable. | Why IoT stays vulnerable |

Notes:

- **Durations of time-based stages** come from the tunables (a level may override them) and are shortened by pressure: more detected nodes, or detections on high-value nodes (§11.1).
- **Vulnerability and malware are different things.** Stages 3–6 concern the *vulnerability*, which only the vendor's patch fixes. Stage 2 also produces a *signature* of the malware. An AI-worm can **mutate** to make the signature useless, and can slow down analysis during stage 1, **but nothing undoes a patch.** That is the key learning moment.
- **Patching doesn't clean an infection.** It prevents re-infection. Exception: malware without `persistence` is wiped by the reboot that comes with a patch.
- **N-day timers** start directly at stage 6.
- **UI:** one compact row per active vulnerability with six stage pips. The current stage is yellow, and a fill shows progress towards the next one. Tapping a row opens the explanation.

### 7.8 Malware build

```ts
interface MalwareBuild {
  mode: Mode;
  version: number;                 // signature version; AI-worm 'mutate' increments it
  exploits: VulnId[];              // vulnerabilities the malware can use
  roles: NodeRole[];               // role modules it can use (§7.4.2)
  // Worm only: fixed at release (static)
  strategy?: 'random' | 'local' | 'hubs';   // target selection when scanning
  aggression?: Level;              // attempts per tick ↔ noise
  stealth?: Level;                 // less noise ↔ slower
  persistence?: boolean;           // survives patch reboots
}
```

**Worm construction:**

- The player gets a **budget of build points**. The level sets the budget and which options it offers; an early tutorial level may skip construction altogether and give a fixed worm.
- **Costs (default):**
  - each exploit: zero-day 4, n-day 1 (the level's starting zero-day is free);
  - aggression and stealth: 1 per level;
  - persistence: 2;
  - each role module: 2.
- After release the build is **locked**, and the UI shows a lock on it. The worm then behaves strictly by its build (§8.3). It is blind: with `random` strategy many attempts hit machines that don't run the vulnerable software, so they make noise for nothing.

**AI-worm:** there is no construction step. Its build follows from the owned skills and tools (§7.10): `exploits` = the level's zero-day + owned exploit tools + researched zero-days; `roles` = roles unlocked by skills.

### 7.9 AI-worm (the player is the LLM)

```ts
interface AiWormState {
  brain: { location: 'remote' | NodeId | 'none' };
  known: Record<NodeId, 'seen' | 'scanned'>;   // fog of war: what the AI knows
  orders: Record<NodeId, AiOrder>;             // standing order per infected node
  tasks: AiTask[];                             // running actions
  actionsToday: number;                        // limited by the brain, §7.9.1
}

type AiOrder = 'quiet' | 'harvest' | 'spread';

type AiAction =
  | { kind: 'recon' }
  | { kind: 'exploit'; target: NodeId; vuln: VulnId }
  | { kind: 'injectPrompt'; target: NodeId }
  | { kind: 'hostBrain' }
  | { kind: 'mutate' }
  | { kind: 'openFirewall'; link: LinkId }
  | { kind: 'research'; software: SoftwareId };

interface AiTask { node: NodeId; action: AiAction; start: number; end: number; }
```

**Standing orders** say what an infected node does by itself. They are pre-programmed, so they need no brain:

| Order | Produces compute? | Behaviour |
|---|---|---|
| `harvest` *(default)* | Yes | Uses the node's computing power for the AI; makes compute noise (§8.4) |
| `quiet` | No | Does nothing; suspicion decays 3× faster |
| `spread` | Yes | Like `harvest`, plus **blind, static scanning** with known exploits (exactly like a worm: random strategy, aggression 1) |

**Actions** are the brain's decisions. The player taps an infected node and picks an action from the bottom sheet. Each action costs compute from the wallet and one of the brain's daily decisions (§7.9.1). *Proposal:* the game auto-pauses on important events.

| Action | Needs skill | Cost (CU) | Duration | Noise | Effect |
|---|---|---|---|---|---|
| Recon | — (start) | 2 | 2 h | Low | Reveals nodes in the node's own and linked segments, including their stacks and the link rules |
| Exploit | — (start) | 3 | 1 h | Vulnerability's noise | Targeted infection attempt against a known, reachable node; reliability +20 % (the AI picks its moment) |
| Inject prompt | Self-replicating prompts | 2 | 1 h | Very low | Infects the target's AI assistant with a **self-replicating prompt**. That node then spreads the prompt further by itself, like a mini-worm (§8.6). |
| Host brain | Local inference | 10 | 12 h | Low | Moves the brain onto this node (node CU ≥ 10) |
| Mutate | Polymorphism | 15 | 12 h | — | `version + 1`: known signatures become useless; any timer in stage 1 loses 50 % of its progress |
| Open firewall | Router takeover | 5 | 2 h | High | On a node with `edgeControl`: adds one channel to a link that this node enforces |
| Research | Vulnerability research | 40 | 2 days | None | **Finds a new zero-day** in software seen on a known node. Adds a new vulnerability (this level only) and starts a **new response timer**. |

#### 7.9.1 The brain

- **Remote brain (start of every level).** The AI calls a cloud LLM API.
  - It works as long as **any** infected node can open an `ai` connection to the internet.
  - It allows 3 decisions per in-game day, and every decision adds noise at the gateway.
  - When any timer reaches stage 2, defenders block outbound AI traffic, and the remote brain is **cut off**.
- **Local brain.** With the *Local inference* skill, the player can use *Host brain* to move the brain onto a node with at least 10 CU.
  - It allows `1 + ⌊node CU / 10⌋` decisions per day: 2 on a GPU workstation, 6 on the GPU server.
  - It is quiet.
  - If the brain node is isolated or cleaned, the brain is lost.
- **Headless.** Without any brain, no actions are possible. Standing orders keep running, so `spread` nodes behave exactly like a static worm. The lesson: an AI-worm without its LLM is just a worm.

### 7.10 AI-worm skills & tools (shop)

Skills and tools are bought with compute from the wallet. They are **permanent for the whole campaign**. The shop is open on the AI-worm level selection and during a level (the game pauses).

```ts
interface Skill {
  id: SkillId;
  name: string;
  category: 'ability' | 'role' | 'passive' | 'tool';
  cost: number;                  // CU
  requires?: SkillId[];          // prerequisites (small skill tree)
  availableFrom?: number;        // AI-worm level index from which it appears in the shop
  grants:
    | { action: AiAction['kind'] }
    | { role: NodeRole }
    | { modifier: { noise?: number; yield?: number } }
    | { exploit: VulnId };       // tools: n-day exploits
  info: string;                  // the real-world concept it teaches
}
```

**Draft catalog** (costs are placeholders for balancing):

| Skill / tool | Category | Cost (CU) | Requires | Grants | Teaches |
|---|---|---|---|---|---|
| Recon, Exploit | ability | owned from the start | — | Basic actions | Reconnaissance, exploitation |
| Self-replicating prompts | ability | 40 | — | *Inject prompt*; use of `prompt` vulnerabilities | Prompt injection, zero-click spreading through AI apps |
| Local inference | ability | 60 | — | *Host brain* | AI needs GPUs; local vs. cloud models |
| Polymorphism | ability | 80 | — | *Mutate* | Signatures vs. adaptive malware |
| Router takeover | role | 50 | — | *Open firewall*; `edgeControl` | Network devices are computers too |
| Credential theft | role | 60 | — | `domainControl` | Why AD is the "keys to the kingdom" |
| Deployment hijack | role | 60 | — | `softwareDeploy` | Abusing legitimate admin tools |
| Supply-chain poisoning | role | 80 | — | `codeHub` | Supply-chain attacks |
| Vulnerability research | ability | 150 | Local inference | *Research* | AI-assisted vulnerability discovery |
| Low profile | passive | 40 | — | −25 % noise | Stealth |
| Efficient scheduling | passive | 50 | — | +25 % compute yield | Resource abuse (e.g. cryptomining) |
| Exploit kit: printers / TVs / routers / VPN | tool | 10–20 each | — | n-day exploit (Inkblot, Static, Overpass, Backchannel) | Old vulnerabilities are cheap and still work on unpatched devices |

### 7.11 Scenario

A scenario is one company network. Several levels can share a scenario.

```ts
interface Scenario {
  id: ScenarioId;
  name: string;
  segments: Segment[];
  nodes: NodeDef[];
  links: Link[];
}
```

### 7.12 Levels & player progress

```ts
interface LevelDef {
  id: LevelId;
  mode: Mode;
  index: number;                     // order within the mode
  title: string;                     // "Firewall directions" / "Inbox"
  teaches?: ConceptId[];             // worm: concept(s) this level introduces
  briefing: string;
  scenario: ScenarioId;
  zeroDay: VulnId;                   // the vulnerability "we discover" at the start
  entryPoints: NodeId[];             // patient-zero candidates (one = fixed)
  computeGoal: number;               // CU to earn in one run: worm → played, AI-worm → next level unlocks
  tuning?: Partial<Tunables>;        // per-level balancing instead of a global difficulty (§11)
  // worm
  build?: { budget: number; options: BuildOption[] } | { fixed: MalwareBuild };
  nDays?: VulnId[];                  // offered as build options
  // AI-worm
  shopUnlocks?: SkillId[];           // skills/tools that appear in the shop from here on
}

interface PlayerProgress {           // stored locally, no account
  worm: Record<LevelId, { played: boolean; bestEarned: number }>;   // played = goal reached once
  aiWorm: {
    unlockedIndex: number;           // highest unlocked level
    wallet: number;                  // CU available to spend
    skills: SkillId[];               // owned skills and tools (permanent)
    bestEarned: Record<LevelId, number>;
  };
  settings: { sound: boolean; haptics: boolean; reducedMotion: boolean };
}
```

Rules:

- **Both modes are open from the start.** A player can begin with the worm tutorial or go directly to the AI-worm.
- **Compute goal:** both modes measure success the same way: the compute **earned** in one run against the level's `computeGoal`.
- **Worm:**
  - Every level is available from the start.
  - As soon as `earned ≥ computeGoal`, the level is marked `played`. This is saved at once, and the level selection **highlights** it. The run continues until it ends (§8.7).
  - A run that ends below the goal doesn't count as played. Its best result is still shown on the card.
- **AI-worm:**
  - Only levels up to `unlockedIndex` can be played.
  - As soon as `earned ≥ computeGoal`, the next level is unlocked. This takes effect immediately and is saved at once. A banner announces it, and the player can **keep going** to earn more or leave the level.
  - Spending compute on actions or skills doesn't reduce progress towards the goal: earning and spending are counted separately.
  - **All earned compute stays in the wallet**, even when the AI-worm is eradicated. A player who is stuck can replay, buy skills and try again (proposal, §12).

#### 7.12.1 Worm levels: one concept each (to be designed)

Each worm level will be designed individually later. This list of candidate concepts is only a starting point:

| # | Concept | Idea |
|---|---|---|
| 1 | Nodes & software stacks | A node is vulnerable only if it runs the affected software |
| 2 | Vulnerabilities & exploits | Reliability, zero-days |
| 3 | Segments | LANs, and pivoting because there is no transit |
| 4 | Firewall directions | Who may *initiate* a connection |
| 5 | Channels (ports) | Only certain services are allowed through |
| 6 | Monitoring & detection | Noise, suspicion, aggressiveness vs. stealth |
| 7 | The response timeline | Detection → analysis → disclosure → CVE → patch |
| 8 | Patch cadence & IoT | Printers and TVs never patch; n-days still work |
| 9 | Key servers | AD, management and git roles |
| 10 | Computing power | GPU servers; a bridge to the AI-worm |

Every worm level needs a compute goal that is reachable once the player understands the level's concept (values TBD with the level design).

#### 7.12.2 AI-worm campaign (draft arc)

| # | Title | Focus | Compute goal |
|---|---|---|---|
| 1 | First thoughts | Recon, targeted exploits, standing orders, compute as currency | 100 CU |
| 2 | Inbox | AI assistants everywhere: self-replicating prompts | 250 CU |
| 3 | Dev team | GPU workstations: local inference, the brain | 500 CU |
| 4 | SOC | Strong monitoring: polymorphism, going quiet | 800 CU |
| 5 | The cluster | GPU servers behind strict segmentation: router takeover, vulnerability research | 1500 CU (finale) |

### 7.13 Run state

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
  level: LevelId;
  tick: number;
  speed: 0 | 1 | 2 | 3;        // 0 = paused
  nodes: Record<NodeId, NodeState>;
  links: Record<LinkId, { aToB: Rule; bToA: Rule }>;  // current rules (can change)
  malware: MalwareBuild;
  ai?: AiWormState;
  timers: Record<VulnId, VulnTimer>;
  defender: DefenderState;
  compute: {
    rate: number;              // CU per day right now
    earned: number;            // earned in this run → compared with the compute goal
    peak: number;              // highest rate (debrief)
  };
  goalReached: boolean;
  log: GameEvent[];
  outcome?: 'eradicated' | 'incidentClosed' | 'left';
}
```

The AI-worm wallet lives in `PlayerProgress` (§7.12). During a run, earnings and spending update it directly.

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

### 7.14 Events & info cards

```ts
interface GameEvent {
  tick: number;
  type: 'infection' | 'detection' | 'stage' | 'patch' | 'isolation' | 'cleanup'
      | 'goal' | 'unlock' | 'ai' | 'system';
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

1. **Compute:** update the compute rate. On the hour that closes each day, add it to `earned` (both modes) and to the wallet (AI-worm only).
2. **Malware acts.**
   - Worm: automatic attempts per infected node (§8.3).
   - AI-worm: finish due tasks, then run the standing orders.
3. **Resolve infections and noise** (§8.3, §8.4).
4. **Detection:** suspicion ≥ 100 marks the node as detected, adds evidence and raises the alert level.
5. **Timers:** add evidence and time, then apply the effects of any stage reached (§7.7).
6. **Defender:** isolate detected nodes, reimage isolated nodes, roll out patches (§8.5).
7. **Events:** append to the log, update the ticker and show any new info cards.
8. **Check** the compute goal and the end of the level (§8.7).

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
- T can reach the mail hub on `mail`, because T fetches its mail from the hub.

This one rule covers both mail-server worms and self-replicating prompts.

### 8.3 Infection attempt

```
valid = T runs v.software
      ∧ v ∉ T.patched
      ∧ reachable(S, T, v.channel)          (mail: relay rule)

p     = v.reliability × AI bonus (§7.9)
```

- **Worm attempts per infected node per tick:** `aggression + 1`. Targets are chosen by strategy:
  - `random`: any node in a reachable segment, whether or not the attempt is valid;
  - `local`: same segment first;
  - `hubs`: servers first.
- **AI-worm:** the *Exploit* action targets one known node. Nodes with standing order `spread` scan like a worm (`random`, aggression 1).
- **Invalid attempts** (wrong software, blocked channel) still create **noise on the source node**. This is blind scanning.
- **Roles** (§7.4.2) create extra attempts that don't need a vulnerability: `credentials`, `deployment` and `supplyChain`.

### 8.4 Noise, suspicion & detection

```
noise                    = v.noise × (1 + aggression) × (1 − 0.25 × stealth)
suspicion(node)         += noise × monitoringFactor[node.monitoring]   // source and target
suspicion(via)          += noise × monitoringFactor[via.monitoring]    // cross-segment, monitored link
compute noise           : +0.1 × node CU × monitoringFactor per day    // every producing node
daily decay             : −5 per day (×3 on standing order quiet)
signature known (stage 2, same version): +10 × monitoringFactor per day on every infected node
```

- At **suspicion ≥ 100** the node becomes **detected**. The vulnerability timer that infected it gains 1 evidence, and `alert` rises by `5 × (1 + value)`.
- **Unmonitored nodes** (printers, TVs) are never detected. They are realistic safe havens, which the debrief points out.
- **Compute noise** makes GPU machines lucrative but risky: running the GPU server at full load will eventually be noticed. In AI-worm mode the player can switch a node to `quiet`; a worm can't.

### 8.5 Defender: isolation, cleanup, patching

- **Isolation:** from stage 1 of any timer, detected nodes are isolated within a few hours. Isolated nodes can't act and can't be reached.
- **Cleanup:** from stage 2, the IT team reimages up to `cleanupPerDay` isolated nodes per day (base value in §11.1), highest value first. A reimaged node is clean and receives every patch already released.
- **Patch rollout:** from stage 5, each node is patched after its cadence delay ± 50 % (§11.1). A node with `never` cadence is never patched.
- **Alert level** scales `cleanupPerDay` and shortens the time-based stages (§11.1).

### 8.6 AI-worm specifics

- Actions are queued per node; one action per node at a time. Cost is paid at the start of an action, and noise is applied at its end.
- **Fog of war:** the AI knows patient zero, its segment, and whatever *Recon* reveals. Exploits need a known target.
- **Infected AI assistants** spread the self-replicating prompt automatically. At most one attempt per day per assistant, through the mail relay, at low noise. It is a "worm inside the AI-worm".

### 8.7 End of a level

| | Worm level | AI-worm level |
|---|---|---|
| **Goal reached** (`earned ≥ computeGoal`) | The level is marked **played** at once (banner); the level keeps running | The **next level unlocks** at once (banner); the level keeps running |
| **Ends when** | The player leaves, eradication or incident closed | Same |
| **Eradicated** | No node is infected and running (all are clean or isolated) | Same |
| **Incident closed** | Every vulnerability the malware has used is at stage 6, and there has been no new infection for 10 days | Same |
| **Afterwards** | Played levels are highlighted; best compute saved | Earned compute stays in the wallet; best result saved |
| **Score** (debrief) | Compute earned vs. goal, days survived, peak infected nodes, stealth (share never detected) | Compute earned vs. goal, days survived, stealth |

---

## 9. Example scenario

**"Example Corp" (25 nodes).** This is a reference network for testing the rules and a candidate for an AI-worm level. The worm tutorial levels will use smaller networks, each focused on one concept.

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

As an AI-worm level, the compute goal could be 500 CU.

The scenario contains several intended stories, which make good hints:

- **Worm, "stuck in the DMZ".** The worm uses *Postmortem* to infect `mail-01`. The DMZ can only reach the server LAN on `db` and `directory`, so the worm goes nowhere unless the build also carries *Keymaster*. Keymaster takes it to `ad-01`, and the `domainControl` module then opens every client. Lesson: segmentation works, and worms must be planned in advance.
- **Printer pivot.** An infected developer machine can reach office printers on `print` and infect them with the n-day *Inkblot*. From there, a PC exploit such as *Floodgate* reaches every PC in the segment (internal rule `'*'`), and nobody monitors printers.
- **AI-worm, "follow the GPUs".**
  1. *Parrot* is a prompt injection mailed to `mail-01`'s AI assistant. It needs the *Self-replicating prompts* skill.
  2. The self-replicating prompt reaches the developer laptops' assistants through the mail relay.
  3. *Local inference* and *Host brain* on `ws-01` (10 CU) give a quiet brain with 2 decisions per day. Alternatively the AI keeps the remote brain for now.
  4. With *Vulnerability research*, the AI finds a zero-day in `mlRuntime` (seen on `ws-01`) and exploits `gpu-01` over `ai`.
  5. It hosts its brain on `gpu-01` (6 decisions per day) and harvests 50 CU per day, carefully, because of compute noise.

  Lesson: AI-worms need compute and can adapt, but every new vulnerability starts a new timer.

---

## 10. Educational layer

### 10.1 Mode explanations

Shown in Menu → Modes and before the first level of each mode: the comparison table from §5, a 3-step illustration per mode, and one real-world reference.

### 10.2 Info cards (first occurrence)

Short (≤ 60 words), plain-language cards. They pop up the first time something happens, can be dismissed with one tap, and are collected in the glossary.

| Trigger | Card |
|---|---|
| First worm level | What is a worm? |
| First AI-worm level | What is an AI-worm? The LLM as the brain |
| Discovery card | What is a vulnerability? What is a zero-day? |
| First infection via `remote` / `prompt` | Exploits vs. prompt injection |
| First invalid attempt | Why blind scanning is noisy |
| First blocked channel | Firewalls and segmentation |
| Each timer stage (§7.7) | One card per stage: detection, analysis, disclosure, CVE, patch, rollout |
| First infected printer or TV | Why IoT devices are rarely patched or monitored |
| First role used (AD, mgmt, git) | Why attackers target these servers |
| First compute earned | Why attackers want computing power, and why AI needs GPUs |
| Remote brain cut off, first *Host brain*, *Research*, *Mutate* | Cloud vs. local models, AI-assisted vulnerability discovery, adaptive malware |
| Each skill bought | The real-world concept behind it (from the skill's `info`) |

### 10.3 Debrief

- **Timeline chart:** infected nodes (and, for the AI-worm, compute earned) over time, with the stages of every response timer overlaid.
- **"What would have stopped this?"** Generated from the run, e.g.:
  - the printers sat in the same segment as the PCs;
  - `tv-01` was never patched;
  - the AI assistant answered external mail automatically.
- **Score summary** (§8.7). The worm debrief points to the AI-worm campaign, and the AI-worm debrief points back to the worm level that teaches the relevant concept.

### 10.4 Background reading (to curate)

- Morris II: Cohen, Bitton, Nassi — *"Here Comes the AI Worm: Unleashing Zero-click Worms that Target GenAI-Powered Applications"* (2024).
- Papers of the institute: **TBD** (`<paper links>`).

---

## 11. Tunables (initial values)

There is no global difficulty setting. These values are the defaults; a level can override any of them (`LevelDef.tuning`, §7.12), so difficulty is part of level design.

### 11.1 Defaults

| Parameter | Value |
|---|---|
| Tick | 1 in-game hour |
| Speed 1× | ≈ 10 s per in-game day (2×, 3×, pause) |
| `monitoringFactor[0..3]` | 0, 0.5, 1, 2 |
| Suspicion decay | −5 per day (×3 on standing order `quiet`) |
| Compute noise | 0.1 × node CU × monitoringFactor per day |
| Signature pressure | +10 × monitoringFactor per day |
| Evidence threshold (stage 0 → 1) | 2 detected nodes |
| Stage delays (2 → 3 → 4 → 5) | 3 d, 2 d, 7 d, 10 d |
| Stage pressure | −5 % duration per detected node (max −50 %); −10 % per detected node with value 3 |
| Patch delay after release: fast / normal / slow / never | 0 d (workaround already applied) / 3 d / 14 d / ∞, each ± 50 % |
| Cleanup per day (base) | 2 nodes, scaled by alert level |
| Remote brain | 3 decisions per day, +3 noise at the gateway per decision |
| Local brain | 1 + ⌊CU / 10⌋ decisions per day; needs node CU ≥ 10 |
| Worm build budget (default) | 10 points |
| Compute goals | Worm: per level, TBD with the level design. AI-worm: 100 / 250 / 500 / 800 / 1500 CU (draft, §7.12.2). |

---

## 12. Open questions / to be continued

1. **Working title and branding.**
2. **Worm level design:** each level individually (§7.12.1 is only a candidate list), including network size, build options and compute goal.
3. **Farming:** all earned compute is kept, even after a loss, and levels can be replayed. Do replays need diminishing returns? Should skills be refundable (respec)?
4. **AI-worm level design:** the arc in §7.12.2 is a draft; networks and goals per level are still open.
5. **Fog of war in worm mode:** show the full map, since the player is a spectator after release? Or keep the fog for consistency?
6. **Worm mode engagement:** after release the player only watches. The tutorial levels should therefore be short; fast-forward is available.
7. **AI-worm controls:** per-node micro-management versus standing orders; which events auto-pause; real-time versus turn-based.
8. **Sound design.**
9. **Content of the institute and paper links** (§4.2, §10.4).
10. **Languages** beyond English.
11. **Tech stack:** not decided. Constraints: static hosting, no backend, progress in local storage, smooth on low-end phones with ≤ 50 nodes on screen.

*To be continued.*
