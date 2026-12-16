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
     * @param opts   { build } for worm levels, { skills } (the skills the AI-worm carries) for AI-worm levels, { seed }
     */
    constructor(level, opts = {}) {
      this.level = level;
      this.mode = level.mode;
      this.rng = rngFrom(opts.seed ?? (Date.now() & 0xffffffff));
      this.scn = WG.SCENARIOS[level.scenario];
      this.vulns = JSON.parse(JSON.stringify(WG.VULNS));
      this.skills = new Set(opts.skills || WG.START_SKILLS);
      this.tick = 0;
      this.log = [];
      this.cards = [];
      this.seenCards = new Set();
      this.compute = { rate: 0, earned: 0, peak: 0 };
      this.goal = level.goal;
      this.goalReached = false;
      this.outcome = null;
      this.history = [{ day: 0, infected: 1, earned: 0 }];
      this.stats = { peakInfected: 0, everInfected: new Set(), everDetected: new Set(), decisions: 0, variants: 1, researched: 0 };
      this.variantSeq = 1;

      // malware build
      const b = opts.build || level.preset || {}; // worm levels start with a fixed build
      this.malware = {
        exploits: new Set([level.zeroDay, ...(b.exploits || [])]),
        roles: new Set(b.roles || []),
        aggression: b.aggression ?? 1,
        stealth: b.stealth ?? 0,
        persistence: !!b.persistence,
      };
      // load: the more skills an AI-worm carries, the noisier it is and the less reliably it copies itself
      this.loadNoise = 1; this.loadRel = 1;
      if (this.mode === 'aiWorm') {
        for (const id of this.skills) if (WG.SKILLS[id] && WG.SKILLS[id].vuln) this.malware.exploits.add(WG.SKILLS[id].vuln);
        const extra = this.skills.size - T.loadBase;
        this.loadNoise = Math.max(0.6, 1 + T.loadNoisePer * extra);
        this.loadRel = Math.min(1.15, Math.max(0.4, 1 - T.loadRelPer * extra));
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
          infection: 'clean', suspicion: 0, base: 0, activity: 0, patched: new Set(), online: true, timesCleaned: 0,
          variant: null, knows: null, setting: 'medium', board: false, autonomous: false, credentials: false, admin: false,
          parent: null, infectedVia: null, detectedAt: -1, acc: 0, patchAt: {}, cool: null,
          checkHour: Math.floor(this.rng() * 24), notices: 0, watchedUntil: -1, // the defenders' daily look at this machine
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
        analysts: 3, decoys: [], spamUntil: -1, mailOfflineUntil: -1, passwordReset: false, firewallAt: -1, firewall: false,
        signatures: new Set(), cm: [], found: false,
      };
      this.timers = {}; // per vulnerability: CVE track
      this.used = new Set();

      // AI-worm state
      // each active copy is either waiting for a prompt (task null) or working on one skill (§7.9)
      this.ai = this.mode === 'aiWorm' ? { known: new Set(), scanned: new Set(), boardComp: {}, compSize: {}, boardOf: {}, cutFrom: {}, boardLinks: [], holes: {}, lastRecode: -99, lastResearch: -99 } : null;

      // patient zero
      const pz = this.nodes[level.entry[0]];
      this.infect(pz, null, level.zeroDay, true);
      if (this.ai) { this.reveal(pz.segs, false); this.ai.scanned.add(pz.id); }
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

    noiseMul() { return (1 - 0.25 * (this.malware.stealth || 0)) * (this.skills.has('lowProfile') ? 0.75 : 1) * this.loadNoise; }
    heat(n, amount) {
      if (!n || amount <= 0) return;
      let a = amount * T.monFactor[Math.max(0, Math.min(3, n.mon))];
      if (this.stateIdx() >= STATE_IDX.patched && n.variant && this.def.signatures.has(n.variant)) a *= 1.5;
      n.activity = Math.min(100, n.activity + a);
      n.suspicion = Math.min(100, n.base + n.activity);
    }
    /** base suspicion: follows the compute in use right now (none = 0) */
    baseSusp(n) {
      if (!this.active(n)) return 0;
      let b = T.computeBase * this.usedCU(n) * T.monFactor[Math.max(0, Math.min(3, n.mon))] * this.noiseMul();
      if (this.stateIdx() >= STATE_IDX.patched && n.variant && this.def.signatures.has(n.variant)) b *= 1.5;
      if (n.admin) b *= T.adminBase; // an admin hides its own work
      return b;
    }

    infect(T2, parent, via, silent) {
      T2.infection = 'infected';
      T2.infectedVia = via;
      T2.parent = parent ? parent.id : null;
      T2.suspicion = Math.max(0, T2.suspicion);
      T2.variant = parent ? parent.variant : 'v1';
      T2.knows = parent && parent.knows ? new Set(parent.knows) : new Set(this.malware.exploits);
      T2.setting = 'medium';
      T2.board = false; T2.autonomous = false; T2.credentials = false; T2.admin = false; T2.cool = null;
      this.stats.everInfected.add(T2.id);
      if (via && this.vulns[via]) this.useVuln(via);
      if (this.ai) { this.reveal(T2.segs, false); this.ai.scanned.add(T2.id); }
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
      if (this.rng() < Math.min(0.98, (v.rel + bonus) * this.loadRel)) { this.infect(T2, S, vid); return true; }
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
      }
      if (this.ai) this.trafficNoise();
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
        this.work();
      }
      if (newDay) {
        this.daily();
        this.history.push({ day: this.tick / 24, infected: this.activeNodes().length, earned: this.compute.earned, state: this.def.state });
      }

      // decay & detection
      for (const n of Object.values(this.nodes)) {
        // suspicion = base (compute in use now) + activity (network interaction). Activity fades a
        // little every day, until the worm is found: from then on the defenders watch all network
        // traffic, so whatever the worm does on the network stays visible.
        if (n.activity > 0 && !this.def.found) { n.activity -= (n.activity * T.activityFade) / 24; if (n.activity < 0.05) n.activity = 0; }
        n.base = this.baseSusp(n);
        n.suspicion = Math.min(100, n.base + n.activity);
        if (this.tick % 24 === n.checkHour) this.check(n);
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
    /** Board traffic makes noise, more the more compute it carries: copies send their share to the
     *  board, boards carry their whole network's traffic (more so the more they hold). */
    trafficNoise() {
      const ai = this.ai, netCU = {}, enc = this.skills.has('encrypt') ? T.encryptNoise : 1;
      for (const n of this.activeNodes()) {
        const b = ai.boardOf[n.id];
        if (!b) continue;
        const u = this.usedCU(n);
        netCU[b] = (netCU[b] || 0) + u;
        if (b !== n.id) this.heat(n, (T.commNoise * u * this.loadNoise * enc) / 24);
      }
      const found = this.def.found ? 2 : 1;
      for (const [id, cu] of Object.entries(netCU)) {
        const b = this.nodes[id];
        if (!this.active(b)) continue; // cleaned since the last sync
        this.heat(b, (T.boardNoise * cu * (1 + 0.1 * b.knows.size) * found * this.loadNoise * enc) / 24);
      }
    }

    /** The defenders look at every machine once a day. Its suspicion is the chance they notice
     *  something: each notice raises the investigation; a copy noticed twice within a few days is detected. */
    check(n) {
      if (n.infection === 'detected' || n.infection === 'isolated' || n.suspicion <= 0) return;
      const p = Math.min(1, n.suspicion / 100) * this.teamRate();
      if (this.rng() >= p) return;
      n.notices++;
      this.stats.notices = (this.stats.notices || 0) + 1;
      const d = this.def;
      if (!d.found) d.investigation += (n.value >= 3 ? 2 : 1) * T.noticeGain;
      const active = this.active(n);
      if (active && n.watchedUntil > this.tick) { this.detect(n); return; }
      if (active) n.watchedUntil = this.tick + T.watchDays * 24;
      this.event(active ? `The defenders noticed odd behaviour on ${n.id}. They are watching it.` : `The defenders noticed an attack attempt on ${n.id}.`, 'detect');
      this.card('notice', 'Noticed', 'Every day the defenders look at each machine. Its suspicion is the chance that they notice something. Each notice moves their investigation forward, and a machine noticed twice in a short time is detected. A quiet machine is never noticed.');
    }

    detect(n) {
      n.infection = 'detected';
      n.detectedAt = this.tick;
      this.stats.everDetected.add(n.id);
      this.event(`${n.id} detected (${n.t.name}).`, 'detect');
      this.card('detect', 'Detected', 'This copy was noticed twice in a short time. Every action makes noise, and well-monitored machines turn noise into notices faster. Detected machines give the security team a lead.');
      n.watchedUntil = -1;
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
        // no base rate: the meter only moves when the defenders notice something (check())
        const maxHeat = Math.max(0, ...this.activeNodes().map((n) => n.suspicion));
        if (this.stateIdx() < STATE_IDX.weirdBehavior && (d.investigation >= 25 || maxHeat > 50)) this.setState('weirdBehavior');
        if (this.stateIdx() < STATE_IDX.suspicionRaised && d.investigation >= 50) this.setState('suspicionRaised');
        if (d.investigation >= 100) this.setState('found');
      } else {
        if (this.ai && !d.firewall && this.tick >= d.firewallAt) {
          d.firewall = true;
          this.event('Countermeasure: strict firewall rules. Board traffic between segments is blocked.', 'defense');
          this.card('firewall', 'Strict firewall rules', 'Once they know the worm, the defenders block all traffic between network segments that is not strictly needed. Copies can only reach message boards in their own segment: less shared compute, and findings stop spreading. The worm can still break in elsewhere, it just cannot coordinate.');
          this.syncBoards();
        }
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
      if (this.def.firewall) out.push('Strict firewall rules');
      return out;
    }

    setState(s) {
      const d = this.def;
      if (STATE_IDX[s] <= this.stateIdx()) return;
      d.state = s;
      this.event(`Incident: ${WG.STATE_NAMES[s]}.`, 'state');
      if (s === 'weirdBehavior') this.card('weird', 'Weird behaviour', 'Users report slow machines and odd traffic. The security team starts to look closer. Their investigation only moves when they notice something, so a quiet worm stays hidden; but a quiet worm also earns nothing.');
      if (s === 'found') {
        d.found = true;
        d.foundTick = this.tick;
        d.firewallAt = this.tick + T.firewallDelayDays * 24;
        d.investigation = 100;
        for (const n of this.activeNodes()) if (n.variant) d.signatures.add(n.variant);
        for (const t of Object.values(this.timers)) if (t.stage === 0) { t.stage = 1; t.next = this.tick + T.stageDays[2] * 24; }
        this.event('The security team has found the worm. Containment begins.', 'state');
        this.card('found', 'Found!', 'The team knows the worm and the vulnerabilities it used. The Contained bar now fills; when it is full, the round ends. From now on they watch all network traffic: the activity part of suspicion no longer fades. Each vulnerability goes to its vendor: disclosure, CVE, patch.');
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
      n.infection = 'clean'; n.suspicion = 0; n.base = 0; n.activity = 0; n.variant = null; n.knows = null; n.board = false; n.autonomous = false; n.credentials = false; n.admin = false; n.watchedUntil = -1;
      n.timesCleaned++;
      for (const [vid, t] of Object.entries(this.timers)) if (t.stage >= 5) n.patched.add(vid);
      this.event(`${n.id} reimaged (clean).`, 'defense');
    }

    applyPatch(n, vid) {
      if (n.patched.has(vid)) return;
      n.patched.add(vid);
      if (this.mode === 'worm' && !this.malware.persistence && this.active(n) && n.infectedVia === vid) {
        n.infection = 'clean'; n.suspicion = 0; n.base = 0; n.activity = 0; n.variant = null; n.knows = null;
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
      for (const n of this.revealable(segs, withLinked)) this.ai.known.add(n.id);
    }
    /** machines recon would show: this segment and, with links, its neighbours */
    revealable(segs, withLinked) {
      const set = new Set(segs);
      if (withLinked) for (const a of segs) for (const l of this.links) { if (l.a === a) set.add(l.b); if (l.b === a) set.add(l.a); }
      return Object.values(this.nodes).filter((n) => n.segs.some((s) => set.has(s)));
    }
    isKnown(n) { return !this.ai || this.ai.known.has(n.id); }
    /** discover vulnerabilities: the holes of known machines in this and linked segments become visible */
    scan(segs) {
      for (const n of this.revealable(segs, true)) if (this.isKnown(n)) this.ai.scanned.add(n.id);
    }
    isScanned(n) { return !this.ai || this.ai.scanned.has(n.id); }

    /* ---------- prompts: act now, then recharge ----------
     * A copy that is not recharging waits for a prompt. The player picks any carried skill
     * (options()) and it takes effect at once. Then the copy recharges: it gathers the skill's cost
     * in compute (its own, or its board network's for the big ones) before the next prompt. */
    waiting() { return this.ai ? this.activeNodes().filter((n) => !n.cool) : []; }

    /** every carried skill this copy could run now, plus the ones it cannot (with the reason) */
    options(n) {
      const out = [];
      const has = (s) => this.skills.has(s);
      const add = (skill, extra = {}) => out.push(Object.assign({ skill, cls: WG.SKILLS[skill].cls, cost: WG.SKILLS[skill].cost, pooled: skill === 'recode' || skill === 'research' }, extra));
      const si = this.stateIdx();
      const known = Object.values(this.nodes).filter((t) => this.isKnown(t) && this.isScanned(t));
      const targets = (prompt) => {
        const best = {};
        for (const vid of n.knows) {
          if ((this.vulns[vid].vector === 'prompt') !== prompt) continue;
          for (const t of known) if (this.canExploit(n, t, vid) && (!best[t.id] || this.vulns[vid].rel > this.vulns[best[t.id]].rel)) best[t.id] = vid;
        }
        return Object.entries(best).sort((a, b) => this.nodes[b[0]].cu - this.nodes[a[0]].cu || a[0].localeCompare(b[0]));
      };
      if (has('exploit')) {
        const ts = targets(false);
        if (ts.length) for (const [id, vid] of ts) add('exploit', { target: id, vuln: vid });
        else add('exploit', { why: 'no discovered hole this copy can reach' });
      }
      if (has('prompt')) {
        const ts = targets(true);
        if (ts.length) for (const [id, vid] of ts) add('prompt', { target: id, vuln: vid });
        else add('prompt', { why: 'no discovered AI assistant reachable by mail' });
      }
      if (has('credentials')) add('credentials', n.role !== 'domainControl' ? { why: 'only on the directory server' } : n.credentials ? { why: 'already stolen' } : {});
      if (has('autonomous')) add('autonomous', n.autonomous ? { why: 'already spreading on its own' } : {});
      if (has('lieLow')) add('lieLow', n.activity < 5 ? { why: 'no traces to hide' } : {});
      if (has('admin')) add('admin', n.admin ? { why: 'already admin' } : {});
      if (has('fakeLogs')) add('fakeLogs', !n.admin ? { why: 'only on admin machines' } : (this.def.found ? this.def.contained < 1 : this.def.investigation < 1 && !(n.watchedUntil > this.tick)) ? { why: 'nothing to cover up' } : {});
      if (has('decoy')) add('decoy', si < STATE_IDX.suspicionRaised ? { why: 'only once the defenders are suspicious' } : {});
      if (has('ticketFlood')) add('ticketFlood', si < STATE_IDX.weirdBehavior ? { why: 'only once the defenders notice something' } : {});
      if (has('mailSpam')) add('mailSpam', n.role !== 'mailHub' ? { why: 'only on the mail server' } : this.def.spamUntil > this.tick ? { why: 'already running' } : {});
      if (has('fwHole')) add('fwHole', !this.def.firewall ? { why: 'only once the defenders tighten the firewall' } : this.hasHole(n) ? { why: 'this segment already has a hole' } : { seg: n.segs[0] });
      if (has('recode')) add('recode', !this.def.found ? { why: 'only once the defenders have found you' } : this.pooledBusy(n, 'recode') || {});
      if (has('recon')) add('recon', this.revealable(n.segs, true).every((t) => this.isKnown(t)) ? { why: 'nothing new to find from here' } : {});
      if (has('scan')) add('scan', this.revealable(n.segs, true).some((t) => t.infection === 'clean' && this.isKnown(t) && !this.isScanned(t)) ? {} : { why: 'nothing new to scan from here' });
      if (has('research')) { const sw = this.researchTarget(n); add('research', !sw ? { why: 'no unknown software in sight' } : this.pooledBusy(n, 'research') || { software: sw }); }
      if (has('board')) add('board', n.board ? { why: 'already a message board' } : {});
      return out;
    }

    /** re-code and research: a worm-wide pause after each, on top of the copy's own recharge */
    pooledBusy(n, skill) {
      const last = skill === 'recode' ? this.ai.lastRecode : this.ai.lastResearch;
      const wait = (skill === 'recode' ? T.recodeCooldownDays : T.researchCooldownDays) - (this.day - last);
      return wait > 0 ? { why: `ready again in ${Math.ceil(wait)} day${Math.ceil(wait) === 1 ? '' : 's'}` } : null;
    }

    /** compute per day this copy recharges with after the skill */
    rechargeRate(n, o) { return o.pooled ? this.poolCU(n) : this.usedCU(n); }

    /** run a skill now; returns its outcome ('infected', 'failed', 'gone' for spreading, else 'done'), or null if refused */
    assign(id, o) {
      const n = this.nodes[id];
      if (!n || !this.active(n) || n.cool || o.why) return null;
      this.stats.decisions++;
      const outcome = this.execute(n, o) || 'done';
      if (this.active(n) && o.cost > 0) n.cool = Object.assign({}, o, { done: 0 });
      return outcome;
    }

    work() {
      for (const n of this.activeNodes()) {
        const c = n.cool;
        if (!c) continue;
        c.done += this.rechargeRate(n, c) / 24;
        if (c.done >= c.cost) n.cool = null; // recharged: ready for the next prompt
      }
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
        if (!this.isScanned(t) || t.infection !== 'clean') continue;
        for (const s of t.stack) if (!covered.has(s)) seen[s] = (seen[s] || 0) + t.cu + 1;
      }
      const best = Object.entries(seen).sort((a, b) => b[1] - a[1])[0];
      return best ? best[0] : null;
    }

    describe(o) {
      const v = o.vuln && this.vulns[o.vuln];
      switch (o.skill) {
        case 'exploit': return { title: `Exploit ${o.target}`, sub: `with ${v.name} · ${this.nodes[o.target].t.name}` };
        case 'prompt': return { title: `Trick ${o.target}`, sub: `AI assistant · ${v.name}` };
        case 'recon': return { title: 'Discover hosts', sub: 'reveal nearby segments' };
        case 'scan': return { title: 'Discover vulnerabilities', sub: 'holes on known machines nearby' };
        case 'lieLow': return { title: 'Lie low', sub: 'wipe traces: −30 activity here' };
        case 'board': return { title: 'Promote to message board', sub: 'share findings, more compute' };
        case 'autonomous': return { title: 'Spread on its own', sub: 'like a classic worm' };
        case 'admin': return { title: 'Become admin', sub: 'half the suspicion from computing' };
        case 'fakeLogs': return { title: 'Fake logs', sub: this.def.found ? `containment −${T.fakeLogsDrop / 2} %` : `detection −${T.fakeLogsDrop} %` };
        case 'decoy': return { title: 'Decoy', sub: 'tie up an analyst, sacrifice this node' };
        case 'ticketFlood': return { title: 'Ticket flood', sub: 'defenders −5 %' };
        case 'mailSpam': return { title: 'Mail to spam', sub: 'alerts in spam for 5 days' };
        case 'fwHole': return { title: 'Exploit firewall', sub: `${o.seg ? this.segs[o.seg].name : 'this segment'} reaches boards elsewhere for ${T.fwHoleDays} days` };
        case 'credentials': return { title: 'Steal passwords', sub: 'log in to other machines' };
        case 'recode': return { title: 'Mutate', sub: `new variant · containment −${T.recodeDrop} %` };
        case 'research': return { title: 'Research vulnerability', sub: `in ${WG.SOFTWARE[o.software].name}` };
      }
      return { title: o.skill, sub: '' };
    }

    /** a chosen skill takes effect */
    execute(n, o) {
      if (!this.active(n)) return null;
      const k = this.noiseMul();
      switch (o.skill) {
        case 'exploit': case 'prompt': {
          const t = this.nodes[o.target];
          if (t.infection !== 'clean' || !this.canExploit(n, t, o.vuln)) { this.event(`${n.id}: ${t.id} is no longer a target.`, 'ai'); return 'gone'; }
          if (this.attempt(n, t, o.vuln, 0.2)) return 'infected';
          this.event(`${n.id} failed to infect ${t.id}.`, 'ai');
          return 'failed';
        }
        case 'recon':
          this.reveal(n.segs, true); this.heat(n, 3 * k);
          this.event(`${n.id} looked around.`, 'ai');
          break;
        case 'scan':
          this.scan(n.segs); this.heat(n, 5 * k);
          this.event(`${n.id} scanned for holes.`, 'ai');
          break;
        case 'admin': n.admin = true; this.heat(n, 8 * k); this.event(`${n.id}: the worm is admin here now.`, 'ai'); break;
        case 'fakeLogs':
          if (!n.admin) break;
          if (this.def.found) this.def.contained -= T.fakeLogsDrop / 2; else this.def.investigation -= T.fakeLogsDrop;
          n.watchedUntil = -1; this.heat(n, 4 * k); // the defenders lose this lead
          this.event(`${n.id} faked its logs.`, 'ai');
          break;
        case 'lieLow': n.activity = Math.max(0, n.activity - 30); n.suspicion = Math.min(100, n.base + n.activity); this.event(`${n.id} hid its traces.`, 'ai'); break;
        case 'board':
          if (n.board) break;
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
        case 'fwHole': {
          if (!this.def.firewall) break;
          for (const sg of n.segs) this.ai.holes[sg] = this.tick + T.fwHoleDays * 24;
          this.heat(n, 15 * k);
          this.event(`${n.id} found a gap in the firewall: ${n.segs.map((x) => this.segs[x].name).join(', ')} can reach boards elsewhere for ${T.fwHoleDays} days.`, 'ai');
          this.card('fwHole', 'Firewalls are software too', 'Firewalls and routers run software with bugs and misconfigurations. A gap in the rules gives the worm its communication back, until the admins notice.');
          this.syncBoards();
          break;
        }
        case 'recode': if (this.def.found) { this.recode(n); this.ai.lastRecode = this.day; } break;
        case 'research': { const sw = this.researchTarget(n) || o.software; if (sw) { this.research(n, sw); this.ai.lastResearch = this.day; } break; }
      }
    }

    recode(n) {
      const comp = this.ai.boardComp[n.id];
      const members = this.activeNodes().filter((m) => m === n || (comp !== undefined && this.ai.boardComp[m.id] === comp));
      const variant = 'v' + (++this.variantSeq);
      for (const m of members) m.variant = variant;
      this.stats.variants++;
      const share = members.length / Math.max(1, this.activeNodes().length);
      this.def.contained -= T.recodeDrop * share;
      this.event(`Mutation: ${members.length} cop${members.length === 1 ? 'y' : 'ies'} now run variant ${variant}. Contained −${Math.round(T.recodeDrop * share)} %.`, 'ai');
      this.card('recode', 'Polymorphic code', 'A rewritten worm no longer matches the signatures. It buys time, but it does not undo patches, and copies the mutation cannot reach stay exposed.');
    }

    research(n, software) {
      const id = 'r-' + (++this.stats.researched);
      const name = WG.RESEARCH_NAMES[(this.stats.researched - 1) % WG.RESEARCH_NAMES.length];
      const kind = WG.SOFTWARE[software].kind;
      this.vulns[id] = { name, software, vector: kind === 'ai' ? 'prompt' : 'remote', rel: 0.65, noise: 3, origin: 'zeroDay' };
      n.knows.add(id);
      if (this.def.found) this.def.contained -= T.newCveDrop;
      this.event(`${n.id} found a new zero-day: ${name} in ${WG.SOFTWARE[software].name}. Only this copy knows it.${this.def.found ? ' Contained −' + T.newCveDrop + ' %.' : ''}`, 'ai');
      this.card('research', 'A new zero-day', 'AI can help find vulnerabilities. A new one opens new paths, but only the copy that found it knows it, until a message board spreads the word.');
    }

    /** a hole in the firewall lets this copy's segment talk across segments again */
    hasHole(n) { return n.segs.some((s) => (this.ai.holes[s] || -1) > this.tick); }
    /** board traffic: any reachable pair, but only inside a segment once the firewall is strict */
    canTalk(a, b) {
      if (!(this.reachAny(a, b) || this.reachAny(b, a))) return false;
      if (!this.def.firewall) return true;
      return a.segs.some((s) => b.segs.includes(s)) || this.hasHole(a) || this.hasHole(b);
    }
    blocked(a, b) { return this.def.firewall && (this.reachAny(a, b) || this.reachAny(b, a)) && !this.canTalk(a, b); }

    syncBoards() {
      const ai = this.ai;
      ai.boardComp = {}; ai.compSize = {}; ai.boardOf = {}; ai.cutFrom = {}; ai.boardLinks = [];
      const boards = this.activeNodes().filter((n) => n.board);
      if (!boards.length) return;
      const parent = boards.map((_, i) => i);
      const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
      for (let i = 0; i < boards.length; i++) for (let j = i + 1; j < boards.length; j++) {
        if (this.canTalk(boards[i], boards[j])) {
          if (find(i) !== find(j)) ai.boardLinks.push({ a: boards[i].id, b: boards[j].id });
          parent[find(i)] = find(j);
        } else if (this.blocked(boards[i], boards[j])) ai.boardLinks.push({ a: boards[i].id, b: boards[j].id, blocked: true });
      }
      const members = {};
      for (const n of this.activeNodes()) {
        const bi = boards.findIndex((b) => b === n || this.canTalk(n, b));
        if (bi < 0) {
          const cut = boards.find((b) => this.blocked(n, b));
          if (cut) ai.cutFrom[n.id] = cut.id;
          continue;
        }
        const c = find(bi);
        ai.boardComp[n.id] = c;
        ai.boardOf[n.id] = boards[bi].id;
        (members[c] = members[c] || []).push(n);
      }
      for (const [c, ms] of Object.entries(members)) {
        ai.compSize[c] = ms.length;
        const all = new Set();
        for (const m of ms) for (const v of m.knows) all.add(v);
        for (const m of ms) {
          const before = m.knows.size;
          for (const v of all) m.knows.add(v);
          if (m.knows.size > before && this.tick > 0) this.event(`${m.id} learned new exploits from a message board.`, 'ai');
        }
      }
    }

    /** board traffic for the map: copy ↔ its board, board ↔ board; cu sets how busy a line is */
    commLinks() {
      if (!this.ai) return [];
      const ai = this.ai, out = [];
      const netCU = {};
      for (const n of this.activeNodes()) if (ai.boardOf[n.id]) netCU[ai.boardOf[n.id]] = (netCU[ai.boardOf[n.id]] || 0) + this.usedCU(n);
      for (const n of this.activeNodes()) {
        const b = ai.boardOf[n.id];
        if (b && b !== n.id) out.push({ a: n.id, b, cu: this.usedCU(n) });
        else if (ai.cutFrom[n.id]) out.push({ a: n.id, b: ai.cutFrom[n.id], cu: this.usedCU(n), blocked: true });
      }
      for (const l of ai.boardLinks) out.push({ a: l.a, b: l.b, cu: ((netCU[l.a] || 0) + (netCU[l.b] || 0)) / 2, blocked: !!l.blocked, board: true });
      return out;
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
