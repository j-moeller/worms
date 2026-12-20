/* Simulation engine (DESIGN.md §7, §8). No DOM access: runs in the browser and in Node. */
(function (root) {
  const WG = root.WG;
  const T = WG.TUN;
  const STAGE = Object.fromEntries(WG.STAGES.map((s, i) => [s, i])); // alert stages (§7.15.1)
  const mon = (n) => T.monFactor[Math.max(0, Math.min(3, n.mon))];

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
      this.T = Object.assign({}, WG.TUN, level.tuning || {}); // a level can override any tunable (§11)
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
      this.stats = { peakInfected: 0, everInfected: new Set(), everOffline: new Set(), decisions: 0, strands: 1, researched: 0 };
      this.strandSeq = 1; // strand names: Alpha, Beta, …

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
      if (this.mode === 'aiWorm') for (const id of this.skills) if (WG.SKILLS[id] && WG.SKILLS[id].vuln) this.malware.exploits.add(WG.SKILLS[id].vuln);
      this.applyLoad();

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
          home: d.seg || null, // its own segment (none for routers between segments)
          infection: 'clean', heat: 0, inspect: 0, patched: new Set(), online: true, timesCleaned: 0,
          strand: null, knows: null, setting: 'medium', board: false, link: null, autonomous: false, credentials: false, admin: false,
          parent: null, infectedVia: null, acc: 0, patchAt: {}, lowUntil: -1, // lying low until this tick (§7.9.6)
          watchedUntil: -1, // its segment is watched after a machine there was taken offline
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
      // defenders (§7.15): a hidden alert value that only rises, its stage, and one analysis per strand
      this.def = {
        alert: 0, stage: 0, analyses: {}, reversed: new Set(), foundSegs: new Set(), shut: new Set(),
        slowUntil: -1, spamUntil: -1, mailOfflineUntil: -1, passwordReset: false, firewallAt: -1, firewall: false,
        found: false, // stage Malicious reached: the CVE tracks run
      };
      this.timers = {}; // per vulnerability: CVE track
      this.used = new Set();

      // AI-worm state
      // copies form clusters (§7.9.6): each cluster either waits for a prompt (cool null) or recharges after one skill
      this.ai = this.mode === 'aiWorm' ? { known: new Set(), scanned: new Set(), boardComp: {}, compSize: {}, boardOf: {}, cutFrom: {}, boardLinks: [], holes: {}, lastResearch: -99,
        clusters: {}, clusterOf: {}, clusterSeq: 0, attacked: false } : null;

      // patient zero
      const pz = this.nodes[level.entry[0]];
      this.infect(pz, null, level.zeroDay, true);
      if (this.ai) { this.reveal(pz.segs, false); this.ai.scanned.add(pz.id); this.regroup(); }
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
    stageIdx() { return this.def.stage; }
    stageName() { return WG.STAGE_NAMES[this.def.stage]; }
    strandName(i) { const L = WG.STRAND_NAMES; return L[i % L.length] + (i >= L.length ? ' ' + (Math.floor(i / L.length) + 1) : ''); }
    active(n) { return n.infection === 'infected' && n.online; }
    activeNodes() { return Object.values(this.nodes).filter((n) => this.active(n)); }
    applyLoad() {
      this.loadNoise = 1; this.loadRel = 1;
      if (this.mode !== 'aiWorm') return;
      const extra = this.skills.size - this.T.loadBase;
      this.loadNoise = Math.max(0.6, 1 + this.T.loadNoisePer * extra);
      this.loadRel = Math.min(1.15, Math.max(0.4, 1 - this.T.loadRelPer * extra));
    }
    /** Mutate adds a skill: one the worm does not have yet, whose parent in the tree it has */
    canLearn(id) {
      const x = WG.SKILLS[id], p = WG.SKILL_PARENT[id];
      return !!x && !this.skills.has(id) && (!p || this.skills.has(p));
    }
    learnable() { return Object.keys(WG.SKILLS).filter((id) => this.canLearn(id)); }
    /** Mutate's cost: its base, per copy in the cluster, and a share of the skill's price */
    mutateCost(copies, id) {
      return Math.round(WG.SKILLS.mutate.cost + this.T.mutatePerCopy * copies + this.T.mutatePrice * ((WG.SKILLS[id] && WG.SKILLS[id].price) || 0));
    }
    /** the whole worm gains a skill: a kit's hole goes to every copy, and the load grows */
    learn(id) {
      if (!this.canLearn(id)) return;
      this.skills.add(id);
      const v = WG.SKILLS[id].vuln;
      if (v) {
        this.malware.exploits.add(v);
        for (const n of Object.values(this.nodes)) if (this.active(n) && n.knows) n.knows.add(v);
      }
      this.applyLoad();
    }
    usedCU(n) {
      if (!this.active(n)) return 0;
      if (this.mode !== 'aiWorm') return n.cu;
      return this.lyingLow(n) ? 0 : n.cu * this.T.settingShare[n.setting];
    }
    /** Lie low: this machine stops computing (and acting) for a few days (§7.9.6) */
    lyingLow(n) { return n.lowUntil > this.tick; }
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
    /* ---------- heat (§8.4) ---------- */
    /** how closely the defenders look at this machine: its monitoring, the alert stage, a watched segment */
    watch(n) { return mon(n) * this.T.stageMul[this.def.stage] * (n.watchedUntil > this.tick ? this.T.watchMul : 1); }
    watched(n) { return n.watchedUntil > this.tick && mon(n) > 0; }
    /** network heat on a copy: every action it takes on the network */
    heat(n, amount) {
      if (!n || amount <= 0 || !this.active(n)) return;
      this.addHeat(n, amount * this.watch(n));
    }
    addHeat(n, a) {
      if (a <= 0) return;
      n.heat = Math.min(100, n.heat + a);
      if (this.def.spamUntil <= this.tick) this.raiseAlert(a * this.T.alertPerHeat); // alerts in spam: nobody reads them
    }
    /** heat per day from computing: intensity of the setting, machine size, watch */
    computeHeat(n) {
      if (!this.active(n)) return 0;
      return this.T.heatBase * Math.sqrt(n.cu) * this.T.intensity[n.setting] * this.watch(n) * this.noiseMul() * (n.admin ? this.T.adminBase : 1);
    }

    infect(T2, parent, via, silent) {
      T2.infection = 'infected';
      T2.infectedVia = via;
      T2.parent = parent ? parent.id : null;
      T2.heat = 0;
      T2.strand = parent ? parent.strand : this.strandName(0);
      T2.knows = parent && parent.knows ? new Set(parent.knows) : new Set(this.malware.exploits);
      T2.setting = this.mode === 'worm' ? 'high' : parent && parent.setting ? parent.setting : 'medium'; // a classic worm always runs flat out
      T2.board = false; T2.link = null; T2.autonomous = false; T2.credentials = false; T2.admin = false; T2.lowUntil = -1;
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

    attempt(S, T2, vid, bonus = 0, sure = false) {
      const v = this.vulns[vid];
      const noise = v.noise * (1 + 0.5 * (this.malware.aggression || 0)) * this.noiseMul() * this.T.noiseScale;
      if (!this.canExploit(S, T2, vid)) { this.heat(S, noise * 0.2); return false; } // blind scanning: a little heat on the source
      const l = this.viaLink(S, T2);
      this.heat(S, noise * 0.4 * (l && l.monitored ? 1.5 : 1)); // crossing a monitored link is louder
      const roll = this.rng();
      if (sure || roll < Math.min(0.98, (v.rel + bonus) * this.loadRel)) { this.infect(T2, S, vid); this.heat(T2, noise * this.T.spawnHeat); return true; }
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
        const bonus = this.ai ? Math.min(this.T.boardBonusMax, this.T.boardBonusPer * ((this.ai.compSize[this.ai.boardComp[n.id]] || 1) - 1)) : 0;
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
        const perTick = ((this.malware.aggression + 1) * this.T.wormAttemptsPerDay * (1 - 0.15 * this.malware.stealth)) / 24;
        for (const n of act) this.autoSpread(n, perTick, n.knows);
      } else {
        for (const n of act) if (n.autonomous) this.autoSpread(n, (2 * this.T.wormAttemptsPerDay) / 24, n.knows);
        this.work();
      }
      if (newDay) {
        this.daily();
        this.history.push({ day: this.tick / 24, infected: this.activeNodes().length, earned: this.compute.earned, stage: this.def.stage });
      }

      // heat: computing heats a machine, lying low cools it; a full bar takes it offline (§8.4)
      const slow = this.def.slowUntil > this.tick ? 0.5 : 1;
      for (const n of Object.values(this.nodes)) {
        if (this.active(n)) {
          if (this.lyingLow(n)) n.heat = Math.max(0, n.heat - this.T.cool / 24);
          else this.addHeat(n, this.computeHeat(n) / 24);
          if (n.heat >= 100) this.takeOffline(n);
        } else if (n.infection === 'isolated') { // inspection: back after a few days, reimaged
          n.inspect += slow / (this.T.inspectDays[this.def.stage] * 24);
          if (n.inspect >= 1) this.inspected(n);
        }
        // patch rollout
        for (const [vid, at] of Object.entries(n.patchAt)) {
          if (at <= this.tick) { delete n.patchAt[vid]; this.applyPatch(n, vid); }
        }
      }

      this.defenders();
      this.cves();
      if (this.ai) this.regroup(); // clusters follow every change: new copies, machines offline, boards lying low, firewall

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
    }

    /* ---------- defenders (§7.15) ---------- */
    /** Board traffic makes heat, more the more compute it carries: copies send their share to the
     *  board, boards carry their whole network's traffic (more so the more they hold). */
    trafficNoise() {
      const ai = this.ai, enc = this.skills.has('encrypt') ? this.T.encryptNoise : 1;
      for (const n of this.activeNodes()) {
        const b = ai.boardOf[n.id];
        if (b && b !== n.id) this.heat(n, (this.T.commNoise * this.usedCU(n) * this.loadNoise * enc) / 24);
      }
      // a cluster's board traffic is one load, shared equally by all its boards (§7.9.6)
      const found = this.def.stage >= STAGE.malicious ? 2 : 1;
      for (const c of this.clusterList()) {
        const boards = c.boards.map((id) => this.nodes[id]).filter((b) => this.active(b) && !this.lyingLow(b)); // cleaned since the last regroup
        if (!boards.length) continue;
        const cu = this.clusterNodes(c).reduce((s, m) => s + this.usedCU(m), 0);
        const items = Math.max(...boards.map((b) => b.knows.size));
        const load = this.T.boardNoise * cu * (1 + 0.1 * items) * found * this.loadNoise * enc;
        for (const b of boards) this.heat(b, load / boards.length / 24);
      }
    }

    /** raise the hidden alert value (never down); at least to stage `min` */
    raiseAlert(x, min = 0) {
      const d = this.def;
      d.alert = Math.min(100, Math.max(d.alert + x, this.T.alertAt[min]));
      while (d.stage < WG.STAGES.length - 1 && d.alert >= this.T.alertAt[d.stage + 1]) this.setStage(d.stage + 1);
    }

    /** a full heat bar: the machine is shut down and taken away for inspection; the copy is lost */
    takeOffline(n) {
      const strand = n.strand;
      this.stats.everOffline.add(n.id);
      this.drop(n);
      n.infection = 'isolated'; n.inspect = 0;
      for (const m of Object.values(this.nodes)) if (m !== n && n.home && m.home === n.home) m.watchedUntil = this.tick + this.T.watchDays * 24;
      this.event(`${n.id} drew too much suspicion: the defenders took it offline to inspect it.`, 'detect');
      this.card('detect', 'Taken offline', 'This machine drew too much suspicion: the defenders shut it down to inspect it, and the copy on it is lost. Its segment is watched for a few days. Only lying low lowers suspicion.');
      if (strand && !this.def.analyses[strand] && !this.def.reversed.has(strand)) {
        this.def.analyses[strand] = { phase: 'inspect', p: 0, seg: n.home };
        this.event(`The defenders started to analyse strand ${strand}.`, 'state');
        this.card('found', 'Strand analysis', `The team analyses the worm it found on this machine. When the countdown top right runs out, every copy of strand ${strand} is deleted. Mutate the cluster before that.`);
      }
      this.raiseAlert(this.T.alertOffline);
    }

    /** inspection done: the machine comes back reimaged, patched against its way in */
    inspected(n) {
      n.infection = 'clean'; n.inspect = 0; n.heat = 0; n.timesCleaned++;
      for (const [vid, t] of Object.entries(this.timers)) if (t.stage >= 5) n.patched.add(vid);
      if (n.infectedVia && this.vulns[n.infectedVia]) n.patched.add(n.infectedVia);
      if (n.online) this.event(`${n.id} is back online, reimaged.`, 'defense');
    }

    defenders() {
      const d = this.def;
      if (this.ai && d.found && !d.firewall && this.tick >= d.firewallAt) {
        d.firewall = true;
        this.event('Countermeasure: strict firewall rules. Board traffic between segments is blocked.', 'defense');
        this.card('firewall', 'Strict firewall rules', 'Once they know the worm is there, the defenders block all traffic between network segments that is not strictly needed. Copies can only reach message boards in their own segment: clusters split, less shared compute, and findings stop spreading. The worm can still break in elsewhere, it just cannot coordinate.');
        this.regroup();
      }
      // strand analyses: find the worm on the machine, then reverse its signature
      const slow = d.slowUntil > this.tick ? 0.5 : 1;
      for (const [strand, a] of Object.entries(d.analyses)) {
        const days = a.phase === 'inspect' ? this.T.inspectDays[d.stage] : this.T.reverseDays[d.stage];
        a.p += slow / (days * 24);
        if (a.p < 1) continue;
        if (a.phase === 'inspect') { a.phase = 'reverse'; a.p = 0; this.wormFound(strand, a); } else { delete d.analyses[strand]; this.reverse(strand); }
      }
    }

    /** share of a strand's analysis still to go (1 → 0), for the countdown */
    remaining(a) { return 1 - (a.phase === 'inspect' ? a.p / 2 : 0.5 + a.p / 2); }

    wormFound(strand, a) {
      const d = this.def;
      if (d.foundTick === undefined) d.foundTick = this.tick;
      if (a.seg) d.foundSegs.add(a.seg);
      this.event(`The defenders found strand ${strand} on an inspected machine.`, 'state');
      this.raiseAlert(this.T.alertFound, STAGE.malicious);
      if (d.stage >= STAGE.ultima) this.shutSegments();
    }

    /** the strand's signature is known: every copy of it is deleted */
    reverse(strand) {
      const d = this.def;
      d.reversed.add(strand);
      const hit = this.activeNodes().filter((n) => n.strand === strand);
      for (const n of hit) this.reimage(n);
      this.event(`Strand ${strand} analysed: ${hit.length} cop${hit.length === 1 ? 'y' : 'ies'} deleted.`, 'defense');
      this.card('reversed', 'Signature', 'The defenders now recognise this strand everywhere, and every copy of it is deleted at once. Copies that mutated in time are not affected.');
      this.raiseAlert(this.T.alertReversed, STAGE.alert);
    }

    /** Ultima ratio: every segment where the worm was found goes offline for good */
    shutSegments() {
      const d = this.def;
      for (const seg of d.foundSegs) {
        if (d.shut.has(seg)) continue;
        d.shut.add(seg);
        for (const n of Object.values(this.nodes)) {
          if (n.home !== seg) continue;
          if (this.active(n)) { this.stats.everOffline.add(n.id); this.drop(n); n.infection = 'isolated'; n.inspect = 0; }
          n.online = false;
        }
        this.event(`Countermeasure: ${this.segs[seg].name} shut down.`, 'defense');
      }
    }

    activeCMs() {
      const out = [];
      if (this.links.some((l) => this.linkClosed(l))) out.push('Non-essential hops shut down');
      if (this.def.mailOfflineUntil > this.tick) out.push('Mail server offline');
      if (this.def.firewall) out.push('Strict firewall rules');
      for (const seg of this.def.shut) out.push(`${this.segs[seg].name} shut down`);
      return out;
    }

    setStage(i) {
      const d = this.def;
      if (i <= d.stage) return;
      d.stage = i;
      this.event(`Alert: ${WG.STAGE_NAMES[i]}.`, 'state');
      if (i === STAGE.suspicious) this.card('weird', 'Suspicion raised', 'Users reported slow machines and odd traffic, and IT is looking into it. Machines draw suspicion faster from now on. The alert never goes back down.');
      if (i === STAGE.malicious) {
        d.found = true;
        d.firewallAt = this.tick + this.T.firewallDelayDays * 24;
        for (const t of Object.values(this.timers)) if (t.stage === 0) { t.stage = 1; t.next = this.tick + this.T.stageDays[2] * 24; }
        this.card('malicious', 'Malicious behaviour detected', 'The security team knows a worm is there, but not where it came from. Each vulnerability it used goes to its vendor: disclosure, CVE, patch.');
      }
      if (i === STAGE.alert) {
        for (const l of this.links) if (l.essential === false) l.closedUntil = this.tick + 5 * 24;
        if (this.links.some((l) => l.essential === false)) this.event('Countermeasure: non-essential hops shut down for 5 days.', 'defense');
        if (this.mailHub) { d.mailOfflineUntil = this.tick + 3 * 24; this.event('Countermeasure: mail server taken offline for 3 days.', 'defense'); }
        d.passwordReset = true;
        this.event('Countermeasure: domain-wide password reset.', 'defense');
        this.card('hp', 'Alert', 'The whole security team is on it. Countermeasures hurt the company too, so most are temporary: you can try to wait them out.');
      }
      if (i === STAGE.ultima) {
        this.card('ultima', 'Ultima ratio', 'The company splits its own network: every segment where the worm was found is shut down. External researchers help to patch faster. The company\'s survival is at stake.');
        this.shutSegments();
      }
    }

    /** the copy on this machine is gone (machine taken offline or reimaged) */
    drop(n) { n.heat = 0; n.strand = null; n.knows = null; n.board = false; n.link = null; n.autonomous = false; n.credentials = false; n.admin = false; n.lowUntil = -1; }

    reimage(n) {
      n.infection = 'clean'; this.drop(n);
      n.timesCleaned++;
      for (const [vid, t] of Object.entries(this.timers)) if (t.stage >= 5) n.patched.add(vid);
      this.event(`${n.id} reimaged (clean).`, 'defense');
    }

    applyPatch(n, vid) {
      if (n.patched.has(vid)) return;
      n.patched.add(vid);
      if (this.mode === 'worm' && !this.malware.persistence && this.active(n) && n.infectedVia === vid) {
        n.infection = 'clean'; this.drop(n);
        this.event(`${n.id} patched and rebooted: the worm did not survive (no persistence).`, 'defense');
      }
    }

    cves() {
      for (const t of Object.values(this.timers)) {
        if (t.stage >= 6) continue;
        if (t.stage === 0) {
          if (t.next <= this.tick) { t.stage = 1; t.next = this.tick + this.T.stageDays[2] * 24 * this.cveSpeed(); this.cveEvent(t); }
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
          const half = this.def.stage >= STAGE.ultima ? 0.25 : this.def.stage >= STAGE.alert ? 0.5 : 1;
          for (const n of Object.values(this.nodes)) {
            if (!n.stack.includes(v.software) || n.patched.has(t.vuln)) continue;
            const base = this.T.patchDelay[n.cadence];
            if (!isFinite(base)) continue;
            n.patchAt[t.vuln] = this.tick + Math.round(base * half * 24 * (0.5 + this.rng()));
          }
          this.card('patch', 'Patch released', 'Patched machines can no longer be infected through this vulnerability. Infected machines stay infected. Devices that never patch stay open forever.');
        }
        const next = { 2: this.T.stageDays[3], 3: this.T.stageDays[4], 4: this.T.stageDays[5] }[t.stage];
        let delay = (next || 0) * 24 * this.cveSpeed();
        if (t.stage === 4 && this.def.spamUntil > this.tick) delay += 72;
        t.next = this.tick + delay;
        this.cveEvent(t);
      }
    }
    /** Ultima ratio: external researchers halve the time-based CVE stages */
    cveSpeed() { return this.def.stage >= STAGE.ultima ? 0.5 : 1; }
    cveEvent(t) {
      const v = this.vulns[t.vuln];
      const label = t.stage === 4 ? `CVE-GAME-${String(100 + Object.keys(this.vulns).indexOf(t.vuln)).padStart(4, '0')} assigned` : WG.CVE_STAGES[t.stage];
      this.event(`${v.name}: ${label}.`, 'cve');
    }

    end(outcome) {
      if (this.outcome) return;
      this.outcome = outcome;
      this.event(outcome === 'eradicated' ? 'No active copies left. Round over.' : 'You left the level.', 'end');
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

    /* ---------- clusters (§7.9.6) ----------
     * Copies the player links to a message board form a cluster with it; a board linked to another board
     * joins its network (syncBoards). A copy without a live link is a cluster of one. The cluster thinks and pays: one prompt, one
     * compute setting, one pool of compute. A single machine can only lie low. */
    clusterFor(n) { return (this.ai && this.ai.clusters[this.ai.clusterOf[n.id]]) || null; }
    clusterNodes(c) { return c.members.map((id) => this.nodes[id]).filter((m) => this.active(m)); }
    /** members that can act: active and not lying low */
    awake(c) { return this.clusterNodes(c).filter((m) => !this.lyingLow(m)); }
    /** what a cluster can do: the compute (CU) of its members that do not lie low, whatever the setting */
    capacity(c) { return this.awake(c).reduce((s, m) => s + m.cu, 0); }
    /** what it recharges with per day: its members' used compute plus the board bonus */
    pool(c) {
      const ms = this.clusterNodes(c);
      const bonus = Math.min(this.T.boardBonusMax, this.T.boardBonusPer * (ms.length - 1));
      return ms.reduce((s, m) => s + this.usedCU(m), 0) * (1 + bonus);
    }
    clusterList() { return this.ai ? Object.values(this.ai.clusters) : []; }

    /** board networks, then clusters; called every tick and after every player action */
    regroup() { this.syncBoards(); this.formClusters(); }

    /** Every copy belongs to one cluster. A cluster keeps its identity (setting, prompt or recharge) through
     *  changes: when clusters merge, the larger one's state stays; when one splits, every part keeps it. */
    formClusters() {
      const ai = this.ai, old = ai.clusters, oldOf = ai.clusterOf;
      const groups = {};
      for (const n of this.activeNodes()) {
        const c = ai.boardComp[n.id];
        const key = c !== undefined ? 'b' + c : 'n' + n.id;
        (groups[key] = groups[key] || []).push(n);
      }
      const clusters = {}, clusterOf = {}, taken = new Set();
      for (const ms of Object.values(groups).sort((x, y) => y.length - x.length)) {
        const count = {};
        for (const m of ms) { const o = oldOf[m.id]; if (o && old[o]) count[o] = (count[o] || 0) + 1; }
        const prev = Object.keys(count).sort((x, y) => count[y] - count[x] || old[y].members.length - old[x].members.length)[0];
        const p = prev ? old[prev] : null;
        const id = prev && !taken.has(prev) ? prev : 'c' + ++ai.clusterSeq;
        if (prev) taken.add(prev);
        const boards = ms.filter((m) => m.board && !this.lyingLow(m)).map((m) => m.id);
        const head = p && boards.includes(p.head) ? p.head : boards[0] || ms[0].id; // where its bubble sits
        const setting = p ? p.setting : ms[0].setting;
        const cool = p && p.cool ? (id === prev ? p.cool : Object.assign({}, p.cool)) : null;
        clusters[id] = { id, members: ms.map((m) => m.id), boards, head, setting, cool };
        for (const m of ms) { clusterOf[m.id] = id; m.setting = setting; }
      }
      ai.clusters = clusters; ai.clusterOf = clusterOf;
    }

    /** one compute setting per cluster */
    setSetting(cid, setting) {
      const c = this.ai && this.ai.clusters[cid];
      if (!c || !this.T.settingShare[setting]) return;
      c.setting = setting;
      for (const m of this.clusterNodes(c)) m.setting = setting;
    }

    /** Lie low: only this machine, at any time; no compute and no skills here for a few days */
    canLieLow(n) {
      if (!this.ai || !this.skills.has('lieLow') || !this.active(n)) return 'not here';
      if (this.lyingLow(n)) return 'lying low';
      if (n.heat < 5) return 'no traces to hide';
      return null;
    }
    lieLow(n) {
      if (this.canLieLow(n)) return false;
      n.lowUntil = this.tick + this.T.lieLowDays * 24;
      this.stats.decisions++;
      this.event(`${n.id} lies low for ${this.T.lieLowDays} days.`, 'ai');
      this.regroup();
      return true;
    }

    /* ---------- prompts: act now, then recharge ----------
     * A cluster that is not recharging waits for a prompt. The player picks any carried skill (options())
     * and it takes effect at once, at a place: a target, a member, or the whole cluster. Then the cluster
     * recharges: it gathers the skill's cost from its pool before the next prompt. */
    /** the machines where a waiting cluster shows its bubble */
    waiting() {
      return this.clusterList().filter((c) => !c.cool && this.awake(c).length).map((c) => this.nodes[c.head]).filter((n) => this.active(n));
    }

    /** every carried skill this cluster could run now, one entry per place, plus the ones it cannot (with the reason) */
    /** the cluster's skills. With here (the machine whose menu is open), skills that act at one machine act
     *  there, or say why they cannot; attacks list every target (the player picks one on the map) */
    options(c, here) {
      const out = [];
      const has = (s) => this.skills.has(s);
      const cap = this.capacity(c), ms = this.awake(c), head = this.nodes[c.head];
      const add = (skill, extra = {}) => out.push(Object.assign({ skill, cls: WG.SKILLS[skill].cls, cost: WG.SKILLS[skill].cost, min: WG.SKILLS[skill].min || 0 }, extra));
      // a skill with its places: none → why; too little compute in the cluster → why; else one entry per place
      const offer = (skill, places, whyNone, mk = (m) => ({ at: m.id })) => {
        if (!has(skill)) return;
        if (!places.length) return add(skill, { why: whyNone });
        const min = WG.SKILLS[skill].min || 0;
        if (cap < min) return add(skill, { why: `needs ${min} CU in the cluster` });
        for (const p of places) add(skill, mk(p));
      };
      const whole = (ok) => (ok && head && ms.length ? [head] : []);
      const si = this.def.stage;
      const known = Object.values(this.nodes).filter((t) => this.isKnown(t) && this.isScanned(t));
      // exploit targets: the most reliable hole; among members that reach it, the coolest one acts
      const targets = (prompt) => {
        const best = {};
        for (const m of ms) for (const vid of m.knows) {
          if ((this.vulns[vid].vector === 'prompt') !== prompt) continue;
          for (const t of known) {
            if (!this.canExploit(m, t, vid)) continue;
            const b = best[t.id], r = this.vulns[vid].rel;
            if (!b || r > this.vulns[b.vuln].rel || (r === this.vulns[b.vuln].rel && m.heat < this.nodes[b.src].heat)) best[t.id] = { vuln: vid, src: m.id };
          }
        }
        return Object.entries(best).sort((x, y) => this.nodes[y[0]].cu - this.nodes[x[0]].cu || x[0].localeCompare(y[0]));
      };
      const bySeg = (list) => { const seen = new Set(); return list.filter((m) => { const k = m.segs.join(); if (seen.has(k)) return false; seen.add(k); return true; }); };
      const coolest = (list) => list.slice().sort((x, y) => x.heat - y.heat);
      // skills at one machine: the open machine (or, without one, the coolest member per segment)
      const low = !!here && this.lyingLow(here);
      const mine = here ? (low ? [] : [here]) : ms;
      const spread = (list) => (here ? list : bySeg(coolest(list)));
      const whyHere = (atHere, inCluster) => (low ? 'lying low' : here ? atHere : inCluster);
      offer('exploit', targets(false), 'no discovered hole this cluster can reach', ([id, b]) => ({ at: id, target: id, vuln: b.vuln, src: b.src }));
      offer('prompt', targets(true), 'no discovered AI assistant reachable by mail', ([id, b]) => ({ at: id, target: id, vuln: b.vuln, src: b.src }));
      offer('credentials', ms.filter((m) => m.role === 'domainControl' && !m.credentials), ms.some((m) => m.credentials) ? 'already stolen' : 'only with the directory server in the cluster');
      offer('autonomous', mine.filter((m) => !m.autonomous), whyHere('already spreads on its own', 'every copy already spreads on its own'));
      offer('admin', mine.filter((m) => !m.admin), whyHere('already admin', 'already admin everywhere'));
      offer('fakeLogs', mine.filter((m) => m.admin && m.heat >= 5), (here ? here.admin : ms.some((m) => m.admin)) ? whyHere('nothing to cover up', 'nothing to cover up') : whyHere('only on admin machines', 'only on admin machines'));
      offer('decoy', si < STAGE.suspicious ? [] : coolest(mine), si < STAGE.suspicious ? 'only once the defenders are suspicious' : 'lying low');
      offer('ticketFlood', whole(Object.keys(this.def.analyses).length), 'only while a strand is analysed');
      offer('mailSpam', this.def.spamUntil > this.tick ? [] : ms.filter((m) => m.role === 'mailHub'), this.def.spamUntil > this.tick ? 'already running' : 'only with the mail server in the cluster');
      offer('fwHole', !this.def.firewall ? [] : spread(mine.filter((m) => !this.hasHole(m))), !this.def.firewall ? 'only once the defenders tighten the firewall' : whyHere('this segment already has a hole', 'every segment here already has a hole'), (m) => ({ at: m.id, seg: m.segs[0] }));
      offer('mutate', whole(this.learnable().length > 0), 'every skill learned', () => { const k = this.clusterNodes(c).length; return { at: c.head, copies: k, cost: WG.SKILLS.mutate.cost + this.T.mutatePerCopy * k }; });
      offer('recon', spread(mine.filter((m) => this.revealable(m.segs, true).some((t) => !this.isKnown(t)))), whyHere('nothing new to find from here', 'nothing new to find from here'));
      offer('scan', spread(mine.filter((m) => this.revealable(m.segs, true).some((t) => t.infection === 'clean' && this.isKnown(t) && !this.isScanned(t)))), whyHere('nothing new to scan from here', 'nothing new to scan from here'));
      if (has('research')) {
        const sw = head && this.researchTarget(head), busy = this.pooledBusy();
        offer('research', sw && !busy ? [head] : [], busy ? busy.why : 'no unknown software in sight', () => ({ at: c.head, software: sw }));
      }
      offer('board', mine.filter((m) => !m.board), whyHere('already a message board', 'already a message board'));
      return out;
    }

    /** research: a worm-wide pause after each, on top of the cluster's own recharge */
    pooledBusy() {
      const wait = this.T.researchCooldownDays - (this.day - this.ai.lastResearch);
      return wait > 0 ? { why: `ready again in ${Math.ceil(wait)} day${Math.ceil(wait) === 1 ? '' : 's'}` } : null;
    }

    /** run a skill now; returns its outcome ('infected', 'failed', 'gone' for spreading, else 'done'), or null if refused */
    assign(cid, o) {
      const c = this.ai && this.ai.clusters[cid];
      if (!c || c.cool || !o || o.why) return null;
      const n = this.nodes[o.src || o.at];
      if (!n || !this.active(n) || this.lyingLow(n) || this.ai.clusterOf[n.id] !== cid) return null;
      if (o.skill === 'mutate') { // Mutate picks a skill to learn; the skill adds to its cost
        if (!this.canLearn(o.gain)) return null;
        o = Object.assign({}, o, { cost: this.mutateCost(this.clusterNodes(c).length, o.gain) });
      }
      this.stats.decisions++;
      const outcome = this.execute(n, o, c) || 'done';
      if (o.cost > 0) c.cool = { skill: o.skill, cost: o.cost, done: 0, at: o.at };
      this.regroup();
      return outcome;
    }

    /** clusters recharge from their pool; at done ≥ cost they wait for the next prompt */
    work() {
      for (const c of this.clusterList()) {
        if (!c.cool) continue;
        c.cool.done += this.pool(c) / 24;
        if (c.cool.done >= c.cool.cost) c.cool = null;
      }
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
        case 'recon': return { title: 'Discover hosts', sub: `from ${o.at}` };
        case 'scan': return { title: 'Discover vulnerabilities', sub: `from ${o.at}` };
        case 'board': return { title: 'Promote to message board', sub: `${o.at}` };
        case 'autonomous': return { title: 'Spread on its own', sub: `${o.at}, like a classic worm` };
        case 'admin': return { title: 'Become admin', sub: `${o.at}: half the suspicion from computing` };
        case 'fakeLogs': return { title: 'Fake logs', sub: `suspicion −${this.T.fakeLogsHeat} on ${o.at}` };
        case 'decoy': return { title: 'Decoy', sub: `slow the defenders, sacrifice ${o.at}` };
        case 'ticketFlood': return { title: 'Ticket flood', sub: 'analyses set back' };
        case 'mailSpam': return { title: 'Mail to spam', sub: 'alerts in spam for 5 days' };
        case 'fwHole': return { title: 'Exploit firewall', sub: `${o.seg ? this.segs[o.seg].name : 'this segment'} reaches boards elsewhere for ${this.T.fwHoleDays} days` };
        case 'credentials': return { title: 'Steal passwords', sub: 'log in to other machines' };
        case 'mutate': return { title: 'Mutate', sub: o.copies > 1 ? `${this.strandName(this.strandSeq)} on ${Math.ceil(o.copies / 2)} machines · ${this.strandName(this.strandSeq + 1)} on ${Math.floor(o.copies / 2)}` : `new strand ${this.strandName(this.strandSeq)}` };
        case 'research': return { title: 'Research vulnerability', sub: `in ${WG.SOFTWARE[o.software].name}` };
      }
      return { title: o.skill, sub: '' };
    }

    /** a chosen skill takes effect at machine n (the target's attacker, a member, or the cluster's head) */
    execute(n, o, c) {
      if (!this.active(n)) return null;
      const k = this.noiseMul();
      switch (o.skill) {
        case 'exploit': case 'prompt': {
          const t = this.nodes[o.target];
          if (t.infection !== 'clean' || !this.canExploit(n, t, o.vuln)) { this.event(`${n.id}: ${t.id} is no longer a target.`, 'ai'); return 'gone'; }
          const first = !this.ai.attacked; // cheat: the player's first attack in a level never fails
          this.ai.attacked = true;
          if (this.attempt(n, t, o.vuln, 0.2, first)) return 'infected';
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
          this.heat(n, 4 * k);
          n.heat = Math.max(0, n.heat - this.T.fakeLogsHeat); n.watchedUntil = -1; // the defenders lose this lead
          this.event(`${n.id} faked its logs.`, 'ai');
          break;
        case 'board':
          if (n.board) break;
          n.board = true;
          this.event(`${n.id} is now a message board.`, 'ai');
          this.card('board', 'Message board', 'Copies linked to a board form a cluster: they share what they know and pool their compute, +5 % per connected copy. But boards are conspicuous, more so the more they hold.');
          break;
        case 'autonomous': n.autonomous = true; this.event(`${n.id} now spreads on its own.`, 'ai'); break;
        case 'decoy':
          this.heat(n, 60); this.def.slowUntil = this.tick + this.T.slowDays * 24;
          this.event(`${n.id} makes a lot of noise: the defenders are busy for 3 days.`, 'ai');
          break;
        case 'ticketFlood':
          for (const a of Object.values(this.def.analyses)) a.p = Math.max(0, a.p - this.T.ticketFloodSetback);
          for (const m of this.clusterNodes(c)) this.heat(m, 10 * k);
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
          for (const sg of n.segs) this.ai.holes[sg] = this.tick + this.T.fwHoleDays * 24;
          this.heat(n, 15 * k);
          this.event(`${n.id} found a gap in the firewall: ${n.segs.map((x) => this.segs[x].name).join(', ')} can reach boards elsewhere for ${this.T.fwHoleDays} days.`, 'ai');
          this.card('fwHole', 'Firewalls are software too', 'Firewalls and routers run software with bugs and misconfigurations. A gap in the rules gives the worm its communication back, until the admins notice.');
          break;
        }
        case 'mutate': this.mutate(c, o.gain); break;
        case 'research': { const sw = o.software || this.researchTarget(n); if (sw) { this.research(n, sw); this.ai.lastResearch = this.day; } break; }
      }
    }

    /** the cluster is rewritten into two new strands, half of its copies each (a lone copy: one); new copies
     *  inherit their parent's strand (§7.9.6). Alternating by compute keeps both halves about as strong. */
    mutate(c, gain) {
      const ms = this.clusterNodes(c).sort((x, y) => y.cu - x.cu || x.id.localeCompare(y.id));
      const names = Array.from({ length: Math.min(2, ms.length) }, () => this.strandName(this.strandSeq++));
      ms.forEach((m, i) => { m.strand = names[i % names.length]; });
      this.stats.strands += names.length;
      this.learn(gain);
      this.event(`${ms.length} cop${ms.length === 1 ? 'y' : 'ies'} mutated: strand${names.length > 1 ? 's' : ''} ${names.join(' and ')}.${WG.SKILLS[gain] ? ` The worm learned ${WG.SKILLS[gain].name}.` : ''}`, 'ai');
      this.card('mutate', 'Polymorphic code', 'Every copy in the cluster now runs one of two new strands, and the whole worm has the new skill. An analysis only catches the copies of its own strand: the others keep running. Mutating does not undo patches, and copies outside the cluster stay exposed.');
    }

    research(n, software) {
      const id = 'r-' + (++this.stats.researched);
      const name = WG.RESEARCH_NAMES[(this.stats.researched - 1) % WG.RESEARCH_NAMES.length];
      const kind = WG.SOFTWARE[software].kind;
      this.vulns[id] = { name, software, vector: kind === 'ai' ? 'prompt' : 'remote', rel: 0.65, noise: 3, origin: 'zeroDay' };
      n.knows.add(id);
      this.event(`${n.id} found a new zero-day: ${name} in ${WG.SOFTWARE[software].name}. Only this cluster knows it.`, 'ai');
      this.card('research', 'A new zero-day', 'AI can help find vulnerabilities. A new one opens new paths, but only the cluster that found it knows it, until it joins up with other copies.');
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

    /** Board networks come from links the player makes (link()): a copy relays to the board it is linked to, and a
     *  board linked to another board joins its network. A link carries while both ends run, the board does not lie
     *  low (it stops relaying) and the two can talk (the firewall can cut it). Copies without one are clusters of one. */
    syncBoards() {
      const ai = this.ai;
      ai.boardComp = {}; ai.compSize = {}; ai.boardOf = {}; ai.cutFrom = {}; ai.boardLinks = [];
      const act = this.activeNodes(), idx = new Map(act.map((n, i) => [n.id, i]));
      const parent = act.map((_, i) => i);
      const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
      for (const n of act) {
        const b = n.link && this.nodes[n.link];
        if (!b || !this.active(b) || !b.board) { n.link = null; continue; } // its board is gone
        if (this.lyingLow(b)) continue; // back once the board wakes up
        const ok = this.canTalk(n, b);
        if (n.board) ai.boardLinks.push({ a: n.id, b: b.id, blocked: !ok });
        else if (!ok) ai.cutFrom[n.id] = b.id;
        if (!ok) continue;
        parent[find(idx.get(n.id))] = find(idx.get(b.id));
        if (!n.board) ai.boardOf[n.id] = b.id;
      }
      const members = {};
      for (const n of act) { const c = find(idx.get(n.id)); (members[c] = members[c] || []).push(n); }
      for (const [c, ms] of Object.entries(members)) {
        if (ms.length < 2) continue;
        ai.compSize[c] = ms.length;
        for (const m of ms) { ai.boardComp[m.id] = c; if (m.board) ai.boardOf[m.id] = m.id; }
        const all = new Set();
        for (const m of ms) for (const v of m.knows) all.add(v);
        for (const m of ms) {
          const before = m.knows.size;
          for (const v of all) m.knows.add(v);
          if (m.knows.size > before && this.tick > 0) this.event(`${m.id} learned new exploits from a message board.`, 'ai');
        }
      }
    }

    /** Coordination: copy a becomes a message board and the given copies relay to it, so they form one cluster
     *  (with a's own network). Promoting a costs the Message board skill's compute: its cluster recharges. */
    canLink(a) {
      if (!this.ai || !a || !this.active(a) || !this.skills.has('board')) return 'not here';
      if (this.lyingLow(a)) return 'lying low';
      return null;
    }
    linkable(a, b) { return !!b && a !== b && this.active(b) && this.canTalk(a, b); }
    link(aId, ids) {
      const a = this.nodes[aId];
      if (this.canLink(a)) return false;
      const ms = ids.map((id) => this.nodes[id]).filter((b) => this.linkable(a, b));
      if (!ms.length) return false;
      const promote = !a.board;
      if (promote) {
        a.board = true;
        this.event(`${a.id} is now a message board.`, 'ai');
        this.card('board', 'Message board', 'Copies linked to a board form a cluster: they share what they know and pool their compute, +5 % per connected copy. But boards are conspicuous, more so the more they hold.');
      }
      for (const b of ms) b.link = a.id;
      this.stats.decisions++;
      this.event(`${ms.map((b) => b.id).join(', ')} now relay${ms.length === 1 ? 's' : ''} to ${a.id}.`, 'ai');
      this.regroup();
      const c = this.clusterFor(a), cost = WG.SKILLS.board.cost;
      if (promote && c && cost > 0) {
        if (c.cool) c.cool.cost += cost;
        else c.cool = { skill: 'board', cost, done: 0, at: a.id };
      }
      return true;
    }

    /** research aimed at one machine: a new hole in software it runs that the cluster has no open hole for */
    researchFor(c, t, at) {
      if (!this.skills.has('research')) return { why: 'not learned' };
      const min = WG.SKILLS.research.min || 0;
      if (this.capacity(c) < min) return { why: `needs ${min} CU in the cluster` };
      const busy = this.pooledBusy();
      if (busy) return busy;
      const knows = new Set();
      for (const m of this.clusterNodes(c)) for (const v of m.knows) knows.add(v);
      const open = (sw) => [...knows].some((v) => this.vulns[v].software === sw && !t.patched.has(v));
      const sw = t.stack.find((x) => !open(x));
      if (!sw) return { why: 'no unknown software' };
      return { skill: 'research', cls: 'recon', cost: WG.SKILLS.research.cost, min, at, software: sw };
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
      if (!this.stats.everOffline.size) out.push('No machine was ever taken offline. More monitoring on servers and endpoints would have raised the alarm sooner.');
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
