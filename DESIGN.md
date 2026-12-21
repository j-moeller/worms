# Design Document — Educational Worm Game (working title TBD)

> **Status:** Draft 0.9 · **Focus:** the data model (§7) and the rules that operate on it (§8).
> **Touch controls** (0.9, *built in the prototype*): there is no machine menu any more (§4.6, §7.9.6).
> - **Tap** a copy: its compute ring builds and a slim **strip** replaces the defenders' bar: name, type and cluster, compute power with the cluster's setting, suspicion. Other machines only bounce.
> - **Hold** a copy: it glows and trembles; held on, the map **zooms into it** and the inside of the machine opens (a blank placeholder for now, with a way back). The game waits inside. *Being tried out:* this replaces the hold fan for now (Stealth, Recon, and Attack for attacks without a target; swipe onto a class, then onto a skill, and let go to run it), which stays in the prototype behind a switch.
> - **Swipe** from a copy onto a machine: an **attack order**. The cluster works on the machine whenever it is ready until it is taken: it discovers its vulnerabilities, exploits a hole it can reach (again after a miss), or researches a new hole in its software.
> - **Swipe** from a copy over other copies: they are **linked** to the first copy, which becomes a message board. Clusters no longer form by themselves: only linked copies are one cluster.
> - **INFECT** (level start and tutorial): the button starts empty and fills while held; full, it turns into the same red glow, which the player drags onto the marked machine (§4.5). There is no "click me" any more.
>
> **Colour** (0.9, *built in the prototype*): colour plan B (*quiet map, loud signals*, `css/styles/plan-b.css` on top of plan A) is the default style, and compute is **red** like the worm: green is gone. Heat is the red fill of a machine's icon in every plan (no longer yellow in plans A, B and C). The palette button at the bottom right still switches to the original style or plans A and C.
>
> **Mutate learns skills** (0.9, *built in the prototype*): there is no wallet and no shop any more. *Mutate* opens the skill tree: the cluster splits into two new strands as before, and the **whole worm** learns the picked skill at once. The cluster pays for it with its recharge: Mutate's cost plus a tenth of the skill's price. Compute no longer carries over between levels; learned skills do. The **Skills** screen between levels only shows what the worm has (§7.10).
>
> **New in 0.9: clusters** (§7.9.6). *Built in the prototype.*
> - The player no longer manages single copies but **clusters**: all copies that can reach a message board. A copy without a board is a cluster of one.
> - Each cluster has **one prompt**, **one compute setting** and **pooled compute**. Every skill needs a **minimum capacity**: enough compute in the cluster.
> - A single machine can only **lie low**. A board that lies low stops relaying, so its cluster breaks up until it is done.
> - **Mutate** (was Recode) gives the whole cluster **two new strands**, divided over its machines. One analysis can then only wipe out half of the cluster.
> - Firewalls, closed hops and machines taken offline split clusters; several boards keep a cluster together.
> - **Heat is called suspicion** in the game (menus, help, skill texts): how close the defenders are to noticing a machine. The rules are unchanged; this document and the code still call the value *heat* (§8.4).
>
> **In 0.8: heat, alert stages and strands** (§7.9.1, §7.9.5, §7.15, §8.4)
> - **Heat per machine** replaces suspicion and the daily checks. Every machine that runs the worm has a heat bar. Compute, network activity and how closely the machine is watched fill it; only **Lie low** cools it, slowly. A full bar: the machine is **taken offline** for inspection, and the copy on it is lost.
> - **Alert stages** replace the investigation meter and the Contained bar: *Normal activity*, *Suspicion raised*, *Malicious behaviour detected*, *Alert*, *Ultima ratio*. An alert value only ever rises, so a stage once reached stays. The bottom bar shows the value as one continuous bar with a vertical marker at each stage, and the stage's name.
> - **Strands** replace variants. When a machine is taken offline, the security team analyses the worm's strand on it. A countdown with the strand's name appears top right; when it runs out, every copy of that strand is deleted from the network.
> - **Recode** (was Mutate) is a start skill. It costs a lot of compute and turns this one copy into a new strand, which its offspring inherit.
> - **Lie low** is a start skill again and the root of the stealth tree: an **action** that lasts 4 days. The copy uses no compute and cannot do anything else until it is done; its machine cools by 8 heat a day. The compute settings are Low / Medium / High. The classic worm always runs on High.
> - **Prompt bubbles** appear, then slowly fade away; afterwards a small **brain badge** next to the eye badge marks the copy as waiting. The machine-type key above the map is gone (the holes legend stays).
> - The round ends when no copy is left or the player leaves. The number of active copies is shown top right.
>
> **In 0.7:**
> - Every skill belongs to one of four **classes**: attack, stealth, reconnaissance, coordination.
> - **LLM prompts replace timed decision events.** Every copy waits for its own prompt; the player may pick **any carried skill**. The skill takes effect **at once**; then the copy **recharges**: it gathers the skill's **cost in compute** before its next prompt. No timer, no random picks.
> - The player chooses which skills the worm **carries** on a Skills screen before the level. Every skill beyond four makes the worm heavier: more suspicion, less reliable replication.
> - **Board traffic is visible:** packets travel between copies and their message boards, more of them the more compute a copy or network brings in.
> - **Strict firewall rules** (countermeasure, AI-worm): shortly after *Found*, board traffic between segments is blocked. Board networks fall apart into per-segment pieces. The new attack skill **Exploit firewall** punches a hole for a few days.
> - **Screens (prototype):** a small two-pane start screen (Tutorial / AI-Worm); the Skills screen is an icon skill tree with one tab per class and no carry choice (every owned skill is taken along); there is no briefing: a level starts on its map, and the player infects patient zero as in the tutorial (hold INFECT until full, drag its glow onto the machine; §4.5); a tapped copy shows a slim strip: icon, name, type, cluster, compute power and suspicion. Tutorial levels use a fixed build (§4.1, §4.5, §4.6).
> - **Plainer skill names** for players without an IT background: Mutate (was Re-code), Steal passwords, Spread on its own, Trick AI assistant (was Self-replicating prompt), Printer / Smart TV / Router exploits. New skills: **Become admin** → **Fake logs** (stealth) and **Encrypt traffic** (coordination) (§7.10).
> - **Two-step reconnaissance and map targeting (AI-worm):** *Discover hosts* reveals machines (fog of war); *Discover vulnerabilities* then shows the holes on known machines in this and linked segments. Exploit and Trick AI assistant only reach machines whose vulnerabilities were discovered. The player swipes from a copy onto the target; the cluster then attacks it until it is taken (§4.6, §7.9.6, §7.10).
> - **Map:** network segments are dashed boxes; every known vulnerability has a colour, and clean machines show a dot for each hole the worm could use there (hollow once patched). No countdown clocks on the map (§3.3, §3.5).
> - **Detection is a daily draw.** A machine's suspicion is the **chance** that the defenders notice something when they look at it once a day. Suspicion has two parts:
>   - a **base** that follows the compute in use right now;
>   - **activity** from network interaction (exploits, recon, mail, board traffic). Activity fades a little every day, until the worm is *Found*: from then on the defenders watch all network traffic, and it stays.
>
>   Each notice moves the investigation forward. A copy noticed twice within a few days is **detected**. There is **no base rate**: a worm with every copy turned off is never noticed, but it also earns nothing.
>
> See §5.2, §7.9.2, §7.9.3, §7.10, §7.15 and §8.4.
>
> **In 0.6:**
> - Once the worm is **found**, one **Contained bar** runs. *Mutate* and every newly found CVE push it back. When it is full, the round ends.
> - CVEs are the worm's way of moving, and patches take them away again.
> - Message boards raise compute income.
> - New skills: Decoy, Ticket flood, Mail to spam.
>
> See §6, §7.9.3 and §7.15.
>
> **Since 0.4:** the AI-worm is decentralised. The player sets the compute of each infected node and answers timed **decision events** (random choice after 30 s). Findings spread through **message boards**, offspring can **mutate** against signatures, and **compute links** are a first draft (§5.2, §7.9, §7.10).
> **Since 0.3:** every level has a compute goal; both modes are open from the start; there is no global difficulty setting.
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
- **AI-Worm:** a campaign. The player is the LLM inside every copy of the worm: they set how much computing power each infected machine uses and make the worm's decisions. Computing power unlocks levels; mutating clusters learn new skills.

The genre is the only inspiration. The game has its own name, art, terminology and mechanics.

### 1.1 Learning goals

After playing, a player should be able to explain:

1. **What a worm is:** a self-replicating program that spreads automatically by exploiting vulnerabilities in reachable machines, without human help. Its behaviour is fixed when it is built.
2. **What an AI-worm is**, and how it differs from a classic worm: it *decides and adapts* instead of following a fixed program. It needs **computing power (GPUs)** to do so, and it can spread through AI-powered applications with self-replicating prompts. It is **decentralised**: every copy thinks for itself, and what one copy learns has to travel through the worm's own communication network.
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

The game is **dark mode only**. The look is malicious and toxic, like a lab gone wrong seen through a terminal. Screens are mostly black, and colour is reserved for signalling state. Subtle glows are allowed, and an optional scanline or noise texture. Colours stand for blood (red: the worm, its spread and its compute) and danger (yellow).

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
| `poison` | `#FF4D5E` | "Our" computing: compute (CU), the compute ring, board traffic, owned skills, the **AI-Worm** pane. Since 0.9 the worm's red (`blood-light`); it was green `#4CE36B` |
| `poison-dark` | `#7A0E1C` | Glows, board links, compute selector (was green `#1F6B30`) |
| `danger` | `#FFC233` | Warnings, heat, response timers |
| `ice` | `#4FC3F7` | **Defender only** (patches, isolation, cleanup). Used sparingly as the cold counterpart. |
| `idea` | `#D58CFF` | **LLM prompts only**: the bubble next to a copy that waits for a prompt, and the classes in the hold fan that can run a skill now. Light purple-pink so it never reads as a node. |
| `idea-dark` | `#2A1533` | Fill of the prompt bubble and the skill buttons |
| `hole-1` … `hole-7` | `#FF9F45` orange, `#36D6B5` teal, `#8C9BFF` periwinkle, `#F2EEE6` white, `#FF8FB8` pink, `#C8A27A` tan, `#B7E46B` lime | **Holes (attack vectors) only**: one colour per vulnerability the worm knows, in the order it learns them (§3.3). Chosen to stay clear of red, yellow, ice blue and purple, which already have a meaning. |

Rules:

- **Red** means "the worm": it spreads and it computes (green until 0.9), **purple-pink** means "a copy is waiting for you to decide", **yellow** means "they are on to us" and **ice blue** means "they fight back". The hole colours only ever name a vulnerability.
- Small text is never set in `blood`; use `blood-light` instead. Light text on a `blood` fill is fine (contrast ≥ 4.5 : 1).

### 3.3 Node state encoding

State is shown by **colour and shape**, never by colour alone, so it stays readable for colour-blind players.

| State | Colour | Shape / badge |
|---|---|---|
| Unknown (fog of war, AI-worm) | `line` at 40 % opacity | Dashed outline, no icon detail |
| Clean | `line` outline, `text-muted` icon | — |
| Infected | `blood` fill | Pulsing ring |
| Heat rising | `blood` fill rising from the bottom of the icon | Empty at 0 %, full at 100 % (test, 0.9: swapped with the compute setting) |
| Watched | Infected colours | Eye badge while its segment is watched (§7.15.2) |
| Taken offline (inspection) | `ice` outline | Greyed out; links greyed out |
| Patched / immune (for the selected vulnerability) | `ice` | Shield badge |
| Offline (segment shut down) | Like *taken offline* | — |
| Lying low (AI-worm) | Infected colours | Moon badge, lower left (§7.9.6) |
| Held copy with its fan open (AI-worm) | It stays bright | The rest of the map darkens while the fan is open |
| Message board (AI-worm) | Infected colours | Antenna badge; thin dashed lines to the nodes that sync with it |
| Compute setting | `poison` | Ring of three segments around the node, from the top, clockwise: Low lights one, Medium two, High all three; all dark while it lies low. A classic worm is always at High. |
| Waiting for a prompt (AI-worm) | `idea` | Thought bubble that fades away after a few seconds, then a brain badge next to the eye badge (§3.5) |
| **Hole** (clean machine, a vulnerability the worm knows) | `hole-n` | Small dot on the heat ring, lower right; one per vulnerability. **Hollow** once that machine is patched. Shown only on clean machines that the worm can see; in AI-worm mode only once a copy has run *Discover vulnerabilities* there. |

**Network segments** are dashed rounded boxes behind the machines, with the segment's name on the top border. Routers between segments sit outside the boxes. The layout keeps each segment a compact cluster and the boxes apart.

**Holes legend** (top of the game screen): one entry per vulnerability the worm knows, with its colour, its name and the number of visible machines still open. When every such machine is patched, the entry is struck through. There is no machine-type key. In the menus (prompt options, a machine's software, what a copy knows, the defenders' vulnerability list) every vulnerability name carries its dot.

*Distribution in AI-worm mode:* the dots show what the **whole worm** knows. Each copy only uses what it knows itself; message boards share findings between copies once a day (§7.9.3). A new zero-day from *Research* gets a new colour at once, but only the copy that found it can use it until a board spreads it.

### 3.4 Typography & icons

- **UI text:** a neutral sans-serif (e.g. Inter). **Numbers, logs and the news ticker:** a monospace font (e.g. JetBrains Mono). Fonts are self-hosted.
- **Icons:** simple line icons, one per node type (§7.4) and one per channel (§7.2). Compute and currency use a lightning icon: ⚡ CU.

### 3.5 Motion & feedback

- The INFECT button pulses slowly, like a heartbeat.
- A new infection sends a short red "ink bleed" along the link. Detection makes the node flash yellow, and a patch sweeps it with blue.
- Each unit of compute earned floats up as a small red "+CU" towards the counter.
- A copy that starts waiting for a prompt shows a small purple thought bubble next to it, which slowly fades away after about 2 seconds; from then on a small brain badge next to the eye badge marks the copy as waiting. After a skill the badge disappears while the copy recharges (or lies low), and a new bubble appears when it is ready. There are **no countdown clocks on the map**; while a copy recharges, its fan shows its skills greyed (*recharging*).
- Haptic feedback (Vibration API) on important events, where available.
- When the system setting `prefers-reduced-motion` is on, pulses and animations are replaced by static badges.

---

## 4. Screens & navigation

```
Start screen ──▶ Tutorial levels ──▶ Play ──▶ Debrief ──▶ back to Tutorial levels
     │                                                                  (level now highlighted)
     ├─────▶ AI-Worm levels ──▶ Play ──▶ Debrief ──▶ back to AI-Worm levels
     │            │                                             (compute added; next level unlocked)
     │            └──▶ Skills (tree)
     └──▶ Skills (tree)
```

### 4.1 Start screen

> **Prototype (landscape):** two small square panes side by side in the middle of the screen, **Tutorial** and **AI-Worm**, both red. Each shows only its picture, centred, and its title, centred: no tagline, no description, no progress line. At the top: the logo, **Skills** (brain icon) and the menu. The sketch below is the earlier portrait draft.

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
│ ║  AI-WORM                     ║ │  red accent (poison)
│ ║  You are the LLM.            ║ │
│ ║                              ║ │
│ ║  Level 2 / 5                 ║ │  campaign progress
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

AI-worm levels are **sequential**. A level unlocks once the player has **earned enough compute in the previous level** (§7.12). The entry to the **Skills** screen sits at the top.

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

The **Skills** screen (brain icon; on the start screen and the AI-Worm level selection) is a **skill tree**:
- One **tab** per class (§7.10): attack, stealth, reconnaissance, coordination.
- Each tab is a tree of **icons only**. The start skill of the class is the root (owned from the start); every other skill hangs below the skill it builds on and can be learned once that one is owned. Owned skills are solid red, learnable ones dashed, locked ones dim with a lock.
- Between levels the screen only **shows** the worm's skills: nothing can be bought. Skills are learned in a level, by *Mutate*: it opens the same tree over the map (the game waits), and the picked skill joins the whole worm at once (§7.9.6).
- Tapping an icon shows its **title and description** (and *Owned*). In the Mutate tree, a learnable skill also shows Mutate's cost with it and **Learn**.
- There is no carry choice: the worm takes **every owned skill** into a level. The payload weight (§7.10) therefore counts owned skills: every skill beyond the six start skills adds heat and lowers the replication chance, so learning is the trade-off.

| Class | Tree |
|---|---|
| Attack | Exploit → Trick AI assistant, Steal passwords, Spread on its own, Printer exploits → Smart TV exploits, Router exploits → Exploit firewall |
| Stealth | Lie low → Mutate → Low profile; Lie low → Become admin → Fake logs; Lie low → Ticket flood → Decoy; Lie low → Mail to spam |
| Reconnaissance | Discover hosts → Discover vulnerabilities → Research vulnerability |
| Coordination | Message board → Efficient scheduling, Encrypt traffic |

### 4.5 Level briefing

> **Prototype: no briefing.** Tapping a level opens the game at once. The game waits: patient zero still looks clean, and **INFECT** rises at the bottom of the map, empty (dark, with a red outline). Held down, it fills with red from the bottom up, like a machine's compute; let go early and it empties again. Full, it turns into the red glow of the touch controls, which follows the finger, and patient zero is marked as in the tutorial's first infection (a still ring with a pulse behind the machine). Over the machine the glow snaps on; let go there and it sinks in and the machine is hit. Let go anywhere else and the glow flies back into the button, which empties. On a keyboard, holding Enter or Space fills the button and the glow goes to the machine by itself. For an AI-worm the machines it can see appear around it after the hit. Only then does the clock run. The engine places patient zero as before; the wait is shown only on the map. There is no build step and no skill editing: Tutorial levels start with a **fixed build** (`LevelDef.preset`, the build that wins the level), AI-Worm levels with every owned skill. The sketch below is the earlier draft.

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
| 3 | **Play:** the worm runs on its own; the player watches. | **Play:** the player sets the compute of each infected node and answers the LLM prompts of its copies (§7.9). |
| 4 | **Debrief** (§10.3). The level is highlighted if the compute goal was reached. | **Debrief.** The next level is unlocked if the goal was reached. Skills learned in the level stay with the worm. |

### 4.6 Game screen (draft)

```
┌──────────────────────────────────┐
│ ⚡ 34 CU            Day 12  ☣ 7  ⎋ │  compute · day · active copies · leave
│ Postmortem ◉─◉─◉─○─○─○  CVE soon │  response timer per active vulnerability (collapsible)
│ Parrot     ◉─○─○─○─○─○           │
│ Goal ▓▓▓▓▓▓░░░░ 160/250 CU       │  progress towards the level's compute goal
│                   Alpha ▓▓▓░ 4 │  strand under analysis: countdown, copies (§7.15.2)
│                                  │
│        ┌ network map ┐           │  segments as rounded regions, nodes as icons,
│        │  pan / zoom │           │  links as lines with lock badges
│        └─────────────┘           │
│                                  │
│ Defenders  Suspicion ▓▓▓▓|░░|░░|░ │  stage name + alert bar with stage markers (§7.15.1)
├──────────────────────────────────┤
│  node sheet: mail-01 · infected  │  bottom sheet: node details, stack,
│  compute ○Low ●Medium ○High      │  compute setting (AI-worm, §7.9.1)
└──────────────────────────────────┘
```

**Strip (prototype).** Tapping a machine the worm runs on, or a cluster's prompt bubble, selects the machine while the game keeps running: its compute ring builds, and a slim strip takes the place of the defenders' bar at the bottom (so it covers no machine). It shows only:
1. icon, name and type, and the **cluster** (§7.9.6): *N copies · capacity CU · strand* (a classic worm: its strand);
2. **compute power** (a bar for the share of the machine's capacity in use, full at High) with the cluster's Low / Medium / High selector (a classic worm: locked at High);
3. **suspicion** (§8.4).

Skills are not in the strip: they are in the **hold fan**, and attacks and links are swipes (§7.9.6, *Controls*). Tapping any other machine shows nothing; it only bounces. A tap elsewhere, or Escape, closes the strip.

The compute ring (§3.3) shows only around the selected machine.

No heat breakdown, software list, network details or explanatory text; holes are on the map (§3.3).

**LLM prompt (AI-worm, §7.9.2).** The prompt is the hold fan (§7.9.6, *Controls*); while the cluster recharges (or lies low) its skills are greyed. The earlier single-list draft:

```
┌──────────────────────────────────┐
│ ▭ ws-01                        ✕ │
│ Developer workstation            │
│ ◎ ATTACK                         │
│ │ ● Exploit             ⚡6 ≈1.2 d│  one button; then pick the target
│ │   2 machines                   │  on the map (viable ones ringed)
│ ◌ STEALTH                        │
│ │ Mutate               ⚡65 ≈ 3 d│
│ │ Mail to spam (mail server)    │  greyed out, with the reason
│ ⌕ RECONNAISSANCE                 │
│ │ Research in mlRuntime ⚡40 pool │
│ ⋔ COORDINATION                   │
│ │ Promote to board      ⚡8 ≈1.6 d│
└──────────────────────────────────┘
```

---

## 5. Game modes & progression

| | **Worm** | **AI-Worm** |
|---|---|---|
| Role in the game | **Tutorial** for the platform: one level per network concept | **Campaign** with progression |
| Level access | All levels playable from the start; reaching a level's compute goal marks it as played (highlighted) | Sequential; reaching a level's compute goal unlocks the next |
| How it spreads | **Automatically**, by exploiting reachable vulnerable services | By **the prompts of its LLMs**: every copy asks what to do next and runs the chosen skill (exploit a neighbour, share findings, mutate …) |
| Behaviour | **Fixed at creation (static)** | **Adaptive:** decides per infected node |
| Knows the network? | No; it scans blindly | Partly: each copy knows what it inherited or learned; message boards share findings |
| Reacts to defence? | No | Yes: re-codes itself, lowers its compute, lies low, researches new vulnerabilities |
| Player role | Designer: build, release, watch | **The LLMs** of all its copies: set compute per node, answer their prompts |
| Compute (CU) | **The measure of success:** earned by infected machines; reaching the goal marks the level as played. Not a currency. | **The currency:** earned by infected machines; spent on skills and tools; reaching the goal unlocks the next level |
| Real-world reference | Morris worm (1988), Code Red (2001), Slammer (2003), WannaCry (2017) | Morris II (2024, a research prototype that spreads through GenAI-powered apps) |

### 5.1 Worm: the tutorial

- **Purpose:** teach the platform and, level by level, **each concept and component of a network**. The worm is the simplest possible malware, so the network itself is the focus.
- **Mechanics:** the player **builds the worm before the level** (exploits, aggressiveness, stealth, persistence) and then releases it. **After release there is no control.** The player watches the race against the response timers and can change the game speed. A classic worm is fire-and-forget: it can't react when its vulnerability gets patched.
- **Access:** every level is playable at any time, in any order. A level counts as **played** once the worm reaches the level's **compute goal**, a minimum amount of compute earned in one run. Played levels are **highlighted** on the level selection.
- **Level design: TBD.** Each level will be designed individually later. The candidate list in §7.12.1 is only a starting point.
- **First level (prototype, in progress):** a staged scene, not a simulation. The first tap on Tutorial starts it directly: Welcome card (security means knowing what an attacker is capable of → network security → worms and AI as a new threat → "start off easy"), one grey laptop with speech bubbles (targets; the vulnerability bar; INFECT), the infection, three unknown "?" neighbours, then *Discover new hosts* reveals a server, a router and a second laptop. *Scan hosts* sends a probe to each: the router and the server have the same vulnerability, the second laptop does not. A note on each (routers: little computing power, but they carry the traffic; servers: a lot of computing power, but heavily monitored). The player infects the server with a swipe, as in the game: a ghost finger slides from the infected laptop to the server until the player slides theirs; the glow snaps onto the server and waits there while the worm travels through the router. The first infection works the same way, onto the laptop (as at a level's start, §4.5). The compute bar appears, the infected machines produce compute (a small "+n" rises above each, as in the game: a server makes twice what a laptop makes), and the goal is stated: steal compute resources from the network. Every tap gets visible feedback (spring buttons, ripples, rings, a packet flying to its target, screen shake on impact). A tap outside the speech bubble (or the welcome card) moves things along: a text still typing appears at once; a finished text goes to the next step; a pause before an animation ends; a running animation jumps to its end. Buttons and the marked machine keep their own meaning, and compute keeps arriving at its own pace.

### 5.2 AI-Worm: the campaign

- **Purpose:** show what changes when malware can think.
  - The AI-worm is **decentralised**: every infected node runs its own copy (an *offspring*) with its own LLM.
  - The player **is these LLMs** (§7.9).
- **Core loop:**
  1. **Set compute per node** (Low, Medium, High). More compute means more income and faster skills, but the machine heats up faster. Only the *Lie low* action cools it down. This is the stealth-vs-compute trade-off.
  2. **Answer LLM prompts.**
     - Every copy without a task waits for a prompt (a bubble that fades into a brain badge). The player may pick **any skill the worm carries**: for example, exploit a neighbour, promote a node to a message board, or mutate the cluster into two new strands.
     - The skill takes effect **at once**. Then the copy **recharges**: it gathers the skill's **cost in compute** before it can be prompted again. Bigger effects cost more. A GPU server on High recharges in hours, a printer on Low takes days.
     - An unanswered copy keeps earning; nothing is chosen for it.
- **Decentralised knowledge:** what one offspring finds, e.g. a new vulnerability, only it and its future children know. To reach the rest of the worm, the finding has to travel through **message boards**: nodes that were promoted to share findings (§7.9.3).
- **The clock:** every machine has a **heat** bar; a full one is taken offline. Each machine taken offline starts the analysis of the worm's **strand** on it, and when the analysis is done every copy of that strand is deleted (§7.15).
  - An expensive **Mutate** splits a cluster into two new strands in time; **new CVEs** the worm discovers open new paths.
  - The company's **alert stage** only rises, and every stage hits harder.
  - **Patches** take away the CVEs the worm uses to move (§7.7).
- **Compute is the currency.**
  - Earned compute counts towards the level's goal; reaching it unlocks the next level.
  - It is also spent on new skills, which the worm can then carry (§7.10).
- **The lesson:** an AI-worm adapts: it changes its appearance and finds new ways in. But:
  - it can't undo a patch;
  - its knowledge spreads only as far as its communication network reaches;
  - machines without computing power can't think.

---

## 6. Core gameplay

**The pillars, in short:**

1. **Computers have different stacks of software components** (§7.3, §7.4).
2. **Vulnerabilities (CVEs) are the worm's way of moving.** A vulnerability in a component lets the worm reach every machine that runs it and can be reached (§7.6, §8.2).
3. **The worm can discover new vulnerabilities itself** (AI-worm: *Research*, §7.10). Each new CVE opens new paths.
4. **Patches take vulnerabilities away again** as a movement option (§7.7).
5. **Computing power** is income, thinking capacity and currency. Message boards raise it by connecting the worm's copies (§7.5, §7.9.3).
6. **The defenders** take hot machines offline, analyse the worm's strands and delete them, and escalate through five alert stages (§7.15).

- **Goal:**
  - In every level: earn the level's **compute goal** before being found (§7.12).
    - In a **worm** level this marks the level as played.
    - In an **AI-worm** level it unlocks the next level, and every extra CU is currency for skills.
- **Opponent:** the game itself. It runs one **response timer per active vulnerability** (the counterpart to *Plague Inc.*'s cure bar, §7.7), plus a simple **defender model**: heat per machine, inspections, strand analysis and five alert stages with countermeasures (§7.13, §7.15, §8).
- **Core tension:** spreading and computing create **noise**. Noise heats machines up, hot machines are taken offline, and every machine taken offline helps the defenders. The player trades speed and income against stealth.
- **Fundamental resources and mechanics:**
  - **Computing power (CU):** what infected machines contribute. It decides whether a level's goal is reached, and in AI-worm mode it is also the currency (§7.5).
  - **Software stacks:** which machines a given vulnerability affects (§7.3).
  - **Network topology and firewall rules:** who can reach whom (§7.4.3).
  - **Response timers:** how long each vulnerability stays usable (§7.7).
  - **LLM prompts** (AI-worm): the player answers what each copy's LLM should do next (§7.9.2).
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
| **Player progress** | Played worm levels, unlocked AI-worm levels, owned skills and settings. Both modes are open from the start. | Yes. Stored locally on the device (e.g. `localStorage`); no account. |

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
| `ai` | An LLM agent that **automatically** reads untrusted content (e.g. answers emails) and can act. Attacked with prompt injection. | AI-worm (needs the *Trick AI assistants* skill, §7.10) |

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
- **Compute rate:** the sum of CU over all infected, online, non-isolated nodes that are producing. In worm mode every infected node produces at full power. In AI-worm mode each node produces what its compute setting uses (§7.9.1). The rate is shown in the top bar.
- **Earned compute:** every in-game day, the rate is added to the compute **earned** in this run. Earned compute is measured against the level's **compute goal** (§7.12) in both modes.

**Compute only goes up.** Earned compute is never lost: not through mutations, machines taken offline or deleted strands. It counts towards the level's goal only and does not carry over to the next level.

How compute is used in each mode:

| | Worm | AI-Worm |
|---|---|---|
| What it means | The measure of success; not a currency | **The currency** |
| Earning | Every in-game day, the compute rate is added to `earned` | Same |
| Spending | — (the worm can't think) | **Only skills and tools on the Skills screen** (§7.10). Running a skill uses a copy's compute as thinking time (§7.9.2), but it never reduces earned compute. |
| Goal reached (`earned ≥ computeGoal`) | The level counts as **played** and is highlighted | The **next level unlocks**. Spending never reduces `earned`. |
| Cost of using it | Producing compute makes noise: a GPU at full load is visible (§8.4) | Same; the compute setting per node controls it |

**Thinking.** In AI-worm mode, the compute a node uses is also its thinking capacity: after a skill, it recharges the copy by gathering the skill's cost. More compute means shorter recharges, so more prompts (§7.9.2).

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
  noise: number;             // 1..10 heat caused per attempt
  origin: 'zeroDay' | 'nDay';
  info: string;
}
```

- **Vectors:**
  - `remote`: a network-exploitable flaw in a service, OS or firmware.
  - `prompt`: prompt injection into `ai` software. It is zero-click and spreads through content (mail). In AI-worm levels it needs the *Trick AI assistants* skill.
- **Zero-day:** **discovered by us at the start of each level** (the level defines which one, §7.12), or researched by the AI-worm during a level. Nobody else knows about it, so its response timer starts at stage 0 (§7.7). A researched zero-day exists only within that level, and at first only the offspring that found it knows it (§7.9.3).
- **N-day:** already public, with a CVE and a patch. At level start every node is already patched against it **except those that never patch** (and a random half of `slow` nodes). This teaches why old vulnerabilities still work on printers and TVs.
  - **Worm levels** offer n-days as cheap build options.
  - **AI-worm levels:** the worm learns them as **tools** by mutating (§7.10).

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
  reachedBy: 'found' | 'time' | 'rollout';
  baseDays?: number;            // for 'time': delay after the previous stage
  effects: DefenderEffect[];
  headline: string;             // ticker template, e.g. "{vuln}: CVE-GAME-{n} assigned"
  infoCard: InfoCardId;
}

interface VulnTimer {
  vuln: VulnId;
  stage: Stage;
  progress: number;             // 0..1 towards the next stage
  history: { stage: Stage; tick: number }[];   // for the debrief timeline
}
```

| # | Stage (event) | Reached when (default tuning) | Defender effect | Info card topic |
|---|---|---|---|---|
| 0 | **Unknown** (zero-day) | The vulnerability is first used | — | Zero-days |
| 1 | **Misbehaviour detected** | The alert stage reaches *Malicious behaviour detected* (§7.15), for every vulnerability used so far. For a vulnerability first used after that: 3 days after its first use, because the analysts are already watching. | The team knows this way in | Monitoring and anomaly detection |
| 2 | **Behaviour analysed** | 3 days after stage 1 | The team understands how the exploit works | Malware analysis |
| 3 | **Responsible disclosure started** | 2 days after stage 2 | None yet (the vendor is working on a fix) | Coordinated disclosure and embargo |
| 4 | **CVE assigned** | 7 days after stage 3 | Advisory published; nodes with `fast` patch cadence apply a **workaround** (they count as patched) | The CVE system |
| 5 | **Patch released** | 10 days after stage 4 | **Rollout:** each node gets patched after a delay set by its cadence (§11.1). Patched nodes are immune. | Patch management |
| 6 | **Patch applied** | Every node that ever patches is patched | The vulnerability is **closed**. Only `never`-patch nodes stay vulnerable. | Why IoT stays vulnerable |

Notes:

- **Durations of time-based stages** come from the tunables (a level may override them). At *Ultima ratio* external researchers halve them, and patch rollouts are faster from *Alert* (§7.15.1).
- **Vulnerability and malware are different things.** Stages 3–6 concern the *vulnerability*, which only the vendor's patch fixes. The *malware* is fought through strand analysis (§7.15.2). An AI-worm can **mutate** clusters into new strands, **but nothing undoes a patch.** That is the key learning moment.
- **Patching doesn't clean an infection.** It prevents re-infection. Exception: malware without `persistence` is wiped by the reboot that comes with a patch.
- **N-day timers** start directly at stage 6.
- **UI:** one compact row per active vulnerability with six stage pips. The current stage is yellow, and a fill shows progress towards the next one. Tapping a row opens the explanation.

### 7.8 Malware build

```ts
interface MalwareBuild {
  mode: Mode;
  version: number;                 // worm: its single strand; AI-worm: strands live per node (§7.9.5)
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

**AI-worm:** there is no construction step. Patient zero starts out knowing the level's zero-day plus all owned exploit tools (§7.10), and every offspring inherits what its parent knew (§7.9.3). Roles come from skills.

### 7.9 AI-worm: the player is the LLM

> **0.9:** the player controls **clusters** instead of single copies (§7.9.6). Where §7.9.1–7.9.5 say otherwise (a setting per copy, a prompt per copy, the daily board sync), §7.9.6 applies.

There is no central brain. Every infected node runs an **offspring**: a copy of the worm with its own LLM. The player controls all of them in two ways:

1. **the compute setting** of each infected node (§7.9.1), and
2. **LLM prompts**: every idle copy asks what to do next, and the player picks one of the carried skills (§7.9.2).

```ts
type ComputeSetting = 'low' | 'medium' | 'high';           // lying low is a skill, not a setting

interface Offspring {                        // AI-worm part of NodeState (§7.13)
  setting: ComputeSetting;
  parent?: NodeId;                           // who infected this node (family tree)
  strand: StrandId;                          // inherited from the parent (§7.9.5)
  knows: VulnId[];                           // exploits this offspring knows (§7.9.3)
  board: boolean;                            // promoted to message board
  lendsTo?: { node: NodeId; cu: number };    // compute link (§7.9.4)
  autonomous: boolean;                       // has "Spread on its own"
}

interface Recharge {                         // after a skill; none = waiting for a prompt
  skill: SkillId;                            // the skill that was used (shown in the node menu)
  target?: NodeId | LinkId;
  cost: number;                              // CU to gather (the skill's cost, §7.10)
  done: number;                              // CU gathered so far
  pooled: boolean;                           // gathers the whole board network's compute (research)
}
```

#### 7.9.1 Compute setting

Every infected node has a compute setting, changed in its strip (§4.6). New offspring start on **Medium**; a classic worm always runs on **High**.

| Setting | Share of effective CU used | Compute heat (intensity, §8.4) |
|---|---|---|
| Low | 25 % | 0.25 |
| Medium | 50 % | 0.6 (default for new offspring) |
| High | 100 % | 1.5 |

- **Effective CU** = the node's own CU, plus CU it receives through compute links, minus CU it lends away (§7.9.4).
- **Used CU** = effective CU × share. Used CU does three things:
  - it **earns compute** (goal, §7.5);
  - it **recharges the copy** after a skill: this much CU per day goes towards the skill's cost (§7.9.2);
  - it **heats the machine** (§8.4).

This is the stealth-vs-compute trade-off. Low earns the least per day but the most per heat; High is the fastest and the hottest. Turning the GPU server to High makes the worm rich and quick, and gets the server taken offline within days.

**Lie low** is an action, not a setting: the only way to cool a machine down, slowly.
- It can be chosen when the copy waits for a prompt and its machine has at least 5 heat.
- For 4 days the copy uses **no compute** (it earns nothing) and its machine cools by **8 heat per day**.
- It is the copy's recharge: until the 4 days are over the copy cannot run any other skill (its fan greys them: *lying low*). The compute setting is kept and applies again afterwards.

#### 7.9.2 LLM prompts & skill costs

- **One prompt per copy.** Every copy that is not recharging waits for a prompt; the game shows a bubble next to it, which fades into a brain badge. There is no timer: an unanswered copy keeps earning compute and simply waits.
- **Any carried skill.** The prompt lists every skill the worm carries (§7.10), grouped by class. Skills that make no sense right now are shown greyed out with the reason (e.g. *only on the mail server*, *nothing new to find from here*, *ready again in 2 days*). Exploit and Trick AI assistant are not in the list: they are attack orders, swiped onto the target (§7.9.6). Every other skill happens at once, at the machine that is held or for the whole cluster (§7.9.6).
- **Act now, recharge after.** The chosen skill takes effect immediately: an exploit hits or fails on the spot (a failed attempt shows a grey ✕ over the copy), Discover hosts reveals at once. Then the copy **recharges**: it gathers the skill's cost with its used CU (§7.9.1), and at `done ≥ cost` it waits for the next prompt.
- **Cost = impact.** Cheap, small effects (Discover hosts: 3) recharge quickly; big ones (Mutate: 30 + 5 per copy, Research: 40) keep the copy busy for a long time. *Lie low* is the exception: its cost is 4 days, not compute. That is the price of a strong move, and the reason to put strong skills on strong machines.
- **Pooled skills.** After Research the copy recharges with the compute of its whole board network. On top of that, it has a worm-wide cooldown (§11.1), so a large worm cannot fire it back to back.
- Recharging does **not** reduce earned compute: the copy uses its compute twice, as income and as thinking time.
- **Payload weight.** Every carried skill beyond the six start skills (§11.1) makes every copy heavier: **+10 % noise** and **−6 % replication chance** per extra skill (fewer skills: the opposite, within limits). The choice of loadout is a real trade-off.

#### 7.9.3 Decentralised knowledge & message boards

- **What an offspring knows:** each offspring knows a list of exploits.
  - Patient zero knows the level's zero-day and all owned exploit tools.
  - A new offspring inherits what its parent knew at the moment of infection.
- **New findings stay local.** A vulnerability found with *Research* is known only to the offspring that found it, and to its future offspring.
- **Message boards** connect the worm. A node can be **promoted to message board** through a decision. Boards have two benefits:
  - **More compute:** connected offspring coordinate their work. Every offspring that syncs with a board network earns **+5 % compute per other offspring in the same network**, up to +100 % (§11.1). More connected copies earn more compute points.
  - **Shared findings:** see the sync rules below.
  - Once per in-game day, every infected node that can reach a board **syncs** with it: it publishes what it knows and learns what the board knows. Any channel counts, under the normal reachability rules (§8.2).
  - Boards that can reach each other sync too.
- **Risks:**
  - **Being a board is risky in itself.** A board heats up every day, more so the more items (known exploits) it holds. A rich board is valuable and conspicuous (§8.4). Several boards in one cluster share this heat equally (§7.9.6).
  - Sync traffic adds noise on the board, and also at the `via` node for syncs across segments.
  - From *Malicious behaviour detected*, defenders recognise board traffic, and board heat doubles.
  - **Strict firewall rules:** two days after the alert reaches *Malicious behaviour detected*, the defenders block board traffic between segments (§7.15.3). A copy then only reaches boards in its own segment; board networks split up, and with them the compute bonus, the pooled compute for research, and the shared findings. Infecting machines across segments still works: the worm can still spread, it just cannot coordinate. *Exploit firewall* (§7.10) opens a hole for the copy's segment for 6 days.
- **On the map:** every copy in a board network sends small red packets along the network path to its board, and boards exchange brighter packets with each other. The rate grows with the compute behind the line, so a busy network looks busy. Lines in use are tinted red. Once the firewall is strict, traffic that would cross segments travels to the router and stops there with a blue flash; routers carry a blue shield (dashed while a hole is open).
  - Isolating a board cuts its part of the worm off from new findings and from the compute bonus.
- **Map knowledge** (fog of war) is shared by all offspring, for simplicity: the player sees everything that any offspring has seen.
- **Trade-off:** one large board network earns the most and shares fastest, but it is the most conspicuous; a second board in it halves the heat per board. Several small boards are harder to spot, but findings take longer to reach everyone, and the bonus is smaller. A board that has grown too hot can lie low: it cools down slowly, but the traffic of its network keeps heating it. A *Demote board* option that wipes its contents is an open idea (§12).
- **Lesson:** decentralised malware (P2P botnets, dead drops) has no single point of failure, but coordination costs traffic, and both traffic and stored data can be detected.

#### 7.9.4 Compute links (draft, idea in progress)

Edge devices such as printers, routers and smart TVs have little or no computing power, so they can barely think. Yet some of them sit in key positions; a router, for example, enforces firewall rules.

- The *Compute link* skill lets an infected node **lend part of its CU** to another infected node it can reach.
  - The borrower's effective CU rises, and the lender's falls.
  - Link traffic makes noise on both ends.
- **Uses:**
  - let a router "think" big enough for *Open firewall*;
  - pool many small devices into one capable thinker.
- **Still open:**
  - chains of links;
  - pooling many-to-one vs. one-to-one;
  - limits on latency or distance.

#### 7.9.5 Strands & Recode (0.8; replaced by Mutate)

> **0.9:** Recode became **Mutate**, which acts on the whole cluster and splits it into two new strands (§7.9.6). This section describes the 0.8 rule.

- **Strands:** every copy belongs to a strand of the worm, inherited from its parent. The first strand is *Alpha*; new ones are named Beta, Gamma, … A classic worm has only one strand.
- **Analysis:** when a machine is taken offline, the security team analyses the strand of the copy that ran on it. When the analysis is done, **every copy of that strand is deleted** from the network (§7.15.2).
- **Recode** (start skill, 30 CU of this copy's own compute) turns **this copy** into a **new strand**. It takes effect at once; the copy's future offspring inherit the new strand.
  - It does not touch other copies, does not cool the machine and does not undo patches.
  - Used before the countdown runs out, it saves the copy, and everything it spreads afterwards, from that analysis.
  - Every strand is one more thing the defenders can analyse. Recoding early spreads the risk; recoding late saves only what is still running.
- **Debrief:** the number of strands. A family tree coloured by strand is planned.
- **Lesson:** polymorphic code beats signatures one at a time, but rewriting takes a lot of compute, and a new signature catches every copy that still runs the old code.

#### 7.9.6 Clusters (0.9)

> Replaces per-copy control: the compute setting per node (§7.9.1), one prompt per copy (§7.9.2) and the daily board sync (§7.9.3); Mutate replaces Recode (§7.9.5). Compute links (§7.9.4) may no longer be needed.
>
> **Prototype status:** built.

**What a cluster is**
- The player **links** copies to a message board with a swipe (*Controls*, below): the copies relay to it and form a **cluster** with it. A board linked to another board joins its network. A link only carries under the normal reachability rules (§8.2). (Before the touch controls, every copy that could reach a board joined it by itself.)
- A copy without a link is a **cluster of one**: every new copy starts as one. The same rules apply to it, with its own small capacity.
- Clusters change during play; the prototype recomputes them every tick. They merge when the player links them, and split when something cuts a link:
  - strict firewall rules (two days after *Malicious behaviour detected*) block board traffic between segments;
  - *Alert* closes non-essential hops; *Ultima ratio* shuts segments down;
  - a board is taken offline, or lies low (below).
  - Copies whose link is cut are clusters of one until it carries again (a board that is gone takes its links with it). Several linked boards keep a cluster together when one of them goes.

**The cluster thinks and pays**
- **One prompt per cluster.** The bubble (and then the brain badge) sits at its board; for a cluster of one, at the copy. Holding any member opens the fan with the cluster's skills; the rest of the map darkens.
- **One compute setting** (Low / Medium / High) for all members. A new member takes it over. When clusters merge, the larger one's setting stays; when one splits, every part keeps it.
- **Pooled compute.** The cluster's **pool** is its members' used CU plus the board bonus (§7.9.3). After a skill the cluster recharges from the pool. A big cluster acts more often, not more at once.
- **Capacity gates skills.** **Capacity** is the CU of all members that are not lying low, whatever the setting. Every skill has a **minimum capacity** (§11.1); below it the prompt greys the skill out: *needs 24 CU in the cluster*. Capacity decides what a cluster can do; the setting decides how fast and how hot.
- **Where a skill happens:**
  - **Attacks** are **orders**: a swipe from a copy onto a machine the cluster can reach (it could discover its vulnerabilities, or it has a hole for it). The cluster works on it whenever it is ready, until the machine is taken: *Discover vulnerabilities* while it is not scanned, then *Exploit* (or *Trick AI assistant*) with the most reliable hole it can reach, again after a miss, and, when it knows no open hole for the machine's software, *Research vulnerability* in that software (once learned). The copy the swipe came from attacks if it can; otherwise the member with the most reliable hole, among those the coolest. One order per copy; the same swipe again stops it. An order with nothing to do (a hole the cluster cannot reach, research not learned or still pausing) waits, greyed on the map.
  - **Machine skills** (Discover hosts, Discover vulnerabilities, Become admin, Fake logs, Decoy, Exploit firewall, Spread on its own) happen at once at the machine that is held. If that machine cannot, the skill is greyed out with the reason (*nothing new to find from here*, *lying low*, …); holding another member offers it there.
  - **Message board** is a link: the copy a link-swipe starts on becomes a board (its cluster recharges the board's cost); linking to a board that exists is free.
  - **Cluster skills** (Research, Ticket flood, Mutate) happen at once for the whole cluster; Mail to spam and Steal passwords at the cluster's mail server or AD server.
  - Heat lands on the machine that acts (Ticket flood heats every member).
- **Board heat is shared.** A cluster's board traffic heats its boards as one load: the cluster's used CU × (1 + 0.1 per item it knows), divided equally among its boards that do not lie low (§8.4). Two boards each carry half; a cluster of one without a board has no board heat. Members still heat up with their own traffic to the board.
- **Knowledge is shared at once** inside a cluster. A zero-day found with Research is known to the whole cluster; other clusters learn it when they merge with it. The parts of a split cluster keep what they knew.
- When clusters merge, the larger cluster's prompt or recharge carries over. When one splits, every part keeps the recharge and gathers it with its own pool.

**A single machine can only hide**
- **Lie low** is in the Stealth fan of every copy. It needs no prompt and can start at any time (from 5 heat); while it runs, the machine wears a moon badge.
- For 4 days the machine uses no compute and cools by 8 heat per day. Its CU leaves the pool and the capacity, which can push the cluster below a skill's minimum. Skills cannot pick it as their place.
- **A board that lies low stops relaying.** No communication goes through it, so its cluster breaks up for those 4 days (its linked copies are clusters of one) and forms again afterwards.

**Controls** (touch first; a mouse works the same way). *Built in the prototype.*
- **Tap** a copy: it is selected (the compute ring builds, the strip shows, §4.6). Tapping any other machine only bounces it.
- **Hold** a copy (*being tried out*, replaces the fan for now): it glows red and trembles, more the longer it is held. After about three quarters of a second the map zooms into it: the copy glides to the middle and grows, everything else fades, and the inside of the machine opens from within its ring until it fills the screen (a blank placeholder for now, with a back button; Escape works too). Going back plays the zoom in reverse. The game waits inside. Letting go earlier is a tap.
- **Hold** a copy with the **fan** switched on (the previous control, kept in the prototype behind a switch): after a moment it glows red. Hold on (about half a second) without moving: the rest of the map darkens and the skill classes fan out above the copy (below or beside it when there is no room): **Stealth**, **Recon**, and **Attack** once the worm has attacks that need no target (Spread on its own, Steal passwords, Exploit firewall). Coordination has no class: linking is a swipe. Swiping onto a class fans out its skills beyond it, greyed (dashed) when they cannot run here and now. The skill under the finger is named at the top of the map with what it does here, or why it cannot, its cost and the recharge. Letting go on a skill runs it; letting go anywhere else cancels.
- **Swipe** from a copy (moving before the fan opens): the red glow follows the finger, beating once a second: a fast swell, then a slow release until the next beat (still with reduced motion). Over a machine the cluster could attack, it snaps onto it; letting go there gives the **attack order** (above). Letting go anywhere else cancels.
- **Swipe** from a copy onto another copy that it can talk to: from then on only copies count (other machines fade) and every copy the finger passes is picked, with a line from the first one. Letting go **links** them all to the first copy, which becomes a message board if it is not one yet: one cluster.
- **INFECT** at a level's start (and in the tutorial): hold the empty button until it is full; it turns into the red glow, beating like the swipe's, and the player drags it onto the marked machine (§4.5). Letting go anywhere else sends the glow back into the button.

**Strands and Mutate** (replaces Recode, §7.9.5)
- A cluster's **set** is the strands its members carry. Each machine runs one strand.
- **Mutate** (start skill) gives the whole cluster **two new strands**, divided evenly over its members (a cluster of one gets one new strand). Members are dealt out alternately from the biggest machine down, so both halves have about the same compute. The old strands are gone from the cluster. Mutate also **learns a skill** for the whole worm: it opens the skill tree, and the player picks one the worm does not have yet whose parent it has. Cost: 30 CU + 5 CU per member + a tenth of the skill's price, from the pool; minimum capacity 24 CU (enough for one segment of level 1 after the firewall splits clusters).
- A machine taken offline reveals only the strand on it. Its analysis deletes only that strand's copies, so the other half of the cluster survives without any action. A new copy inherits the strand of the member that infected it.
- Tapping a strand's countdown highlights its copies and dims the rest (tap it again, or anywhere else, to clear); a machine's menu shows its one strand (*Strand · Beta*), and the Mutate button says how many machines get each new strand (*Delta on 4 machines · Epsilon on 3*).

**Not in 0.9:** passive skills, e.g. a copy that deletes itself when its machine is taken offline so that no analysis starts, come later (§12).

**Lessons:**
- Command and control: one board is a single point of failure; several boards make the worm resilient, like peer-to-peer botnets. Network segmentation and taking down the control point are what defenders really do.
- An AI-worm is only capable when enough compute works together: protect GPU servers and segment networks.
- Polymorphic malware writes a different variant per machine, so one signature catches only part of it. That is why defenders moved on to detecting behaviour (a possible later stage rule, §12).

### 7.10 Skills: classes, costs & loadout

**Skills are what the LLM prompts offer.**

- The AI-worm starts the campaign with six skills (Exploit, Discover hosts, Discover vulnerabilities, Lie low, Mutate, Message board).
- More skills are learned in a level, by *Mutate* (§7.9.6). Every learned skill is permanent for the campaign; the **Skills** screen between levels only shows them.
- Before a level the player chooses which owned skills the worm **carries** (its payload). Only carried skills appear in prompts; each one beyond the six start skills weighs on the worm (§7.9.2).

Every skill belongs to one **class**:

| Class | What it is for | Skills |
|---|---|---|
| **Attack** | Spread to new machines | Exploit, Trick AI assistant, Steal passwords, Spread on its own, Exploit firewall, exploit kits |
| **Stealth** | Stay hidden, slow the defenders | Lie low, Mutate, Decoy, Ticket flood, Mail to spam, Low profile, Become admin, Fake logs |
| **Reconnaissance** | Find machines and weaknesses | Discover hosts, Discover vulnerabilities, Research vulnerability |
| **Coordination** | Copies working together | Message board, Efficient scheduling, Encrypt traffic |

Coordination is the fourth class: command and control does not fit attack, stealth or reconnaissance. (It could be folded into reconnaissance if three classes read better.)

There are four kinds of skill:

- **Actions:** one-off effects at the thinking node.
- **Upgrades:** lasting changes to that node.
- **Passives:** always on; never offered in prompts (cost 0).
- **Tools:** n-day exploits that every offspring knows from the start.

```ts
interface Skill {
  id: SkillId;
  name: string;
  kind: 'action' | 'upgrade' | 'passive' | 'tool';
  cls: 'attack' | 'stealth' | 'recon' | 'coord';
  price: number;                 // size of the skill: Mutate's cost grows by a tenth of it; 0 = in the starting pool
  cost: number;                  // CU a copy recharges after using it (impact = difficulty); 0 for passives and tools
  requires?: SkillId[];          // prerequisites (small skill tree)
  availableFrom?: number;        // AI-worm level index from which it appears in the skill tree
  condition?: string;            // when it can run (see table)
  effect: SkillEffect;           // see table
  info: string;                  // the real-world concept it teaches
}
```

**Draft catalog** (prices are placeholders for balancing; the prototype's run costs are Exploit 6, Trick AI assistant 8, Steal passwords 14, Spread on its own 16, Decoy 8, Become admin 10, Ticket flood 10, Mail to spam 12, Fake logs 12, Mutate 30 + 5 per copy + a tenth of the learned skill's price, Discover hosts 3, Discover vulnerabilities 4, Research 40, Message board 8):

| Skill | Kind | Price (CU) | Offered when | Effect | Teaches |
|---|---|---|---|---|---|
| Exploit | action | start | A known, reachable node whose vulnerabilities were discovered runs software with a vulnerability this offspring knows; the player picks the node on the map | Infection attempt (+20 % reliability); the new offspring inherits knowledge and strand | Exploitation, lateral movement |
| Discover hosts | action | start | Unknown nodes in its own or linked segments | Reveals nodes in its own and linked segments, with their stacks and the link rules | Reconnaissance |
| Discover vulnerabilities | action | start | Known clean nodes in its own or linked segments that are not scanned yet | Shows the holes on known nodes in its own and linked segments (dots on the map); Exploit and Trick AI assistant only target scanned nodes. +5 heat | Vulnerability scanning |
| Lie low | action | start | The machine has at least 5 heat | For 4 days: no compute, no other skill, −8 heat per day (§7.9.1) | Going quiet; the price of staying hidden |
| Mutate | action | start | Minimum capacity 24 CU | The cluster is rewritten into two new strands, half of its copies each; new copies inherit their parent's strand. The whole worm learns a skill from the tree. Run cost 30 + 5 per copy + a tenth of the skill's price, from the cluster's pool (§7.9.6) | Signatures vs. polymorphic code; the cost of adaptation |
| Promote to message board | upgrade | start | Node is not a board | Node becomes a message board: compute bonus for connected offspring and shared findings (§7.9.3) | Decentralised command and control |
| Spread on its own | upgrade | 30 | — | The node scans and exploits on its own, like a static worm (noisy) | The classic worm inside the AI-worm |
| Trick AI assistant | action | 40 | A node with `aiAssistant` is reachable through the mail relay | Infects it; infected assistants keep spreading the prompt (§8.6) | Prompt injection, zero-click spreading through AI apps |
| Compute link | upgrade | 60 | Another infected node is reachable | Lends CU to it (§7.9.4) | Distributed computing |
| Exploit firewall | action | 500 (prototype) | Strict firewall rules are up; this copy's segment has no hole yet | Board traffic from this copy's segment crosses the firewall again for 6 days; +15 heat on the copy. Run cost 16. | Firewalls and network devices are software too |
| Steal passwords | action | 60 | Node is the AD server | `domainControl` (§7.4.2) | Why AD is the "keys to the kingdom" |
| Hijack deployment | action | 60 | Node is the management server | `softwareDeploy` | Abusing legitimate admin tools |
| Poison repository | action | 80 | Node is the git server | `codeHub` | Supply-chain attacks |
| Research vulnerability | action | 150 | Used CU ≥ 10; software seen on a scanned node | New zero-day (a new movement option), known only to this offspring (§7.9.3) | AI-assisted vulnerability discovery; why GPUs matter |
| Decoy | action | 40 | Alert stage at least *Suspicion raised* | This node becomes deliberately loud (+60 heat): for 3 days, inspections and strand analyses run at half speed. The node will most likely be taken offline. | Distraction; limited security staff |
| Ticket flood | action | 30 | A strand analysis is running | Fake alerts from many nodes: every running strand analysis loses 25 % of its progress; +10 heat on every node that syncs with a board | Alert fatigue |
| Mail to spam | action | 50 | Node is the mail server | For 5 days, security alerts and vendor advisories land in spam: heat does not raise the alert value, and patch rollouts (§7.7) are delayed by 3 days. Very noisy on the mail server. | Abusing mail infrastructure; why alert channels matter |
| Low profile | passive | 40 | — | −25 % heat | Stealth |
| Become admin | action | 300 (prototype) | The copy is not admin yet | This machine's compute makes only half the heat; unlocks Fake logs here; a crown badge on the map. +8 heat | Least privilege: everyday accounts should not be admins |
| Fake logs | action | 400 (prototype) | Admin machine with heat to hide | −30 heat on this machine; it is no longer watched | Copy logs off the machine right away, where the worm cannot reach them |
| Encrypt traffic | passive | 400 (prototype) | — | Message board traffic makes 40 % less heat | Encrypted traffic hides content, not patterns |
| Efficient scheduling | passive | 50 | — | +25 % earned compute | Resource abuse (e.g. cryptomining) |
| Printer exploits / TVs / routers / VPN | tool | 10–20 each | — | n-day known to every offspring (Inkblot, Static, Overpass, Backchannel) | Old vulnerabilities are cheap and still work on unpatched devices |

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
  shopUnlocks?: SkillId[];           // skills/tools that appear in the skill tree from here on
}

interface PlayerProgress {           // stored locally, no account
  worm: Record<LevelId, { played: boolean; bestEarned: number }>;   // played = goal reached once
  aiWorm: {
    unlockedIndex: number;           // highest unlocked level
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
  - **Learned skills stay**, even when the AI-worm is eradicated. Compute does not carry over between levels (§7.5).

#### 7.12.1 Worm levels: one concept each (to be designed)

Each worm level will be designed individually later. This list of candidate concepts is only a starting point:

| # | Concept | Idea |
|---|---|---|
| 1 | Nodes & software stacks | A node is vulnerable only if it runs the affected software |
| 2 | Vulnerabilities & exploits | Reliability, zero-days |
| 3 | Segments | LANs, and pivoting because there is no transit |
| 4 | Firewall directions | Who may *initiate* a connection |
| 5 | Channels (ports) | Only certain services are allowed through |
| 6 | Monitoring & detection | Noise, heat, aggressiveness vs. stealth |
| 7 | The response timeline | Detection → analysis → disclosure → CVE → patch |
| 8 | Patch cadence & IoT | Printers and TVs never patch; n-days still work |
| 9 | Key servers | AD, management and git roles |
| 10 | Computing power | GPU servers; a bridge to the AI-worm |

Every worm level needs a compute goal that is reachable once the player understands the level's concept (values TBD with the level design).

#### 7.12.2 AI-worm campaign (draft arc)

| # | Title | Focus | Compute goal |
|---|---|---|---|
| 1 | First thoughts | Compute settings, LLM prompts, exploit and recon | 100 CU |
| 2 | Inbox | AI assistants everywhere: self-replicating prompts | 250 CU |
| 3 | Dev team | Research a zero-day and spread it through message boards | 500 CU |
| 4 | SOC | Strong monitoring: rewriting offspring, lowering compute, lying low | 800 CU |
| 5 | The edge | Few GPUs, many small devices: compute links, router takeover | 1500 CU (finale) |

### 7.13 Run state

```ts
type Infection = 'clean' | 'infected' | 'isolated';   // isolated = taken offline for inspection

interface NodeState {
  infection: Infection;
  infectedAt?: number;
  infectedVia?: VulnId | 'credentials' | 'deployment' | 'supplyChain';
  strand?: StrandId;           // strand of the copy running here (§7.9.5)
  ai?: Offspring;              // AI-worm only (§7.9)
  heat: number;                // 0..100; 100 = taken offline (§8.4)
  inspect?: number;            // 0..1 while offline for inspection
  watchedUntil?: number;       // tick; segment watched after a machine there was taken offline
  patched: VulnId[];
  online: boolean;
  timesCleaned: number;        // debrief
}

interface AiWormState {
  loadout: SkillId[];                        // carried skills; their number sets the payload weight (§7.9.2)
  lastResearch: number;
  prompts: number;                           // prompts answered (debrief)
  known: Record<NodeId, 'seen' | 'scanned'>; // shared map knowledge (fog of war)
  boards: Record<NodeId, VulnId[]>;          // what each message board holds
  tasks: { node: NodeId; option: DecisionOption; end: number }[];
}

interface DefenderState {
  incident: IncidentRun;       // alert, stage, strand analyses (§7.15)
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
  outcome?: 'eradicated' | 'left';
}
```

Owned skills live in `PlayerProgress` (§7.12). Skills learned by mutating join them at the end of a run.

Node state machine:

```
           exploit / prompt / credentials / deployment
  clean ───────────────────────────────────────────────▶ infected
    ▲                                                       │ heat 100 %
    │  inspected: reimaged, patched against its way in      ▼
    └──────────────── isolated (offline) ◀──────────────────┘
    ▲
    ├──── strand analysed: reimaged ◀── infected
    └──── patch reboot (only if malware has no persistence) ◀── infected
```

### 7.14 Events & info cards

```ts
interface GameEvent {
  tick: number;
  type: 'infection' | 'detection' | 'stage' | 'patch' | 'isolation' | 'cleanup'
      | 'goal' | 'unlock' | 'decision' | 'mutation' | 'board' | 'system';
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

### 7.15 Incident response: heat, alert stages and strand analysis

> Replaces the investigation meter and the Contained bar of 0.6–0.7. Three parts work together: **heat** per machine (§8.4), one global **alert value** with five stages, and the **analysis** of each strand.

#### 7.15.1 Alert value and stages

- One hidden **alert value** (0–100) says how much effort the company spends on removing the worm. It **only rises**: nothing the worm does lowers it, and a stage once reached stays, even if the worm goes quiet.
- The bottom bar shows the alert value as **one continuous bar in one colour**, with a thin **vertical marker** at each stage threshold (20, 45, 70, 90), and the **stage's name** in its colour next to it.
- The alert value rises:
  - a little with all heat the worm makes (0.02 per heat point; not while *Mail to spam* runs);
  - +8 when a machine is taken offline;
  - +15 when an inspection finds the worm, and to at least *Malicious behaviour detected*;
  - +10 when a strand's analysis is done, and to at least *Alert*.

| # | Stage | Colour | From | What the company does | Effects in the game |
|---|---|---|---|---|---|
| 0 | **Normal activity** | blue | 0 | Users notice odd behaviour, admins odd traffic. Just noise; nobody is suspicious. | — |
| 1 | **Suspicion raised** | yellow | 20 | The odd behaviour has been reported to IT, which investigates. | Heat ×1.25. Faster inspections. |
| 2 | **Malicious behaviour detected** | orange | 45 | The security team knows something malicious is going on but has not found the source. It monitors systems, looks for vulnerabilities, deploys firewalls and patches where possible. | Heat ×1.5. The CVE tracks of every vulnerability used so far start (§7.7). AI-worm: strict firewall rules after 2 days. |
| 3 | **Alert** | red | 70 | The team has seen how far the infection reaches and fights it with high effort; the entire team is on it. | Heat ×2. Non-essential hops shut for 5 days, mail server offline for 3 days, domain-wide password reset, patch rollouts twice as fast. |
| 4 | **Ultima ratio** | black | 90 | The company splits its network: every segment where the worm was found is shut down for analysis. External researchers help to find and patch vulnerabilities. The company's survival is at stake. | Heat ×2.5. Those segments go offline for good, and so does any segment where the worm is found later. Patch rollouts four times as fast, CVE stages half as long. |

#### 7.15.2 Inspection and strand analysis

- **Taken offline.** A machine whose heat reaches 100 % is shut down and taken away for inspection. The copy on it is lost. The other machines in its segment are **watched** for 4 days: they heat up 1.5 times as fast (an eye on the map).
- **Inspection.** After `inspectDays` (4 / 2 / 1 / 0.5 / 0.25 days by stage) the machine comes back: reimaged, and patched against the vulnerability that brought the worm in.
- **Strand analysis.** The first time a copy of a strand is taken offline, the analysis of that strand starts. A **countdown bar** with the strand's name appears top right, next to the number of copies of that strand still running.
  1. The team finds the worm on the machine (`inspectDays`). The alert value jumps (§7.15.1), and the machine's segment counts as *worm found* (for *Ultima ratio*).
  2. The team reverses the strand's signature (`reverseDays`: 3 / 3 / 2 / 1 / 0.5 days by stage).
  - Both parts speed up when the stage rises in the meantime; the bar shows them as one countdown.
  - **When the countdown runs out, every copy of that strand is deleted from the network:** the machines are reimaged, with every patch released so far. The strand stays known.
- **Ways to fight back:** *Lie low* keeps machines below 100 % (§7.9.1); *Mutate* splits a cluster into two new strands, so an analysis only catches one half (§7.9.6); *Decoy* and *Ticket flood* slow the team down (§7.10).
- **Worm mode:** the classic worm has one strand and cannot mutate. The first machine taken offline starts the countdown for the whole worm.

#### 7.15.3 Countermeasures (catalog)

Countermeasures are what the security team does to stop the worm. Most of them **hurt the company too**, so they are **temporary**, e.g. 2–5 days. Waiting one out can be a valid strategy.

| Countermeasure | Stage | Effect in the model | Business cost (flavour) |
|---|---|---|---|
| Take a machine offline | any | Heat 100 %: the machine is inspected, reimaged and patched against its way in (§7.15.2) | One user can't work |
| Strict firewall rules | Malicious (+2 days) | AI-worm: board traffic between segments is blocked; board networks split per segment (§7.9.3). Lasts for the rest of the round; *Exploit firewall* opens temporary holes. | Cross-team tools and shares need firewall tickets |
| Take the mail server offline | Alert | Mail relay stops for 3 days: no mail exploits, no self-replicating prompts, no board syncs over mail, *Mail to spam* ends | Company unreachable by mail |
| Shut non-essential hops | Alert | Links flagged `essential: false` are closed for 5 days (e.g. Dev ↔ Office `print`) | Printing and other conveniences stop |
| Password reset (domain-wide) | Alert | `domainControl` (stolen credentials) no longer works | Everyone has to log in again |
| Segment shutdown | Ultima ratio | Every segment where the worm was found goes offline for good | A department stops working |
| Block outbound AI traffic, bring down the VPN | (ideas) | `ai` channel removed from internet links; remote-access links cut | AI tools stop working; no home office |

Data model:

```ts
type AlertStage = 'normal' | 'suspicious' | 'malicious' | 'alert' | 'ultima';

interface IncidentRun {           // DefenderState (§7.13)
  alert: number;                  // 0..100, hidden; only rises
  stage: AlertStage;              // follows alert; never goes back
  analyses: Record<StrandId, { phase: 'inspect' | 'reverse'; p: number }>;  // p: 0..1 within the phase
  reversed: StrandId[];           // analysed strands
  foundSegs: SegmentId[];         // segments where the worm was found (Ultima ratio)
  slowUntil?: number;             // Decoy: inspections and analyses at half speed
  spamUntil?: number;             // Mail to spam: heat does not raise the alert value
}
```

`Link` gets an optional `essential?: boolean`, and the scenario marks which hops the company can live without.

---

## 8. Simulation rules

### 8.1 Tick order

1. **Compute:** update the compute rate. On the hour that closes each day, add it to `earned`.
2. **Malware acts.**
   - Worm: automatic attempts per infected node (§8.3).
   - AI-worm: recharging copies gather compute towards the cost of their last skill and become ready for a prompt when it is reached (§7.9.2); run autonomous spreading; once per day, sync message boards (§7.9.3).
3. **Resolve infections and noise** (§8.3, §8.4).
4. **Heat:** add each copy's compute heat, cool the copies that lie low; a machine at 100 % is taken offline (§8.4). Heat raises the alert value.
5. **Defender clocks:** advance inspections, strand analyses (§7.15.2) and the CVE timers (§7.7); apply the effects of any alert stage reached (§7.15.1).
6. **Defender:** bring inspected machines back, delete the copies of analysed strands, roll out patches (§8.5).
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
- **AI-worm:** an *Exploit* decision targets one known, scanned node (picked on the map), using a vulnerability that the thinking offspring knows. Nodes with *Spread on its own* scan like a worm (`random`, aggression 1) with what they know.
- **Sure first hit (cheat, 0.9):** the player's first *Exploit* or *Trick AI assistant* attempt in a level always infects (p = 1). Later attempts roll as usual.
- **Invalid attempts** (wrong software, blocked channel) still create **noise on the source node**. This is blind scanning.
- **Roles** (§7.4.2) create extra attempts that don't need a vulnerability: `credentials`, `deployment` and `supplyChain`.

### 8.4 Heat (shown as *suspicion*)

Players see this value as **suspicion**, never as heat (0.9). Every machine that runs a copy has a **heat** bar (0–100 %), drawn as the red fill of its icon. Heat only goes down while the copy runs the *Lie low* action (or with *Fake logs*). At 100 % the machine is taken offline (§7.15.2).

```
compute heat per day = 2.5 × √CU × intensity[setting] × watch × noiseMul × (0.5 on admin machines)
  intensity          : Low 0.25 · Medium 0.6 · High 1.5   (Lie low action: no compute heat, −8 per day)

network heat         = noise × watch                                   // every network action, on the acting copy
  exploit            : noise = v.noise × (1 + 0.5 × aggression) × 0.2 × noiseMul
                       source + 0.4 × noise (× 1.5 across a monitored link), + 0.2 × noise if blind (no valid target)
                       the new copy starts with that noise on its own machine
  recon +3 · scan +5 · admin +8 · fake logs +4 · ticket flood +10 per board copy
  exploit firewall +15 · mail to spam +40 · decoy +60                  (× noiseMul)
  board traffic      : copy 0.04 × used CU per day
                       boards 0.1 × used CU of the cluster × (1 + 0.1 × items held) per day, ×2 from Malicious,
                         split equally among the cluster's boards (§7.9.6)
                       encrypted traffic −40 %

watch    = monitoringFactor[monitoring] × stageMul[stage] × (1.5 while the segment is watched)
noiseMul = (1 − 0.25 × stealth) × (0.75 with Low profile) × payload weight (§7.10)
stageMul = 1 · 1.25 · 1.5 · 2 · 2.5
```

- **Compute intensity.** High earns twice as much as Medium and heats 2.5 times as fast; Low earns half as much as Medium at less than half the heat. Bigger machines heat up faster at the same setting, but less than in proportion to their compute (√CU).
- **Only the Lie low action cools.** There is no fading: heat is the memory of everything this copy did.
- **Unmonitored machines** (printers, TVs) have monitoringFactor 0: they never heat up and are never taken offline. They are realistic safe havens, which the debrief points out. But they run a strand like every other copy, so a finished analysis deletes them too.
- **Watched segments.** After a machine was taken offline, its segment is watched for 4 days.
- **Alert.** Every heat point also raises the hidden alert value by 0.02 (§7.15.1).

### 8.5 Defender: inspection, deletion, patching

- **Taken offline:** at 100 % heat a machine goes offline at once; its copy is lost. Offline machines can't act and can't be reached.
- **Inspection:** after `inspectDays[stage]` the machine comes back, reimaged and patched against the vulnerability it was infected through.
- **Strand deletion:** when a strand's analysis is done, every machine running it is reimaged and receives every patch already released.
- **Patch rollout:** from stage 5 of a CVE track, each node is patched after its cadence delay ± 50 % (§11.1), halved from *Alert* and quartered at *Ultima ratio*. A node with `never` cadence is never patched.
- **Segment shutdown:** at *Ultima ratio*, every segment where the worm was found goes offline for good.

### 8.6 AI-worm specifics

- **Prompts and recharge:** a chosen skill resolves at once, with its noise. The copy then recharges: every tick, `recharge.done += used CU / 24` (pooled skills: the board network's used CU). At `done ≥ cost` it waits for the next prompt (§7.9.2).
- **Payload weight:** `extra = carried − 4`; noise × `max(0.6, 1 + 0.1·extra)`, replication chance × `clamp(1 − 0.06·extra, 0.4, 1.15)`.
- **Knowledge sync:** once per day, nodes sync with every board they can reach, and boards sync with each other (§7.9.3).
- **Infected AI assistants** spread the self-replicating prompt automatically. At most one attempt per day per assistant, through the mail relay, at low noise. The new offspring inherits knowledge and strand as usual.
- **Fog of war:** the map shows patient zero, its segment and whatever *Recon* revealed. *Exploit* options only target known nodes.

### 8.7 End of a level

| | Worm level | AI-worm level |
|---|---|---|
| **Goal reached** (`earned ≥ computeGoal`) | The level is marked **played** at once (banner); the level keeps running | The **next level unlocks** at once (banner); the level keeps running |
| **Ends when** | The player leaves, or no copy is left | Same |
| **No copy left** | No machine runs the worm: every copy was taken offline, deleted with its strand, or patched away | Same |
| **Afterwards** | Played levels are highlighted; best compute saved | Learned skills stay with the worm; best result saved |
| **Score** (debrief) | Compute earned vs. goal, days survived, peak infected nodes, machines taken offline | Compute earned vs. goal, days survived, machines taken offline, strands |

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
  1. With the *Trick AI assistant* skill, *Parrot* turns `mail-01`'s AI assistant into a carrier. The prompt reaches the developer laptops' assistants through the mail relay.
  2. The laptops have little compute. Turning `ws-01` to High makes its skills faster, at the cost of more noise.
  3. The player prompts `ws-01` with *Research vulnerability*: a zero-day in `mlRuntime`. Only `ws-01` knows it.
  4. Either `ws-01` exploits `gpu-01` over `ai` itself, or the player promotes `lap-01` to a message board so that the whole Dev LAN learns the zero-day.
  5. On `gpu-01` (50 CU) the worm is rich and full of ideas, but at High the GPU server heats up within two days. Turning it down to Low, letting it lie low now and then, or mutating its cluster before its strand's countdown runs out, keeps it running.

  Lesson: AI-worms need compute and can adapt, but knowledge has to travel, and every new vulnerability starts a new timer.

---

## 10. Educational layer

### 10.1 Mode explanations

Shown in Menu → Modes and before the first level of each mode: the comparison table from §5, a 3-step illustration per mode, and one real-world reference.

### 10.2 Info cards (first occurrence)

Short (≤ 60 words), plain-language cards. They pop up the first time something happens, can be dismissed with one tap, and are collected in the glossary.

| Trigger | Card |
|---|---|
| First worm level | What is a worm? |
| First AI-worm level | What is an AI-worm? An LLM inside every copy |
| Discovery card | What is a vulnerability? What is a zero-day? |
| First infection via `remote` / `prompt` | Exploits vs. prompt injection |
| First invalid attempt | Why blind scanning is noisy |
| First blocked channel | Firewalls and segmentation |
| Each timer stage (§7.7) | One card per stage: detection, analysis, disclosure, CVE, patch, rollout |
| First infected printer or TV | Why IoT devices are rarely patched or monitored |
| First role used (AD, mgmt, git) | Why attackers target these servers |
| First compute earned | Why attackers want computing power, and why AI needs GPUs |
| First LLM prompt | The player as the LLM: how AI agents choose actions |
| First decision timeout | Autonomous AI acting without human oversight |
| First message board | Decentralised malware and command-and-control |
| First machine taken offline, first strand analysis, first *Mutate*, each alert stage | Incident response; antivirus signatures vs. polymorphic code |
| First *Decoy*, *Ticket flood*, *Mail to spam* | Limited security staff, alert fatigue, why alert channels matter |
| First compute link, first *Research* | Distributed computing; AI-assisted vulnerability discovery |
| Each skill learned | The real-world concept behind it (from the skill's `info`) |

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
| Heat | 0–100 per machine that runs a copy; 100 = taken offline (§8.4) |
| Compute heat per day | 2.5 × √CU (worm levels: 2 / 0.8 / 1.5, because a classic worm cannot throttle) × intensity × watch × noiseMul (× 0.5 admin); intensity Low 0.25 / Medium 0.6 / High 1.5 |
| Lie low | Action, 4 days: −8 heat per day; no compute, no other skill; needs at least 5 heat |
| Watch | monitoringFactor × stage (1 / 1.25 / 1.5 / 2 / 2.5) × 1.5 for 4 days in a segment where a machine was taken offline |
| Attempt noise scale | 0.2 |
| Alert value | Heat × 0.02; +8 per machine taken offline; +15 per worm found (min. *Malicious*); +10 per analysed strand (min. *Alert*) |
| Alert stages | Normal 0 · Suspicion raised 20 · Malicious behaviour detected 45 · Alert 70 · Ultima ratio 90 |
| Inspection | 4 / 2 / 1 / 0.5 / 0.25 days by stage |
| Signature reversal | 3 / 3 / 2 / 1 / 0.5 days by stage |
| Stage delays (2 → 3 → 4 → 5) | 3 d, 2 d, 7 d, 10 d; halved at *Ultima ratio* |
| Patch delay after release: fast / normal / slow / never | 0 d (workaround already applied) / 3 d / 14 d / ∞, each ± 50 %; × 0.5 from *Alert*, × 0.25 at *Ultima ratio* |
| Compute settings (AI-worm) | Low 25 % / Medium 50 % (default) / High 100 % of effective CU |
| Skill costs (CU of recharge) | Discover hosts 3, Discover vulnerabilities 4, Exploit 6, Trick AI assistant 8, Decoy 8, Message board 8, Ticket flood 10, Mail to spam 12, Become admin 10, Fake logs 12, Steal passwords 14, Spread on its own 16, Mutate 30 + 5 per copy, Research 40 |
| Pooled skills | Research: recharges with the board network's compute; worm-wide cooldown 3 d |
| Minimum capacity (0.9) | CU of cluster members not lying low: 0 Exploit, Discover hosts, Discover vulnerabilities, Message board · 8 Trick AI assistant, Spread on its own, Become admin, Decoy · 12 Fake logs · 16 Steal passwords, Mail to spam, Exploit firewall · 24 Ticket flood, Mutate · 48 Research |
| Mutate (0.9) | 30 CU + 5 CU per member + 0.1 × the learned skill's price, from the cluster's pool; two new strands, divided evenly over the members; the whole worm learns the skill |
| Payload weight | 6 skills standard; per extra skill +10 % noise, −6 % replication |
| Strict firewall rules | 2 days after *Malicious behaviour detected* (AI-worm); holes from *Exploit firewall* last 6 days |
| Board traffic heat | Per day: copy 0.04 × its used CU; boards 0.1 × their cluster's used CU × (1 + 0.1 per item held), ×2 from *Malicious*, split equally among the cluster's boards; all × watch |
| Message board compute bonus | +5 % per other offspring in the same board network, max +100 % |
| Stealth skills against the team | Decoy: inspections and analyses at half speed for 3 d; Ticket flood: running analyses −25 %; Mail to spam: no alert from heat for 5 d; Fake logs: −30 heat here |
| Message-board sync | Once per day |
| Compute link noise | 0.05 × lent CU × monitoringFactor per day, on both ends |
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
7. **LLM prompts:**
   - With 20 copies, how many open bubbles stay manageable on a phone? 0.9 answers this with one prompt per cluster (§7.9.6).
   - Should unanswered copies nudge the player after a while?
8. **Compute links:** the design is still in progress (§7.9.4). With clusters pooling compute (§7.9.6) they may no longer be needed.
9. **Retiring boards:** with clusters, a board that lies low breaks its cluster up for 4 days (§7.9.6). Is a permanent *Demote board* option that wipes its contents still needed?
10. **Knowledge per offspring:** only exploits are local for now. Should map knowledge be local too?
11. **Loadout:** is six skills the right standard weight? Should some skills weigh more than others?
12. **Sound design.**
13. **Content of the institute and paper links** (§4.2, §10.4).
14. **Languages** beyond English.
15. **Tech stack:** not decided. Constraints: static hosting, no backend, progress in local storage, smooth on low-end phones with ≤ 50 nodes on screen.
16. **Incident response (§7.15):**
    - Decided: heat per machine, one hidden alert value with five stages that never go back, strand analysis with a countdown, Mutate as the answer (Recode in 0.8). Patches only remove movement options (§7.7). The same rules apply to worm levels.
    - Open: thresholds and timings; whether user activity (working hours) should change heat. A day/night cycle was rejected as too much complexity.
17. **Countermeasure choice:** fixed per state, or does the blue team pick the countermeasure that hurts the worm most (simple AI)?
18. **Clusters (§7.9.6):**
    - How does the map show a machine's strand without clutter?
    - Should Discover hosts and Discover vulnerabilities act from every member at once?
    - Behaviour detection as a late stage rule: e.g. at *Ultima ratio* one analysis deletes every strand of the family?
    - Minimum capacities and Mutate's cost need balancing.
    - Lie low at any time makes heat easy to manage: a careful player never has a machine taken offline, so analyses (and Mutate) rarely come into play. A cooldown before the same machine can lie low again was tried in the balance bot: level 2 then collapses (0/30). Needs a decision and tuning.
19. **Passive skills (later):** skills that change how a copy behaves on its own. First candidate, *Kill worm*: a copy deletes itself when its machine is taken offline, so no analysis starts. It stops working from *Alert* (the team then collects samples while the machine is still running). Its cost would be its price plus the payload weight. A button instead of a passive was rejected: players would wait for 99 % heat and tap at the last second.

*To be continued.*
