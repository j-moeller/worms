/* Simulation engine (DESIGN.md §7, §8). No DOM access: runs in the browser and in Node. */
(function (root) {
  const WG = root.WG;
  const T = WG.TUN;
  const STATE_IDX = Object.fromEntries(WG.STATES.map((s, i) => [s, i]));

  function rngFrom(seed) { // mulberry32
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const allows = (rule, ch) => rule === '*' || (Array.isArray(rule) && rule.includes(ch));
  const allowsAny = (rule) => rule === '*' || (Array.isArray(rule) && rule.length > 0);

  class Sim {
    /**
     * @param level  LevelDef from WG.LEVELS
     * @param opts   { build } for worm levels, { skills } for AI-worm levels, { seed }
     */
    constructor(level, opts = {}) {
      this.level = level;
      this.mode = level.mode;
      this.rng = rngFrom(opts.seed ?? (Date.now() & 0xffffffff));
      this.scn = WG.SCENARIOS[level.scenario];
      this.vulns = JSON.parse(JSON.stringify(WG.VULNS));
      this.skills = new Set(opts.skills || []);
      this.tick = 0;
      this.log = [];
      this.cards = [];
      this.seenCards = new Set();
      this.compute = { rate: 0, earned: 0, peak: 0 };
      this.goal = level.goal;
      this.goalReached = false;
      this.outcome = null;
      this.history = [{ day: 0, infected: 1, earned: 0 }];
      this.stats = { peakInfected: 0, everInfected: new Set(), everDetected: new Set(), timeouts: 0, decisions: 0, variants: 1, researched: 0 };
      this.variantSeq = 1;

      // malware build
      const b = opts.build || {};
      this.malware = {
        exploits: new Set([level.zeroDay, ...(b.exploits || [])]),
        roles: new Set(b.roles || []),
        aggression: b.aggression ?? 1,
        stealth: b.stealth ?? 0,
        persistence: !!b.persistence,
      };
      if (this.mode === 'aiWorm') {
        for (const id of this.skills) if (WG.SKILLS[id] && WG.SKILLS[id].vuln) this.malware.exploits.add(WG.SKILLS[id].vuln);
      }

      // segments & links
      this.segs = Object.fromEntries(this.scn.segments.map((s) => [s.id, s]));
      this.links = this.scn.links.map((l, i) => Object.assign({ id: 'L' + i, closedUntil: -1 }, l));

      // nodes
      this.nodes = {};
      for (const d of this.scn.nodes) {
        const t = WG.NODE_TYPES[d.type];
        const segs = d.seg ? [d.seg] : this.links.filter((l) => l.via === d.id).flatMap((l) => [l.a, l.b]);
        this.nodes[d.id] = {
          id: d.id, type: d.type, t, segs: [...new Set(segs)], x: d.x, y: d.y,
          cu: t.cu, mon: t.mon, cadence: t.patch, value: t.value, stack: t.stack.slice(), role: t.role,
          infection: 'clean', suspicion: 0, patched: new Set(), online: true, timesCleaned: 0,
          variant: null, knows: null, setting: 'medium', board: false, autonomous: false, credentials: false,
          parent: null, infectedVia: null, detectedAt: -1, acc: 0, patchAt: {},
        };
      }
      this.mailHub = Object.values(this.nodes).find((n) => n.role === 'mailHub') || null;

      // n-days are public: patched everywhere except devices that never (or slowly) patch
      for (const [vid, v] of Object.entries(this.vulns)) {
        if (v.origin !== 'nDay') continue;
        for (const n of Object.values(this.nodes)) {
          if (!n.stack.includes(v.software)) continue;
          if (n.cadence === 'never') continue;
          if (n.cadence === 'slow' && this.rng() < 0.5) continue;
          n.patched.add(vid);
        }
      }

      // defenders
      this.def = {
        state: 'unknown', investigation: 0, contained: 0,
        analysts: 3, decoys: [], spamUntil: -1, mailOfflineUntil: -1, passwordReset: false,
        signatures: new Set(), cm: [], found: false,
      };
      this.timers = {}; // per vulnerability: CVE track
      this.used = new Set();

      // AI-worm state
      this.ai = this.mode === 'aiWorm' ? {
        thinking: T.thinkThreshold, decision: null, lastDecisionTick: -999, lastRecode: -1e9, lastResearch: -1e9,
        known: new Set(), boardComp: {}, compSize: {},
      } : null;

      // patient zero
      const pz = this.nodes[level.entry[0]];
      this.infect(pz, null, level.zeroDay, true);
      if (this.ai) this.reveal(pz.segs, false);
      this.event(`Patient zero: ${pz.id} (${pz.t.name}) infected with ${this.vulns[level.zeroDay].name}.`, 'infect');
    }

    /* ---------- helpers ---------- */
    get day() { return this.tick / 24; }
    rand(arr) { return arr[Math.floor(this.rng() * arr.length)]; }
    event(text, kind = 'info') { this.log.push({ day: Math.floor(this.day) + 1, text, kind }); }
    card(id, title, body) {
      if (this.seenCards.has(id)) return;
      this.seenCards.add(id);
      this.cards.push({ id, title, body });
    }
    stateIdx() { return STATE_IDX[this.def.state]; }
    active(n) { return (n.infection === 'infected' || n.infection === 'detected') && n.online; }
    activeNodes() { return Object.values(this.nodes).filter((n) => this.active(n)); }
    usedCU(n) {
      if (!this.active(n)) return 0;
      return this.mode === 'aiWorm' ? n.cu * T.settingShare[n.setting] : n.cu;
    }
    linkBetween(s1, s2) {
      return this.links.find((l) => (l.a === s1 && l.b === s2) || (l.a === s2 && l.b === s1));
    }
    linkClosed(l) { return l.closedUntil > this.tick; }
    rule(l, from) { return l.a === from ? l.aToB : l.bToA; }

    reachable(S, T2, ch) {
      if (T2.infection === 'isolated' || !T2.online || S.infection === 'isolated') return false;
      for (const a of S.segs) for (const b of T2.segs) {
        if (a === b) { if (allows(this.segs[a].internal, ch)) return true; continue; }
        const l = this.linkBetween(a, b);
        if (l && !this.linkClosed(l) && allows(this.rule(l, a), ch)) return true;
      }
      return false;
    }
    reachAny(S, T2) {
      if (T2.infection === 'isolated' || S.infection === 'isolated') return false;
      for (const a of S.segs) for (const b of T2.segs) {
        if (a === b) { if (allowsAny(this.segs[a].internal)) return true; continue; }
        const l = this.linkBetween(a, b);
        if (l && !this.linkClosed(l) && (allowsAny(l.aToB) || allowsAny(l.bToA))) return true;
      }
      return false;
    }
    mailUp() { return this.mailHub && this.def.mailOfflineUntil <= this.tick && this.mailHub.infection !== 'isolated'; }
    viaLink(S, T2) { // monitored link crossed between S and T (for noise at the via node)
      for (const a of S.segs) for (const b of T2.segs) {
        if (a === b) return null;
        const l = this.linkBetween(a, b);
        if (l) return l;
      }
      return null;
    }

    /** can S exploit T with vulnerability vid? */
    canExploit(S, T2, vid) {
      const v = this.vulns[vid];
      if (!v || S === T2) return false;
      if (T2.infection !== 'clean' || !T2.online) return false;
      if (!T2.stack.includes(v.software) || T2.patched.has(vid)) return false;
      if (v.vector === 'prompt') {
        if (this.mode === 'aiWorm' && !this.skills.has('prompt')) return false;
        const hub = this.mailHub;
        if (!this.mailUp()) return false;
        const sOk = S === hub || this.reachable(S, hub, 'mail');
        const tOk = T2 === hub || this.reachable(T2, hub, 'mail');
        return sOk && tOk;
      }
      return this.reachable(S, T2, WG.SOFTWARE[v.software].channel);
    }

    noiseMul() { return (1 - 0.25 * (this.malware.stealth || 0)) * (this.skills.has('lowProfile') ? 0.75 : 1); }
    heat(n, amount) {
      if (!n || amount <= 0) return;
      let a = amount * T.monFactor[Math.max(0, Math.min(3, n.mon))];
      if (this.stateIdx() >= STATE_IDX.patched && n.variant && this.def.signatures.has(n.variant)) a *= 1.5;
      n.suspicion = Math.min(120, n.suspicion + a);
    }

    infect(T2, parent, via, silent) {
      T2.infection = 'infected';
      T2.infectedVia = via;
      T2.parent = parent ? parent.id : null;
      T2.suspicion = Math.max(0, T2.suspicion);
      T2.variant = parent ? parent.variant : 'v1';
      T2.knows = parent && parent.knows ? new Set(parent.knows) : new Set(this.malware.exploits);
      T2.setting = 'medium';
      T2.board = false; T2.autonomous = false; T2.credentials = false;
      this.stats.everInfected.add(T2.id);
      if (via && this.vulns[via]) this.useVuln(via);
      if (this.ai) this.reveal(T2.segs, false);
      if (!silent) this.event(`${T2.id} infected${via && this.vulns[via] ? ' via ' + this.vulns[via].name : via ? ' (' + via + ')' : ''}.`, 'infect');
      if (T2.t.mon === 0 && !silent) this.card('iot', 'Nobody watches the printer', 'Printers, smart TVs and other embedded devices are rarely monitored and almost never patched. Malware can hide there for a long time.');
    }

    useVuln(vid) {
      if (this.used.has(vid)) return;
      this.used.add(vid);
      const v = this.vulns[vid];
      if (v.origin === 'nDay') { this.timers[vid] = { vuln: vid, stage: 6, next: Infinity }; return; }
      this.timers[vid] = { vuln: vid, stage: 0, next: this.def.found ? this.tick + 72 : Infinity };
    }

    attempt(S, T2, vid, bonus = 0) {
      const v = this.vulns[vid];
      const noise = v.noise * (1 + 0.5 * (this.malware.aggression || 0)) * this.noiseMul() * T.noiseScale;
      if (!this.canExploit(S, T2, vid)) { this.heat(S, noise * 0.2); return false; } // blind scanning: a little noise on the source
      this.heat(S, noise * 0.4);
      this.heat(T2, noise);
      const l = this.viaLink(S, T2);
      if (l && l.monitored && l.via) this.heat(this.nodes[l.via], noise * 0.5);
      if (this.rng() < Math.min(0.98, v.rel + bonus)) { this.infect(T2, S, vid); return true; }
      return false;
    }

    /** nodes S might talk to: own and directly linked segments, plus via nodes */
    neighbourhood(S) {
      const segs = new Set(S.segs);
      for (const a of S.segs) for (const l of this.links) {
        if (l.a === a) segs.add(l.b); if (l.b === a) segs.add(l.a);
      }
      return Object.values(this.nodes).filter((n) => n !== S && n.segs.some((s) => segs.has(s)));
    }

    /* ---------- main loop ---------- */
    step() {
      if (this.outcome) return;
      this.tick++;
      const newDay = this.tick % 24 === 0;
      const act = this.activeNodes();

      // compute
      let rate = 0, earnedTick = 0;
      for (const n of act) {
        const u = this.usedCU(n);
        rate += u;
        const bonus = this.ai ? Math.min(T.boardBonusMax, T.boardBonusPer * ((this.ai.compSize[this.ai.boardComp[n.id]] || 1) - 1)) : 0;
        earnedTick += (u * (1 + bonus) * (this.skills.has('efficient') ? 1.25 : 1)) / 24;
        this.heat(n, (T.computeNoise * u) / 24);
      }
      this.compute.rate = rate;
      this.compute.peak = Math.max(this.compute.peak, rate);
      this.compute.earned += earnedTick;
      if (!this.goalReached && this.compute.earned >= this.goal) {
        this.goalReached = true;
        this.event(this.mode === 'worm' ? `Compute goal reached: level counts as played.` : `Compute goal reached: next level unlocked!`, 'goal');
      }

      // malware acts
      if (this.mode === 'worm') {
        const perTick = ((this.malware.aggression + 1) * T.wormAttemptsPerDay * (1 - 0.15 * this.malware.stealth)) / 24;
        for (const n of act) this.autoSpread(n, perTick, n.knows);
      } else {
        for (const n of act) if (n.autonomous) this.autoSpread(n, (2 * T.wormAttemptsPerDay) / 24, n.knows);
        this.think(rate);
      }
      if (newDay) {
        this.daily();
        this.history.push({ day: this.tick / 24, infected: this.activeNodes().length, earned: this.compute.earned, state: this.def.state });
      }

      // decay & detection
      for (const n of Object.values(this.nodes)) {
        if (n.suspicion > 0) n.suspicion = Math.max(0, n.suspicion - (T.decayPerDay * (n.setting === 'off' && this.ai ? 3 : 1)) / 24);
        if (n.infection === 'infected' && n.suspicion >= 100) this.detect(n);
        if (n.infection === 'detected' && this.stateIdx() >= STATE_IDX.suspicionRaised && this.tick - n.detectedAt >= 6) {
          n.infection = 'isolated';
          this.event(`Defenders isolated ${n.id}.`, 'defense');
        }
        // patch rollout
        for (const [vid, at] of Object.entries(n.patchAt)) {
          if (at <= this.tick) { delete n.patchAt[vid]; this.applyPatch(n, vid); }
        }
      }

      this.defenders();
      this.cves();

      const stillActive = this.activeNodes().length;
      this.stats.peakInfected = Math.max(this.stats.peakInfected, stillActive);
      if (stillActive === 0) this.end('eradicated');
    }

    autoSpread(n, perTick, knows) {
      n.acc += perTick;
      while (n.acc >= 1) {
        n.acc -= 1;
        const cand = this.neighbourhood(n);
        if (!cand.length || !knows || !knows.size) return;
        const vids = [...knows].filter((v) => this.vulns[v].vector !== 'prompt' || this.mode === 'worm' || this.skills.has('prompt'));
        if (!vids.length) return;
        this.attempt(n, this.rand(cand), this.rand(vids));
      }
    }

    daily() {
      const act = this.activeNodes();
      // roles: stolen domain credentials
      const ad = act.find((n) => n.role === 'domainControl' && (this.mode === 'worm' ? this.malware.roles.has('domainControl') : n.credentials));
      if (ad && !this.def.passwordReset) {
        const targets = Object.values(this.nodes).filter((t) => t.t && ['devLaptop', 'devWorkstation', 'deptPC'].includes(t.type) && t.infection === 'clean' && this.reachable(t, ad, 'directory'));
        for (let i = 0; i < 2 && targets.length; i++) {
          const t = targets.splice(Math.floor(this.rng() * targets.length), 1)[0];
          this.heat(ad, 3);
          if (this.rng() < 0.6) this.infect(t, ad, 'credentials');
        }
      }
      // self-replicating prompts keep spreading from infected assistants
      if (this.mode === 'aiWorm' && this.skills.has('prompt')) {
        for (const n of act) {
          if (!n.stack.includes('aiAssistant')) continue;
          const vid = [...n.knows].find((v) => this.vulns[v].vector === 'prompt');
          if (!vid) continue;
          const ts = Object.values(this.nodes).filter((t) => this.canExploit(n, t, vid));
          if (ts.length) this.attempt(n, this.rand(ts), vid);
        }
      }
      if (this.ai) this.syncBoards();
    }

    /* ---------- defenders (§7.15) ---------- */
    detect(n) {
      n.infection = 'detected';
      n.detectedAt = this.tick;
      this.stats.everDetected.add(n.id);
      this.event(`${n.id} detected (${n.t.name}).`, 'detect');
      this.card('detect', 'Detected', 'Every action makes noise. Well-monitored machines turn noise into an alert faster. Detected machines give the security team a lead.');
      if (!this.def.found) this.def.investigation += n.value >= 3 ? T.investigationPerDetectV3 : T.investigationPerDetect;
      else if (n.variant) this.def.signatures.add(n.variant);
      if (this.stateIdx() < STATE_IDX.suspicionRaised) this.setState('suspicionRaised');
      if (this.def.found && n.value >= 3 && this.stateIdx() < STATE_IDX.highPriority) this.setState('highPriority');
    }

    teamRate() {
      const busy = this.def.decoys.filter((u) => u > this.tick).length;
      let f = Math.max(0, (this.def.analysts - busy) / this.def.analysts);
      if (this.def.spamUntil > this.tick) f *= 0.5;
      return f;
    }

    defenders() {
      const d = this.def;
      const f = this.teamRate();
      if (!d.found) {
        d.investigation += (T.investigationBase * f) / 24;
        const maxHeat = Math.max(0, ...this.activeNodes().map((n) => n.suspicion));
        if (this.stateIdx() < STATE_IDX.weirdBehavior && (d.investigation >= 25 || maxHeat > 50)) this.setState('weirdBehavior');
        if (this.stateIdx() < STATE_IDX.suspicionRaised && d.investigation >= 50) this.setState('suspicionRaised');
        if (d.investigation >= 100) this.setState('found');
      } else {
        const known = Object.values(this.nodes).filter((n) => n.infection === 'detected' || n.infection === 'isolated').length;
        const cms = this.activeCMs().length;
        const since = (this.tick - d.foundTick) / 24;
        d.contained += ((T.containedBase + T.containedRampPerDay * since + T.containedPerKnown * known + T.containedPerCM * cms) * f) / 24;
        if (this.stateIdx() < STATE_IDX.highPriority && d.contained >= 30) this.setState('highPriority');
        if (this.stateIdx() < STATE_IDX.patched && d.contained >= 60) this.setState('patched');
        if (d.contained >= 100) { d.contained = 100; this.setState('contained'); this.end('contained'); return; }
        // cleanup (reimage) once per day
        if (this.tick % 24 === 12) {
          const iso = Object.values(this.nodes).filter((n) => n.infection === 'isolated').sort((a, b) => b.value - a.value);
          const k = T.cleanupPerDay + (this.stateIdx() >= STATE_IDX.highPriority ? 1 : 0);
          for (const n of iso.slice(0, k)) this.reimage(n);
        }
      }
      d.investigation = Math.max(0, Math.min(100, d.investigation));
      d.contained = Math.max(0, Math.min(100, d.contained));
    }

    activeCMs() {
      const out = [];
      if (this.links.some((l) => this.linkClosed(l))) out.push('Non-essential hops shut down');
      if (this.def.mailOfflineUntil > this.tick) out.push('Mail server offline');
      return out;
    }

    setState(s) {
      const d = this.def;
      if (STATE_IDX[s] <= this.stateIdx()) return;
      d.state = s;
      this.event(`Incident: ${WG.STATE_NAMES[s]}.`, 'state');
      if (s === 'weirdBehavior') this.card('weird', 'Weird behaviour', 'Users report slow machines and odd traffic. The security team starts to look closer. Their investigation meter always advances, even when you are quiet.');
      if (s === 'found') {
        d.found = true;
        d.foundTick = this.tick;
        d.investigation = 100;
        for (const n of this.activeNodes()) if (n.variant) d.signatures.add(n.variant);
        for (const t of Object.values(this.timers)) if (t.stage === 0) { t.stage = 1; t.next = this.tick + T.stageDays[2] * 24; }
        this.event('The security team has found the worm. Containment begins.', 'state');
        this.card('found', 'Found!', 'The team knows the worm and the vulnerabilities it used. The Contained bar now fills; when it is full, the round ends. Each vulnerability goes to its vendor: disclosure, CVE, patch.');
      }
      if (s === 'highPriority') {
        d.analysts = 4;
        for (const l of this.links) if (l.essential === false) l.closedUntil = this.tick + 5 * 24;
        if (this.links.some((l) => l.essential === false)) this.event('Countermeasure: non-essential hops shut down for 5 days.', 'defense');
        if (this.mailHub) { d.mailOfflineUntil = this.tick + 3 * 24; this.event('Countermeasure: mail server taken offline for 3 days.', 'defense'); }
        d.passwordReset = true;
        this.event('Countermeasure: domain-wide password reset.', 'defense');
        this.card('hp', 'High priority', 'Management escalates. Countermeasures hurt the company too, so most are temporary: you can try to wait them out.');
      }
      if (s === 'patched') this.event('Antivirus signatures deployed; patch rollouts prioritised.', 'defense');
    }

    reimage(n) {
      n.infection = 'clean'; n.suspicion = 0; n.variant = null; n.knows = null; n.board = false; n.autonomous = false; n.credentials = false;
      n.timesCleaned++;
      for (const [vid, t] of Object.entries(this.timers)) if (t.stage >= 5) n.patched.add(vid);
      this.event(`${n.id} reimaged (clean).`, 'defense');
    }

    applyPatch(n, vid) {
      if (n.patched.has(vid)) return;
      n.patched.add(vid);
      if (this.mode === 'worm' && !this.malware.persistence && this.active(n) && n.infectedVia === vid) {
        n.infection = 'clean'; n.suspicion = 0; n.variant = null; n.knows = null;
        this.event(`${n.id} patched and rebooted: the worm did not survive (no persistence).`, 'defense');
      }
    }

    cves() {
      for (const t of Object.values(this.timers)) {
        if (t.stage >= 6) continue;
        if (t.stage === 0) {
          if (t.next <= this.tick) { t.stage = 1; t.next = this.tick + T.stageDays[2] * 24; this.cveEvent(t); }
          continue;
        }
        if (t.stage === 5) {
          const pending = Object.values(this.nodes).some((n) => n.patchAt[t.vuln] !== undefined);
          if (!pending) { t.stage = 6; this.cveEvent(t); }
          continue;
        }
        if (this.tick < t.next) continue;
        t.stage++;
        const v = this.vulns[t.vuln];
        if (t.stage === 4) {
          for (const n of Object.values(this.nodes)) if (n.stack.includes(v.software) && n.cadence === 'fast') this.applyPatch(n, t.vuln);
          this.card('cve', 'CVE assigned', 'The vulnerability gets a public ID and an advisory. Well-run machines apply a workaround at once. A patch follows.');
        }
        if (t.stage === 5) {
          const half = this.stateIdx() >= STATE_IDX.patched ? 0.5 : 1;
          for (const n of Object.values(this.nodes)) {
            if (!n.stack.includes(v.software) || n.patched.has(t.vuln)) continue;
            const base = T.patchDelay[n.cadence];
            if (!isFinite(base)) continue;
            n.patchAt[t.vuln] = this.tick + Math.round(base * half * 24 * (0.5 + this.rng()));
          }
          this.card('patch', 'Patch released', 'Patched machines can no longer be infected through this vulnerability. Infected machines stay infected. Devices that never patch stay open forever.');
        }
        const next = { 2: T.stageDays[3], 3: T.stageDays[4], 4: T.stageDays[5] }[t.stage];
        let delay = (next || 0) * 24;
        if (t.stage === 4 && this.def.spamUntil > this.tick) delay += 72;
        t.next = this.tick + delay;
        this.cveEvent(t);
      }
    }
    cveEvent(t) {
      const v = this.vulns[t.vuln];
      const label = t.stage === 4 ? `CVE-GAME-${String(100 + Object.keys(this.vulns).indexOf(t.vuln)).padStart(4, '0')} assigned` : WG.CVE_STAGES[t.stage];
      this.event(`${v.name}: ${label}.`, 'cve');
    }

    end(outcome) {
      if (this.outcome) return;
      this.outcome = outcome;
      this.event(outcome === 'contained' ? 'The worm has been contained. Round over.' : outcome === 'eradicated' ? 'No active copies left. Round over.' : 'You left the level.', 'end');
    }

    /* ---------- AI-worm (§7.9) ---------- */
    reveal(segs, withLinked) {
      const set = new Set(segs);
      if (withLinked) for (const a of segs) for (const l of this.links) { if (l.a === a) set.add(l.b); if (l.b === a) set.add(l.a); }
      for (const n of Object.values(this.nodes)) if (n.segs.some((s) => set.has(s))) this.ai.known.add(n.id);
    }
    isKnown(n) { return !this.ai || this.ai.known.has(n.id); }

    think(rate) {
      const ai = this.ai;
      ai.thinking += rate / 24;
      if (ai.decision) return;
      if (this.tick - ai.lastDecisionTick < T.minDecisionGapDays * 24) return;
      if (ai.thinking < T.thinkThreshold) return;
      const nodes = this.activeNodes().filter((n) => this.usedCU(n) > 0);
      if (!nodes.length) return;
      // who has the idea: weighted by used compute
      let total = nodes.reduce((s, n) => s + this.usedCU(n), 0), r = this.rng() * total, who = nodes[0];
      for (const n of nodes) { r -= this.usedCU(n); if (r <= 0) { who = n; break; } }
      const options = this.buildOptions(who);
      if (!options.length) return;
      ai.thinking -= T.thinkThreshold;
      ai.lastDecisionTick = this.tick;
      ai.decision = { node: who.id, options, remaining: T.decisionSeconds };
      this.stats.decisions++;
    }

    buildOptions(n) {
      const has = (s) => this.skills.has(s) || WG.START_SKILLS.includes(s);
      const u = this.usedCU(n);
      const si = this.stateIdx();
      const cands = [];
      const known = Object.values(this.nodes).filter((t) => this.isKnown(t));
      // exploit: a known, reachable target with a vulnerability this copy knows
      const ex = [];
      for (const vid of n.knows) {
        if (this.vulns[vid].vector === 'prompt') continue;
        for (const t of known) if (this.canExploit(n, t, vid)) ex.push({ target: t.id, vuln: vid, cu: t.cu });
      }
      if (ex.length) { ex.sort((a, b) => b.cu - a.cu + (this.rng() - 0.5) * 6); cands.push({ skill: 'exploit', ...ex[0], w: 5 }); }
      if (has('prompt') && this.skills.has('prompt')) {
        const pv = [...n.knows].find((v) => this.vulns[v].vector === 'prompt');
        if (pv) {
          const ts = known.filter((t) => this.canExploit(n, t, pv));
          if (ts.length) cands.push({ skill: 'prompt', target: this.rand(ts).id, vuln: pv, w: 4 });
        }
      }
      const unknownNear = this.neighbourhood(n).some((t) => !this.isKnown(t));
      cands.push({ skill: 'recon', w: unknownNear ? 3 : 0.5 });
      if (n.suspicion > 10) cands.push({ skill: 'lieLow', w: n.suspicion > 50 ? 3 : 1 });
      if (!n.board) cands.push({ skill: 'board', w: this.activeNodes().length > 2 ? 2 : 0.7 });
      if (this.skills.has('autonomous') && !n.autonomous) cands.push({ skill: 'autonomous', w: 1.5 });
      if (this.skills.has('decoy') && si >= STATE_IDX.suspicionRaised) cands.push({ skill: 'decoy', w: 1 });
      if (this.skills.has('ticketFlood') && si >= STATE_IDX.weirdBehavior) cands.push({ skill: 'ticketFlood', w: 1 });
      if (this.skills.has('mailSpam') && n.role === 'mailHub' && this.def.spamUntil <= this.tick) cands.push({ skill: 'mailSpam', w: 2 });
      if (this.skills.has('credentials') && n.role === 'domainControl' && !n.credentials) cands.push({ skill: 'credentials', w: 4 });
      if (this.skills.has('research') && this.poolCU(n) >= T.researchMinCU && this.tick - this.ai.lastResearch >= T.researchCooldownDays * 24) {
        const sw = this.researchTarget(n);
        if (sw) cands.push({ skill: 'research', software: sw, w: 2 });
      }
      const out = [];
      if (this.skills.has('recode') && this.def.found && this.poolCU(n) >= T.recodeMinCU && this.tick - this.ai.lastRecode >= T.recodeCooldownDays * 24) out.push({ skill: 'recode' }); // guaranteed emergency slot
      const pool = cands.filter((c) => c.w > 0);
      while (out.length < 3 && pool.length) {
        const total = pool.reduce((s, c) => s + c.w, 0);
        let r = this.rng() * total, i = 0;
        for (; i < pool.length; i++) { r -= pool[i].w; if (r <= 0) break; }
        const c = pool.splice(Math.min(i, pool.length - 1), 1)[0];
        delete c.w;
        out.push(c);
      }
      return out;
    }

    /** compute a node can bring to bear: its own, or its whole board network's */
    poolCU(n) {
      const c = this.ai.boardComp[n.id];
      if (c === undefined) return this.usedCU(n);
      return this.activeNodes().filter((m) => this.ai.boardComp[m.id] === c).reduce((s, m) => s + this.usedCU(m), 0);
    }

    researchTarget(n) {
      const covered = new Set([...n.knows].map((v) => this.vulns[v].software));
      const seen = {};
      for (const t of Object.values(this.nodes)) {
        if (!this.isKnown(t) || t.infection !== 'clean') continue;
        for (const s of t.stack) if (!covered.has(s)) seen[s] = (seen[s] || 0) + t.cu + 1;
      }
      const best = Object.entries(seen).sort((a, b) => b[1] - a[1])[0];
      return best ? best[0] : null;
    }

    describe(o) {
      const v = o.vuln && this.vulns[o.vuln];
      switch (o.skill) {
        case 'exploit': return { title: `Exploit ${o.target}`, sub: `with ${v.name} · ${this.nodes[o.target].t.name}` };
        case 'prompt': return { title: `Mail a prompt to ${o.target}`, sub: `self-replicating · ${v.name}` };
        case 'recon': return { title: 'Recon', sub: 'reveal nearby segments' };
        case 'lieLow': return { title: 'Lie low', sub: '−30 suspicion here' };
        case 'board': return { title: 'Promote to message board', sub: 'share findings, more compute' };
        case 'autonomous': return { title: 'Autonomous spreading', sub: 'scan on its own, like a worm' };
        case 'decoy': return { title: 'Decoy', sub: 'tie up an analyst, sacrifice this node' };
        case 'ticketFlood': return { title: 'Ticket flood', sub: 'defenders −5 %' };
        case 'mailSpam': return { title: 'Mail to spam', sub: 'alerts in spam for 5 days' };
        case 'credentials': return { title: 'Steal credentials', sub: 'log in to clients' };
        case 'recode': return { title: 'Re-code (emergency)', sub: `new variant · Contained −${T.recodeDrop} %` };
        case 'research': return { title: 'Research vulnerability', sub: `in ${WG.SOFTWARE[o.software].name}` };
      }
      return { title: o.skill, sub: '' };
    }

    /** advance the decision countdown by real seconds; returns true if it timed out */
    realTime(sec) {
      const d = this.ai && this.ai.decision;
      if (!d || this.outcome) return false;
      d.remaining -= sec;
      if (d.remaining <= 0) {
        this.stats.timeouts++;
        const i = Math.floor(this.rng() * d.options.length);
        this.event(`No decision in time: the LLM picked "${this.describe(d.options[i]).title}" on its own.`, 'ai');
        this.card('timeout', 'The AI acted on its own', 'Nobody answered, so the LLM chose at random. Autonomous AI agents act without human oversight, for better or worse.');
        this.choose(i);
        return true;
      }
      return false;
    }

    choose(i) {
      const d = this.ai.decision;
      if (!d) return;
      this.ai.decision = null;
      const o = d.options[i];
      const n = this.nodes[d.node];
      if (!n || !this.active(n)) return;
      const k = this.noiseMul();
      switch (o.skill) {
        case 'exploit': case 'prompt': {
          const t = this.nodes[o.target];
          if (!this.attempt(n, t, o.vuln, 0.2)) this.event(`${n.id} failed to infect ${t.id}.`, 'ai');
          break;
        }
        case 'recon':
          this.reveal(n.segs, true); this.heat(n, 3 * k);
          this.event(`${n.id} looked around.`, 'ai');
          break;
        case 'lieLow': n.suspicion = Math.max(0, n.suspicion - 30); this.event(`${n.id} hid its traces.`, 'ai'); break;
        case 'board':
          n.board = true; this.syncBoards();
          this.event(`${n.id} is now a message board.`, 'ai');
          this.card('board', 'Message board', 'Copies that can reach a board share what they know and coordinate their work: +5 % compute per connected copy. But boards are conspicuous, more so the more they hold.');
          break;
        case 'autonomous': n.autonomous = true; this.event(`${n.id} now spreads on its own.`, 'ai'); break;
        case 'decoy':
          this.heat(n, 60); this.def.decoys.push(this.tick + 72);
          this.event(`${n.id} makes a lot of noise: an analyst is busy for 3 days.`, 'ai');
          break;
        case 'ticketFlood':
          if (this.def.found) this.def.contained -= T.ticketFloodDrop; else this.def.investigation -= T.ticketFloodDrop;
          for (const m of this.activeNodes()) if (this.ai.boardComp[m.id] !== undefined) this.heat(m, 10 * k);
          this.event('Fake alerts flood the helpdesk.', 'ai');
          this.card('tickets', 'Alert fatigue', 'Security teams drown in alerts. Fake ones hide the real ones, at least for a while.');
          break;
        case 'mailSpam':
          this.def.spamUntil = this.tick + 120; this.heat(n, 40 * k);
          this.event('Security alerts now land in spam (5 days).', 'ai');
          break;
        case 'credentials': n.credentials = true; this.event('Domain credentials stolen: clients open up.', 'ai'); break;
        case 'recode': this.recode(n); break;
        case 'research': this.research(n, o.software); break;
      }
    }

    recode(n) {
      this.ai.lastRecode = this.tick;
      const comp = this.ai.boardComp[n.id];
      const members = this.activeNodes().filter((m) => m === n || (comp !== undefined && this.ai.boardComp[m.id] === comp));
      const variant = 'v' + (++this.variantSeq);
      for (const m of members) m.variant = variant;
      this.stats.variants++;
      const share = members.length / Math.max(1, this.activeNodes().length);
      this.def.contained -= T.recodeDrop * share;
      this.event(`Re-code: ${members.length} cop${members.length === 1 ? 'y' : 'ies'} now run variant ${variant}. Contained −${Math.round(T.recodeDrop * share)} %.`, 'ai');
      this.card('recode', 'Polymorphic code', 'A rewritten worm no longer matches the signatures. It buys time, but it does not undo patches, and copies the re-code cannot reach stay exposed.');
    }

    research(n, software) {
      this.ai.lastResearch = this.tick;
      const id = 'r-' + (++this.stats.researched);
      const name = WG.RESEARCH_NAMES[(this.stats.researched - 1) % WG.RESEARCH_NAMES.length];
      const kind = WG.SOFTWARE[software].kind;
      this.vulns[id] = { name, software, vector: kind === 'ai' ? 'prompt' : 'remote', rel: 0.65, noise: 3, origin: 'zeroDay' };
      n.knows.add(id);
      if (this.def.found) this.def.contained -= T.newCveDrop;
      this.event(`${n.id} found a new zero-day: ${name} in ${WG.SOFTWARE[software].name}. Only this copy knows it.${this.def.found ? ' Contained −' + T.newCveDrop + ' %.' : ''}`, 'ai');
      this.card('research', 'A new zero-day', 'AI can help find vulnerabilities. A new one opens new paths, but only the copy that found it knows it, until a message board spreads the word.');
    }

    syncBoards() {
      const ai = this.ai;
      ai.boardComp = {}; ai.compSize = {};
      const boards = this.activeNodes().filter((n) => n.board);
      if (!boards.length) return;
      const parent = boards.map((_, i) => i);
      const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
      for (let i = 0; i < boards.length; i++) for (let j = i + 1; j < boards.length; j++) {
        if (this.reachAny(boards[i], boards[j]) || this.reachAny(boards[j], boards[i])) parent[find(i)] = find(j);
      }
      const members = {};
      for (const n of this.activeNodes()) {
        const bi = boards.findIndex((b) => b === n || this.reachAny(n, b));
        if (bi < 0) continue;
        const c = find(bi);
        ai.boardComp[n.id] = c;
        (members[c] = members[c] || []).push(n);
      }
      const found = this.def.found ? 2 : 1;
      for (const [c, ms] of Object.entries(members)) {
        ai.compSize[c] = ms.length;
        const all = new Set();
        for (const m of ms) for (const v of m.knows) all.add(v);
        for (const m of ms) {
          const before = m.knows.size;
          for (const v of all) m.knows.add(v);
          if (m.knows.size > before && this.tick > 0) this.event(`${m.id} learned new exploits from a message board.`, 'ai');
        }
        // being a board is risky; the more it holds, the riskier (§7.9.3)
        for (const b of ms.filter((m) => m.board)) {
          b.suspicion += ((2 + all.size) * T.monFactor[b.mon] + ms.length * T.monFactor[b.mon]) * found * 0.5;
        }
      }
    }

    /* ---------- debrief (§10.3) ---------- */
    lessons() {
      const out = [];
      const ever = [...this.stats.everInfected].map((id) => this.nodes[id]);
      const byType = (t) => ever.filter((n) => n.type === t);
      for (const n of ever) {
        const v = this.vulns[n.infectedVia];
        if (v && v.origin === 'nDay') out.push(`${n.id} was infected through ${v.name}, a long-known vulnerability: the ${n.t.name.toLowerCase()} was never patched.`);
      }
      if (byType('printer').length || byType('smartTV').length) out.push('Printers and smart TVs sat in the same network as the PCs. A separate IoT segment would have cut that path.');
      if (ever.some((n) => n.infectedVia === 'v-parrot' || (this.vulns[n.infectedVia] || {}).vector === 'prompt')) out.push('The AI assistant acted on external mail automatically. Untrusted input should never trigger actions without a human.');
      if (ever.some((n) => n.infectedVia === 'credentials')) out.push('Domain credentials opened every client. Separate admin accounts and multi-factor login limit that.');
      const flat = this.scn.segments.filter((s) => s.internal === '*' && ever.filter((n) => n.segs.includes(s.id)).length >= 3);
      if (flat.length) out.push(`Inside ${flat.map((s) => s.name).join(', ')} every machine could reach every other. Host firewalls would have slowed the spread.`);
      if (this.stats.researched) out.push(`The AI found ${this.stats.researched} new zero-day${this.stats.researched > 1 ? 's' : ''} on its own. Faster detection matters more than ever when attackers can research at machine speed.`);
      if (!this.stats.everDetected.size) out.push('Nothing was ever detected. More monitoring on servers and endpoints would have raised the alarm sooner.');
      return [...new Set(out)].slice(0, 5);
    }

    /* ---------- for the UI ---------- */
    summary() {
      const n = Object.values(this.nodes);
      return {
        day: Math.floor(this.day) + 1,
        infected: n.filter((x) => this.active(x)).length,
        total: n.length,
      };
    }
  }

  WG.Sim = Sim;
  if (typeof module !== 'undefined') module.exports = WG;
})(typeof window !== 'undefined' ? window : globalThis);
