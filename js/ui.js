/* Screens & rendering (DESIGN.md §4, §10). Depends on data.js and sim.js. */
(function () {
  const WG = window.WG, T = WG.TUN;
  const app = document.getElementById('app');
  const $ = (sel, el = document) => el.querySelector(sel);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (x) => (x >= 1000 ? (x / 1000).toFixed(1) + 'k' : Math.floor(x).toString());
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- icons (inline SVG, no emoji) ---------- */
  const I = {
    menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    bolt: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M13 2L4 14h7l-1 8 9-12h-7z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" fill="currentColor" width="14" height="14"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>',
    lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" width="18" height="18"><path d="M5 12l5 5L20 7"/></svg>',
    brain: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><circle cx="12" cy="12" r="3"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4M5 5l3 3M16 16l3 3M19 5l-3 3M8 16l-3 3"/></svg>',
  };
  const bolt = `<span class="danger" style="display:inline-block;width:12px;height:12px;vertical-align:-1px">${I.bolt}</span>`;
  const wormDeco = '<svg class="deco" viewBox="0 0 100 100" fill="none" stroke="#4CE36B" stroke-width="2"><circle cx="50" cy="50" r="6" fill="#4CE36B"/><circle cx="20" cy="30" r="4"/><circle cx="80" cy="25" r="4"/><circle cx="78" cy="78" r="4"/><circle cx="25" cy="75" r="4"/><circle cx="50" cy="12" r="3"/><path d="M50 50L20 30M50 50L80 25M50 50L78 78M50 50L25 75M80 25L50 12" opacity=".6"/></svg>';
  const aiDeco = '<svg class="deco" viewBox="0 0 100 100" fill="none" stroke="#FF4D5E" stroke-width="2"><circle cx="50" cy="50" r="22"/><circle cx="50" cy="50" r="8" fill="#D7263D"/><path d="M50 28v-14M50 86V72M28 50H14M86 50H72M34 34l-9-9M66 66l9 9M66 34l9-9M34 66l-9 9"/><circle cx="50" cy="12" r="3" fill="#FF4D5E"/><circle cx="88" cy="50" r="3" fill="#FF4D5E"/><circle cx="22" cy="78" r="3" fill="#FF4D5E"/></svg>';

  /* ---------- progress (§7.12, localStorage) ---------- */
  const KEY = 'wormlab.progress.v1';
  const fresh = () => ({ worm: {}, ai: { unlocked: 0, wallet: 0, skills: [], best: {} }, cards: [] });
  let P = fresh();
  try { const raw = localStorage.getItem(KEY); if (raw) P = Object.assign(fresh(), JSON.parse(raw)); } catch (e) { /* storage unavailable */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(P)); } catch (e) { /* ignore */ } };

  const wormLevels = WG.LEVELS.filter((l) => l.mode === 'worm');
  const aiLevels = WG.LEVELS.filter((l) => l.mode === 'aiWorm');

  /* ---------- screen plumbing ---------- */
  let cleanup = null;
  function show(html, bind) {
    if (cleanup) { cleanup(); cleanup = null; }
    closeOverlay();
    app.innerHTML = html;
    window.scrollTo(0, 0);
    if (bind) cleanup = bind() || null;
  }
  function on(el, sel, ev, fn) {
    el.addEventListener(ev, (e) => { const t = e.target.closest(sel); if (t && el.contains(t)) fn(t, e); });
  }
  let overlay = null;
  function openSheet(html, bind, onClose) {
    closeOverlay();
    overlayClosed = onClose || null;
    overlay = document.createElement('div');
    overlay.className = 'scrim';
    overlay.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>${html}</div>`;
    overlay.addEventListener('click', (e) => { if (e.target === overlay) closeOverlay(); });
    document.body.appendChild(overlay);
    on(overlay, '[data-close]', 'click', () => closeOverlay());
    if (bind) bind(overlay);
    return overlay;
  }
  function closeOverlay() { if (overlay) { overlay.remove(); overlay = null; if (overlayClosed) { const f = overlayClosed; overlayClosed = null; f(); } } }
  let overlayClosed = null;

  /* ---------- start screen (§4.1) ---------- */
  function startScreen() {
    const played = wormLevels.filter((l) => P.worm[l.id] && P.worm[l.id].played).length;
    show(`
      <div class="screen">
        <div class="top"><div class="logo"><b>WORM</b><i>LAB</i></div>
          <button class="icon-btn" id="menu" aria-label="Menu">${I.menu}</button></div>
        <p class="tagline">Infect a company network. Stay unnoticed. Learn how worms, and AI-worms, really spread.</p>
        <div class="panes">
          <button class="pane worm" id="go-worm">${wormDeco}<span class="tag">Tutorial</span>
            <h3>Worm</h3><p>Build a static worm, release it and watch. Every level teaches one part of a network.</p>
            <span class="meta">${played}/${wormLevels.length} levels played · all open</span></button>
          <button class="pane ai" id="go-ai">${aiDeco}<span class="tag">Campaign</span>
            <h3>AI-Worm</h3><p>You are the LLM. Spend compute, make decisions on every infected machine, and earn your way to the next level.</p>
            <span class="meta">Level ${Math.min(P.ai.unlocked + 1, aiLevels.length)}/${aiLevels.length} · ${fmt(P.ai.wallet)} compute in wallet</span></button>
        </div>
      </div>`, () => {
      $('#go-worm').onclick = wormLevelScreen;
      $('#go-ai').onclick = aiLevelScreen;
      $('#menu').onclick = menuSheet;
    });
  }

  function menuSheet() {
    let resetArmed = false;
    const page = (title, body) => openSheet(`<div class="top"><h2>${title}</h2><button class="icon-btn" data-close aria-label="Close">${I.close}</button></div>${body}`);
    openSheet(`
      <div class="top"><h2>Menu</h2><button class="icon-btn" data-close aria-label="Close">${I.close}</button></div>
      <div class="menu-list">
        <button class="btn" data-p="modes">The two modes</button>
        <button class="btn" data-p="how">How to play</button>
        <button class="btn" data-p="about">About &amp; research</button>
        <button class="btn" data-p="credits">Credits</button>
        <button class="btn ghost" id="reset">Reset progress</button>
      </div>
      <p class="small muted">Prototype build. Everything here is fictional and simplified: no real exploits, no real companies.</p>`, (el) => {
      on(el, '[data-p]', 'click', (b) => {
        const p = b.dataset.p;
        if (p === 'modes') page('The two modes', `
          <p><b class="poison">Worm.</b> A classic computer worm is a program that copies itself from machine to machine without anyone's help. It is built before release and never changes: it can only use the exploits you gave it, and it spreads blindly.</p>
          <p><b class="blood">AI-Worm.</b> An AI-worm carries a language model. Every copy can think: look around, choose targets, hide, even find new vulnerabilities. In this mode you play that model, and thinking costs compute.</p>`);
        if (p === 'how') page('How to play', `
          <p>Reach the level's <b>compute goal</b> before the security team contains you. Infected machines earn compute; bigger machines earn more.</p>
          <p>Every action makes <b>noise</b>. Noise raises a machine's suspicion; at 100 % it is detected. Detections help the defenders <b>find</b> you. Once found, the <b>Contained</b> bar fills; when it is full, the round ends.</p>
          <p>Vulnerabilities are your way of moving. After you are found they get disclosed, a <b>CVE</b> is assigned and a <b>patch</b> closes them. Devices that never patch stay open.</p>
          <p><b>AI-worm:</b> tap an infected machine to set its compute (Off, Low, Med, High). More compute means more income and more decisions, but more noise. When a copy has an idea, pick one of three options within 30 seconds, or it picks at random.</p>`);
        if (p === 'about') page('About &amp; research', `<p>This game is an educational project. Links to the institute and its research papers will appear here.</p><p class="muted mono small">&lt;institute URL&gt; · &lt;paper links&gt; (TBD)</p>`);
        if (p === 'credits') page('Credits', `<p>Game design &amp; prototype: the project team.</p><p class="muted small">Fonts: Inter and JetBrains Mono (SIL Open Font License). Icons: drawn for this game.</p>`);
      });
      $('#reset', el).onclick = (e) => {
        if (!resetArmed) { resetArmed = true; e.target.textContent = 'Tap again to erase all progress'; e.target.classList.add('primary'); return; }
        P = fresh(); save(); closeOverlay(); startScreen();
      };
    });
  }

  /* ---------- level screens (§4.2, §4.3) ---------- */
  function wormLevelScreen() {
    show(`
      <div class="screen">
        <div class="top"><button class="icon-btn" id="back" aria-label="Back">${I.back}</button><h2 class="poison">Worm · Tutorial</h2></div>
        <p class="muted">All levels are open. A level counts as played once you reach its compute goal.</p>
        <div class="levels">${wormLevels.map((l) => {
          const pr = P.worm[l.id];
          return `<button class="level ${pr && pr.played ? 'played' : ''}" data-id="${l.id}">
            <span class="num">${pr && pr.played ? I.check : l.index}</span>
            <span><h3>${esc(l.title)}</h3><p>${esc(WG.SCENARIOS[l.scenario].name)} · goal ${l.goal}</p></span>
            <span class="badge">${pr && pr.played ? 'PLAYED' : pr ? 'best ' + fmt(pr.best) : ''}</span></button>`;
        }).join('')}
          <div class="level locked" aria-disabled="true"><span class="num">${I.lock}</span><span><h3>More levels</h3><p>VPN, mail, cloud … in design</p></span><span></span></div>
        </div>
      </div>`, () => {
      $('#back').onclick = startScreen;
      on(app, '.level[data-id]', 'click', (b) => briefing(WG.LEVELS.find((l) => l.id === b.dataset.id)));
    });
  }

  function aiLevelScreen() {
    show(`
      <div class="screen">
        <div class="top"><button class="icon-btn" id="back" aria-label="Back">${I.back}</button><h2 class="blood">AI-Worm</h2>
          <span class="wallet" title="Compute in your wallet">${I.bolt}${fmt(P.ai.wallet)}</span></div>
        <p class="muted">Levels unlock one after another. Reach a level's compute goal to open the next. Everything you earn goes into your wallet.</p>
        <div class="levels">${aiLevels.map((l, i) => {
          const locked = i > P.ai.unlocked, done = i < P.ai.unlocked, best = P.ai.best[l.id];
          return `<button class="level ${done ? 'played' : ''} ${locked ? 'locked' : ''} ${i === P.ai.unlocked ? 'next' : ''}" data-id="${l.id}" ${locked ? 'aria-disabled="true"' : ''}>
            <span class="num">${locked ? I.lock : done ? I.check : l.index}</span>
            <span><h3>${esc(l.title)}</h3><p>${esc(WG.SCENARIOS[l.scenario].name)} · goal ${fmt(l.goal)}</p></span>
            <span class="badge">${best ? 'best ' + fmt(best) : ''}</span></button>`;
        }).join('')}</div>
        <button class="btn block" id="shop">Skills shop · ${P.ai.skills.length}/${shopSkills().length} owned</button>
      </div>`, () => {
      $('#back').onclick = startScreen;
      $('#shop').onclick = () => shopSheet(aiLevelScreen);
      on(app, '.level[data-id]', 'click', (b) => {
        const i = aiLevels.findIndex((l) => l.id === b.dataset.id);
        if (i <= P.ai.unlocked) briefing(aiLevels[i]);
      });
    });
  }

  const shopSkills = () => Object.entries(WG.SKILLS).filter(([id, s]) => s.price > 0);
  function shopSheet(after) {
    const render = () => `
      <div class="top"><h2>Skills shop</h2><span class="wallet">${I.bolt}${fmt(P.ai.wallet)}</span><button class="icon-btn" data-close aria-label="Close">${I.close}</button></div>
      <p class="small muted">Starting skills: Exploit, Recon, Lie low, Message board. Bought skills can show up as options in decision events; passives and exploit kits work all the time.</p>
      ${shopSkills().map(([id, s]) => {
        const owned = P.ai.skills.includes(id);
        return `<div class="shop-item ${owned ? 'owned' : ''}"><h4>${esc(s.name)} <span class="muted small mono">${s.kind}</span></h4><p>${esc(s.info)}</p>
          ${owned ? `<span class="poison mono small">OWNED</span>` : `<button class="btn" data-buy="${id}" ${P.ai.wallet < s.price ? 'disabled' : ''}><span class="price">${fmt(s.price)}</span></button>`}</div>`;
      }).join('')}`;
    const el = openSheet(render(), null, after);
    on(el, '[data-buy]', 'click', (b) => {
      const id = b.dataset.buy, s = WG.SKILLS[id];
      if (P.ai.wallet < s.price || P.ai.skills.includes(id)) return;
      P.ai.wallet -= s.price; P.ai.skills.push(id); save();
      $('.sheet', el).innerHTML = '<div class="grab"></div>' + render();
    });
  }

  /* ---------- briefing + worm build (§4.4, §7.8) ---------- */
  function briefing(level) {
    const isWorm = level.mode === 'worm';
    const v = WG.VULNS[level.zeroDay];
    const scn = WG.SCENARIOS[level.scenario];
    const entry = scn.nodes.find((n) => n.id === level.entry[0]);
    const build = { exploits: new Set(), aggression: 1, stealth: 0, persistence: false, roles: new Set() };
    const opts = isWorm ? level.build : null;
    const cost = () => {
      let c = build.aggression + build.stealth + (build.persistence ? 2 : 0) + build.roles.size * 2;
      for (const e of build.exploits) c += WG.VULNS[e].origin === 'nDay' ? 1 : 4;
      return c;
    };
    const exploitOpt = (id) => {
      const x = WG.VULNS[id];
      return `<div class="opt"><h4>${esc(x.name)} <span class="muted small mono">${x.origin === 'nDay' ? 'n-day · 1' : 'zero-day · 4'}</span></h4>
        <p>${esc(WG.SOFTWARE[x.software].name)} · ${x.vector}${x.origin === 'nDay' ? ' · public, patched on most machines' : ''}</p>
        <button class="btn toggle" data-ex="${id}" aria-pressed="${build.exploits.has(id)}">${build.exploits.has(id) ? 'Added' : 'Add'}</button></div>`;
    };
    const stepper = (key, label, info) => `<div class="opt"><h4>${label}</h4><p>${info}</p>
      <div class="stepper"><button data-dec="${key}" aria-label="Less ${label}">−</button><span>${build[key]}</span><button data-inc="${key}" aria-label="More ${label}">+</button></div></div>`;
    const buildHtml = () => !isWorm ? '' : `
      <div class="section-title">Build your worm</div>
      <div class="card budget"><span>Build points</span><span class="${cost() > opts.budget ? 'blood' : ''}">${cost()} / ${opts.budget}</span></div>
      ${[...opts.zeroDays, ...opts.nDays].map(exploitOpt).join('')}
      ${stepper('aggression', 'Aggression', 'More attempts per day, more noise. 1 point per level.')}
      ${stepper('stealth', 'Stealth', 'Less noise, a little slower. 1 point per level.')}
      <div class="opt"><h4>Persistence <span class="muted small mono">2</span></h4><p>Survives the reboot after a patch.</p>
        <button class="btn toggle" data-tog="persistence" aria-pressed="${build.persistence}">${build.persistence ? 'Added' : 'Add'}</button></div>
      ${opts.roles.map((r) => `<div class="opt"><h4>Credential module <span class="muted small mono">2</span></h4><p>On the AD server: steal domain logins and use them on clients.</p>
        <button class="btn toggle" data-role="${r}" aria-pressed="${build.roles.has(r)}">${build.roles.has(r) ? 'Added' : 'Add'}</button></div>`).join('')}
      <p class="small muted">Once released, the build is locked. A worm cannot change its mind.</p>`;
    const ownedSkills = P.ai.skills.map((s) => WG.SKILLS[s].name);
    const needsPrompt = !isWorm && v.vector === 'prompt' && !P.ai.skills.includes('prompt');
    const render = () => `
      <div class="screen">
        <div class="top"><button class="icon-btn" id="back" aria-label="Back">${I.back}</button><h2>${isWorm ? 'Worm' : 'AI-Worm'} · Level ${level.index}</h2></div>
        <h2 style="font-size:24px">${esc(level.title)}</h2>
        <p class="teaches">${esc(level.teaches)}</p>
        <div class="card zd"><div class="k">YOUR ZERO-DAY</div><h3>${esc(v.name)}</h3>
          <dl class="kv"><dt>Affects</dt><dd>${esc(WG.SOFTWARE[v.software].name)}</dd><dt>Vector</dt><dd>${v.vector === 'prompt' ? 'self-replicating prompt (via mail)' : 'remote exploit over ' + WG.SOFTWARE[v.software].channel}</dd>
          <dt>Reliability</dt><dd>${Math.round(v.rel * 100)} %</dd><dt>Noise</dt><dd>${'●'.repeat(Math.ceil(v.noise / 2))}</dd></dl></div>
        <dl class="kv card"><dt>Network</dt><dd>${esc(scn.name)} · ${scn.nodes.length} devices</dd><dt>Patient zero</dt><dd class="mono">${entry.id} (${esc(WG.NODE_TYPES[entry.type].name)})</dd>
          <dt>Compute goal</dt><dd class="mono">${fmt(level.goal)}</dd>${!isWorm ? `<dt>Your skills</dt><dd>${ownedSkills.length ? esc(ownedSkills.join(', ')) : 'starting skills only'}</dd>` : ''}</dl>
        ${needsPrompt ? `<div class="card" style="border-color:var(--danger)"><b class="danger">Tip:</b> Parrot is a prompt injection. Without the skill <b>Self-replicating prompt</b> your copies cannot use it. <button class="btn block" id="shop" style="margin-top:8px">Open skills shop</button></div>` : ''}
        ${buildHtml()}
        <div class="spacer"></div>
        <button class="infect" id="go" ${isWorm && cost() > opts.budget ? 'disabled style="opacity:.4"' : ''}>INFECT</button>
      </div>`;
    const bind = () => {
      $('#back').onclick = isWorm ? wormLevelScreen : aiLevelScreen;
      const s = $('#shop'); if (s) s.onclick = () => shopSheet(() => briefing(level));
      $('#go').onclick = () => {
        if (isWorm && cost() > opts.budget) return;
        startGame(level, isWorm ? { build: { exploits: [...build.exploits], aggression: build.aggression, stealth: build.stealth, persistence: build.persistence, roles: [...build.roles] } } : { skills: P.ai.skills.slice() });
      };
    };
    const rerender = () => { const y = window.scrollY; app.innerHTML = render(); bind(); window.scrollTo(0, y); };
    show(render(), () => {
      bind();
      if (!isWorm) return;
      on(app, '[data-ex]', 'click', (b) => { const id = b.dataset.ex; build.exploits.has(id) ? build.exploits.delete(id) : build.exploits.add(id); rerender(); });
      on(app, '[data-inc]', 'click', (b) => { build[b.dataset.inc] = Math.min(3, build[b.dataset.inc] + 1); rerender(); });
      on(app, '[data-dec]', 'click', (b) => { build[b.dataset.dec] = Math.max(0, build[b.dataset.dec] - 1); rerender(); });
      on(app, '[data-tog]', 'click', () => { build.persistence = !build.persistence; rerender(); });
      on(app, '[data-role]', 'click', (b) => { const r = b.dataset.role; build.roles.has(r) ? build.roles.delete(r) : build.roles.add(r); rerender(); });
    });
  }

  /* ---------- game screen (§4.5) ---------- */
  function layout(sim) {
    const pos = {};
    for (const seg of sim.scn.segments) {
      const ns = sim.scn.nodes.filter((n) => n.seg === seg.id);
      const cols = Math.max(1, Math.floor((seg.w - 12) / 36));
      const rows = Math.ceil(ns.length / cols);
      const usedCols = Math.min(cols, ns.length);
      const x0 = seg.x + seg.w / 2 - ((usedCols - 1) * 36) / 2;
      const y0 = seg.y + 14 + (seg.h - 14) / 2 - ((rows - 1) * 34) / 2;
      ns.forEach((n, i) => { pos[n.id] = { x: x0 + (i % cols) * 36, y: y0 + Math.floor(i / cols) * 34 }; });
    }
    for (const n of sim.scn.nodes) if (!n.seg) pos[n.id] = { x: n.x, y: n.y };
    return pos;
  }

  function mapSvg(sim, pos) {
    const H = Math.max(...sim.scn.segments.map((s) => s.y + s.h)) + 10;
    const c = (id) => { const s = sim.segs[id]; return { x: s.x + s.w / 2, y: s.y + s.h / 2 }; };
    const links = sim.links.map((l) => {
      const a = c(l.a), b = c(l.b), v = l.via ? pos[l.via] : null;
      const pts = v ? `${a.x},${a.y} ${v.x},${v.y} ${b.x},${b.y}` : `${a.x},${a.y} ${b.x},${b.y}`;
      return `<polyline class="link" data-link="${l.id}" points="${pts}"/>`;
    }).join('');
    const segs = sim.scn.segments.map((s) => `<g class="seg"><rect x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}" rx="8"/><text x="${s.x + 8}" y="${s.y + 12}">${esc(s.name)}</text></g>`).join('');
    const nodes = Object.values(sim.nodes).map((n) => {
      const p = pos[n.id], via = !sim.scn.nodes.find((d) => d.id === n.id).seg;
      const body = via ? `<rect class="body" x="${p.x - 12}" y="${p.y - 9}" width="24" height="18" rx="4"/>` : `<circle class="body" cx="${p.x}" cy="${p.y}" r="11"/>`;
      return `<g class="node ${via ? 'via' : ''}" data-node="${n.id}" role="button" aria-label="${n.id}">
        <circle class="hit" cx="${p.x}" cy="${p.y}" r="17"/>
        <circle class="board" cx="${p.x}" cy="${p.y}" r="16.5" style="display:none"/>
        <circle class="heat" cx="${p.x}" cy="${p.y}" r="14" transform="rotate(-90 ${p.x} ${p.y})" stroke-dasharray="0 100"/>
        ${body}<text x="${p.x}" y="${p.y}">${n.t.abbr}</text>
        <circle class="off" cx="${p.x + 9}" cy="${p.y - 9}" r="3" style="display:none"/></g>`;
    }).join('');
    return `<svg class="map" viewBox="0 0 360 ${H}" aria-label="Network map">${links}${segs}${nodes}<g id="fx"></g></svg>`;
  }

  let G = null; // current game

  function startGame(level, opts) {
    const sim = new WG.Sim(level, opts);
    sim.seenCards = new Set(P.cards); // each teaching card shows once ever
    const pos = layout(sim);
    const isAI = level.mode === 'aiWorm';
    G = { sim, pos, speed: isAI ? 1 : 2, sel: null, teachOpen: false, decisionKey: null, sheetKey: '', lastSheet: 0, infected: new Set(), raf: 0, last: 0, acc: 0, logLen: -1 };
    show(`
      <div class="screen game">
        <div class="hud">
          <button class="icon-btn" id="leave" aria-label="Leave level">${I.back}</button>
          <span class="day" id="day">Day 1</span>
          <div class="speed" role="group" aria-label="Speed">
            <button data-speed="0" aria-label="Pause">${I.pause}</button><button data-speed="1">1×</button><button data-speed="2">2×</button><button data-speed="4">4×</button>
          </div>
        </div>
        <div class="bars">
          <div class="bar goal" id="goal"><span class="lbl">${bolt} Compute</span><span class="val" id="goal-val"></span><div class="track"><i></i></div></div>
          <div class="bar" id="def"><span class="lbl">Defenders <span class="state-chip s0" id="state">Unknown</span></span><span class="val" id="def-val"></span><div class="track"><i></i></div></div>
        </div>
        <div class="map-wrap">${mapSvg(sim, pos)}
          <div class="legend"><span><i style="background:var(--poison)"></i>infected</span><span><i style="background:var(--danger)"></i>detected</span><span><i style="background:var(--blood)"></i>isolated</span>${isAI ? '<span><i style="border:1.5px dashed var(--ice)"></i>board</span>' : ''}<span>ring = suspicion</span></div>
        </div>
        <div class="cves" id="cves"></div>
        <div class="ticker" id="ticker" aria-live="polite"></div>
        ${isAI ? '<p class="small muted" style="margin:0">Tap an infected machine to set its compute.</p>' : '<p class="small muted" style="margin:0">Your worm is on its own now. Tap any machine to inspect it.</p>'}
      </div>`, () => {
      const svg = $('svg.map');
      on(svg, '[data-node]', 'click', (g) => { G.sel = g.dataset.node; G.sheetKey = ''; nodeSheet(); });
      on(app, '[data-speed]', 'click', (b) => { G.speed = +b.dataset.speed; });
      $('#leave').onclick = leaveSheet;
      const vis = () => { if (document.hidden && G) G.speed = 0; };
      document.addEventListener('visibilitychange', vis);
      G.last = performance.now();
      G.raf = requestAnimationFrame(frame);
      return () => { cancelAnimationFrame(G && G.raf); document.removeEventListener('visibilitychange', vis); };
    });
  }

  function paused() { return !G || G.speed === 0 || G.teachOpen || G.menuOpen; }

  function frame(now) {
    if (!G) return;
    const sim = G.sim;
    const dt = Math.min(250, now - G.last);
    G.last = now;
    if (!paused()) {
      G.acc += dt * G.speed;
      while (G.acc >= T.tickMs && !sim.outcome) { G.acc -= T.tickMs; sim.step(); if (sim.ai && sim.ai.decision && G.decisionKey === null) break; }
      sim.realTime(dt / 1000);
    }
    render();
    if (sim.outcome) { const s = sim; setTimeout(() => debrief(s), reduceMotion ? 300 : 1200); G.done = true; G = null; return; }
    G.raf = requestAnimationFrame(frame);
  }

  function render() {
    const sim = G.sim, d = sim.def, isAI = !!sim.ai;
    $('#day').textContent = `Day ${Math.floor(sim.day) + 1}`;
    for (const b of app.querySelectorAll('[data-speed]')) b.setAttribute('aria-pressed', String(+b.dataset.speed === G.speed));
    // compute goal
    const gEl = $('#goal');
    gEl.classList.toggle('done', sim.goalReached);
    $('#goal-val').textContent = `${fmt(sim.compute.earned)} / ${fmt(sim.goal)} · +${sim.compute.rate.toFixed(1)}/day`;
    $('i', gEl).style.width = Math.min(100, (100 * sim.compute.earned) / sim.goal) + '%';
    // defenders
    const si = sim.stateIdx();
    const chip = $('#state');
    chip.className = 'state-chip s' + si;
    chip.textContent = WG.STATE_NAMES[d.state];
    const defEl = $('#def');
    defEl.classList.toggle('inv', !d.found); defEl.classList.toggle('cont', d.found);
    $('#def-val').textContent = d.found ? `Contained ${Math.floor(d.contained)} %` : `Investigation ${Math.floor(d.investigation)} %`;
    $('i', defEl).style.width = (d.found ? d.contained : d.investigation) + '%';
    // map
    for (const g of app.querySelectorAll('[data-node]')) {
      const n = sim.nodes[g.dataset.node];
      const known = sim.isKnown(n);
      const st = !known ? 'unknown' : sim.active(n) ? n.infection : n.infection === 'isolated' ? 'isolated' : 'clean';
      const cls = `node ${g.classList.contains('via') ? 'via ' : ''}${st}${G.sel === n.id ? ' sel' : ''}`;
      if (g.getAttribute('class') !== cls) g.setAttribute('class', cls);
      const heat = $('.heat', g);
      const s = known ? Math.min(100, n.suspicion) : 0;
      heat.setAttribute('stroke-dasharray', `${(s / 100) * 88} 100`);
      heat.style.display = s < 1 ? 'none' : '';
      heat.setAttribute('stroke', s > 66 ? '#FF4D5E' : s > 33 ? '#FFC233' : '#8B919C');
      $('.board', g).style.display = n.board && sim.active(n) ? '' : 'none';
      $('.off', g).style.display = isAI && sim.active(n) && n.setting === 'off' ? '' : 'none';
      if (sim.active(n) && !G.infected.has(n.id)) { G.infected.add(n.id); pulse(G.pos[n.id]); }
      if (!sim.active(n)) G.infected.delete(n.id);
    }
    for (const p of app.querySelectorAll('[data-link]')) {
      const l = sim.links.find((x) => x.id === p.dataset.link);
      p.classList.toggle('closed', sim.linkClosed(l));
    }
    // CVE timers
    const rows = Object.values(sim.timers).map((t) => {
      const v = sim.vulns[t.vuln];
      return `<div class="cve"><b title="${esc(v.name)}">${esc(v.name)}</b><div class="steps">${[1, 2, 3, 4, 5, 6].map((k) => `<i class="${t.stage >= k ? 'on' : ''} ${k === 6 ? 'last' : ''}"></i>`).join('')}</div>
        <span></span><span class="st">${t.stage === 0 ? 'unknown to defenders' : v.origin === 'nDay' && t.stage === 6 ? 'public n-day, patch exists' : WG.CVE_STAGES[t.stage]}</span></div>`;
    }).join('');
    const cv = $('#cves');
    if (cv.dataset.html !== rows) { cv.innerHTML = rows; cv.dataset.html = rows; }
    // ticker
    if (sim.log.length !== G.logLen) {
      G.logLen = sim.log.length;
      $('#ticker').innerHTML = sim.log.slice(-5).reverse().map((e) => `<div class="k-${e.kind}"><span class="d">D${e.day}</span>${esc(e.text)}</div>`).join('');
    }
    // teaching cards
    if (!G.teachOpen && sim.cards.length) teachCard(sim.cards.shift());
    // decision events
    renderDecision();
    // node sheet
    if (G.sel && overlay && overlay.dataset.kind === 'node' && performance.now() - G.lastSheet > 500) nodeSheet(true);
  }

  function pulse(p) {
    if (reduceMotion || !p) return;
    const fx = $('#fx'); if (!fx) return;
    const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    c.setAttribute('class', 'pulse go'); c.setAttribute('cx', p.x); c.setAttribute('cy', p.y); c.setAttribute('r', 12);
    fx.appendChild(c);
    setTimeout(() => c.remove(), 1100);
  }

  function teachCard(cd) {
    G.teachOpen = true;
    if (!P.cards.includes(cd.id)) { P.cards.push(cd.id); save(); }
    const el = document.createElement('div');
    el.className = 'teach';
    el.innerHTML = `<div class="inner" role="dialog" aria-modal="true"><div class="k">LEARN</div><h3>${esc(cd.title)}</h3><p>${esc(cd.body)}</p><button class="btn primary block">Got it</button></div>`;
    document.body.appendChild(el);
    const btn = $('button', el);
    btn.focus();
    btn.onclick = () => { el.remove(); if (G) G.teachOpen = false; };
  }

  function renderDecision() {
    const sim = G.sim;
    const dec = sim.ai && sim.ai.decision;
    let box = $('#decision');
    if (!dec) { if (box) box.remove(); G.decisionKey = null; return; }
    const key = dec.node + ':' + sim.stats.decisions;
    if (G.decisionKey !== key || !box) {
      G.decisionKey = key;
      if (box) box.remove();
      const n = sim.nodes[dec.node];
      box = document.createElement('div');
      box.className = 'decision'; box.id = 'decision';
      box.innerHTML = `<div class="inner" role="dialog" aria-label="Decision">
        <div class="who">${I.brain}<span>Copy on ${esc(n.id)} (${esc(n.t.name)}) has an idea</span><b id="dec-s"></b></div>
        <div class="timer"><i id="dec-t"></i></div>
        ${dec.options.map((o, i) => { const t = sim.describe(o); return `<button class="opt-btn" data-opt="${i}"><b>${esc(t.title)}</b><small>${esc(t.sub)}</small></button>`; }).join('')}
      </div>`;
      document.body.appendChild(box);
      on(box, '[data-opt]', 'click', (b) => { if (!G) return; G.sim.choose(+b.dataset.opt); box.remove(); G.decisionKey = null; });
    }
    $('#dec-s', box).textContent = Math.ceil(dec.remaining) + ' s' + (paused() ? ' · paused' : '');
    $('#dec-t', box).style.width = Math.max(0, (100 * dec.remaining) / T.decisionSeconds) + '%';
  }

  function nodeSheet(refresh) {
    const sim = G.sim, n = sim.nodes[G.sel], isAI = !!sim.ai;
    if (!n) return;
    G.lastSheet = performance.now();
    const known = sim.isKnown(n);
    let html;
    if (!known) {
      html = `<div class="top"><h3 class="mono">???</h3><button class="icon-btn" data-close aria-label="Close">${I.close}</button></div><p class="muted">Unknown device. Use <b>Recon</b> from a copy nearby to see what is here.</p>`;
    } else {
      const active = sim.active(n);
      const status = active ? (n.infection === 'detected' ? '<span class="danger">detected</span>' : '<span class="poison">infected</span>') : n.infection === 'isolated' ? '<span class="blood">isolated by defenders</span>' : n.timesCleaned ? 'clean (reimaged)' : 'clean';
      const knows = n.knows || sim.malware.exploits;
      const vulnFor = (sw) => Object.entries(sim.vulns).filter(([id, v]) => v.software === sw && (!isAI || [...knows].includes(id)) && (isAI || sim.malware.exploits.has(id) || sim.used.has(id)));
      const s = Math.round(Math.min(100, n.suspicion) / 5) * 5;
      const segNames = n.segs.map((x) => sim.segs[x].name).join(' ↔ ');
      html = `<div class="top"><h3><span class="mono">${esc(n.id)}</span> · ${esc(n.t.name)}</h3><button class="icon-btn" data-close aria-label="Close">${I.close}</button></div>
        <dl class="kv"><dt>Status</dt><dd>${status}${isAI && active ? ` · variant ${esc(n.variant)}` : ''}${n.board && active ? ' · <span class="ice">message board</span>' : ''}${n.autonomous && active ? ' · autonomous' : ''}</dd>
          <dt>Network</dt><dd>${esc(segNames)}</dd><dt>Compute</dt><dd class="mono">${n.cu} CU${active && isAI ? ` · using ${sim.usedCU(n).toFixed(1)}` : ''}</dd>
          <dt>Monitoring</dt><dd>${['none', 'low', 'medium', 'high'][n.mon]}</dd><dt>Patches</dt><dd>${n.cadence}</dd></dl>
        <div><div class="small muted" style="margin-bottom:4px">Suspicion ${s} %</div><div class="heatbar"><i style="width:${s}%;background:${s > 66 ? 'var(--blood-light)' : s > 33 ? 'var(--danger)' : 'var(--muted)'}"></i></div></div>
        <div><div class="small muted" style="margin-bottom:4px">Software stack</div><div class="stack">${n.stack.map((sw) => {
          const vs = vulnFor(sw);
          const open = vs.filter(([id]) => !n.patched.has(id));
          return `<span class="chip ${open.length ? 'vuln' : ''} ${vs.length && !open.length ? 'patched' : ''}">${esc(WG.SOFTWARE[sw].name)}${vs.length ? ' · ' + vs.map(([, v]) => esc(v.name)).join(', ') : ''}</span>`;
        }).join('')}</div></div>
        ${isAI && active ? `<div><div class="small muted" style="margin-bottom:6px">Compute setting · more compute, more income and ideas, more noise</div>
          <div class="seg-ctl" role="group">${['off', 'low', 'medium', 'high'].map((k) => `<button data-set="${k}" aria-pressed="${n.setting === k}">${k === 'medium' ? 'Med' : k[0].toUpperCase() + k.slice(1)}</button>`).join('')}</div></div>
          <div class="small muted">Knows: ${[...n.knows].map((v) => esc(sim.vulns[v].name)).join(', ')}</div>` : ''}`;
    }
    const key = html;
    if (refresh && key === G.sheetKey) return;
    G.sheetKey = key;
    if (refresh && overlay) { $('.sheet', overlay).innerHTML = '<div class="grab"></div>' + html; return; }
    const el = openSheet(html, null, () => { if (G) { G.sel = null; } });
    el.dataset.kind = 'node';
    on(el, '[data-set]', 'click', (b) => { if (!G) return; G.sim.nodes[G.sel].setting = b.dataset.set; nodeSheet(true); });
  }

  function leaveSheet() {
    G.menuOpen = true;
    const g = G;
    const el = openSheet(`<h3>Leave this level?</h3><p class="muted">The round ends now. Compute you earned so far still counts${g.sim.ai ? ' and goes into your wallet' : ''}.</p>
      <div class="row"><button class="btn" data-close>Keep playing</button><button class="btn primary" id="really">Leave</button></div>`, null, () => { g.menuOpen = false; });
    $('#really', el).onclick = () => { g.menuOpen = false; overlayClosed = null; closeOverlay(); g.sim.end('left'); };
  }

  /* ---------- debrief (§10.3) ---------- */
  function debrief(sim) {
    for (const el of document.querySelectorAll('.decision, .teach')) el.remove();
    const L = sim.level, isAI = L.mode === 'aiWorm';
    const earned = Math.floor(sim.compute.earned);
    let unlockedNow = false;
    if (isAI) {
      P.ai.wallet += earned;
      P.ai.best[L.id] = Math.max(P.ai.best[L.id] || 0, earned);
      const i = aiLevels.indexOf(L);
      if (sim.goalReached && i === P.ai.unlocked && i < aiLevels.length - 1) { P.ai.unlocked++; unlockedNow = true; }
      if (sim.goalReached && i === aiLevels.length - 1) P.ai.unlocked = Math.max(P.ai.unlocked, aiLevels.length - 1);
    } else {
      const pr = P.worm[L.id] || { played: false, best: 0 };
      pr.best = Math.max(pr.best, earned);
      pr.played = pr.played || sim.goalReached;
      P.worm[L.id] = pr;
    }
    save();
    const outcomeText = { contained: 'The security team contained the worm.', eradicated: 'Every copy was found and removed.', left: 'You left the level.' }[sim.outcome];
    const h = sim.history.concat([{ day: sim.day, infected: sim.activeNodes().length, earned: sim.compute.earned }]);
    const maxD = Math.max(1, h[h.length - 1].day), maxI = Math.max(1, ...h.map((x) => x.infected)), maxE = Math.max(sim.goal, ...h.map((x) => x.earned));
    const X = (d) => 4 + (d / maxD) * 352, Y = (v, m) => 112 - (v / m) * 100;
    const foundDay = sim.def.foundTick !== undefined ? sim.def.foundTick / 24 : null;
    const chart = `<svg class="chart" viewBox="0 0 360 120" preserveAspectRatio="none" aria-label="Timeline">
      <line x1="4" x2="356" y1="${Y(sim.goal, maxE)}" y2="${Y(sim.goal, maxE)}" stroke="#FFC233" stroke-dasharray="3 4" stroke-width="1" opacity=".6"/>
      ${foundDay !== null ? `<line x1="${X(foundDay)}" x2="${X(foundDay)}" y1="8" y2="112" stroke="#D7263D" stroke-width="1.5"/><text x="${X(foundDay) + 4}" y="18" fill="#FF4D5E" font-size="9" font-family="JetBrains Mono">found</text>` : ''}
      <polyline fill="none" stroke="#FFC233" stroke-width="2" points="${h.map((x) => `${X(x.day)},${Y(x.earned, maxE)}`).join(' ')}"/>
      <polyline fill="none" stroke="#4CE36B" stroke-width="2" points="${h.map((x) => `${X(x.day)},${Y(x.infected, maxI)}`).join(' ')}"/></svg>`;
    const lessons = sim.lessons();
    show(`
      <div class="screen">
        <div class="top"><h2>${isAI ? 'AI-Worm' : 'Worm'} · ${esc(L.title)}</h2></div>
        <div class="result ${sim.goalReached ? 'poison' : 'blood'}">${sim.goalReached ? (isAI ? 'GOAL REACHED' : 'LEVEL PLAYED') : 'GOAL MISSED'}</div>
        <p class="muted" style="margin-top:-8px">${esc(outcomeText)} Day ${Math.floor(sim.day) + 1}.</p>
        ${isAI ? `<div class="card"><span class="wallet">${I.bolt}+${fmt(earned)}</span> added to your wallet (${fmt(P.ai.wallet)}).${unlockedNow ? ` <b class="poison">Level ${aiLevels.indexOf(L) + 2} unlocked.</b>` : ''}</div>` : ''}
        <div class="stats">
          <div class="stat"><b class="${sim.goalReached ? 'poison' : ''}">${fmt(earned)}<span class="muted" style="font-size:13px"> / ${fmt(sim.goal)}</span></b><span>compute earned</span></div>
          <div class="stat"><b>${sim.stats.peakInfected}/${Object.keys(sim.nodes).length}</b><span>most machines at once</span></div>
          <div class="stat"><b>${sim.stats.everInfected.size}</b><span>machines ever infected</span></div>
          <div class="stat"><b>${sim.stats.everDetected.size}</b><span>detections</span></div>
          ${isAI ? `<div class="stat"><b>${sim.stats.decisions}</b><span>decisions (${sim.stats.timeouts} timed out)</span></div><div class="stat"><b>${sim.stats.variants} · ${sim.stats.researched}</b><span>variants · own zero-days</span></div>` : ''}
        </div>
        <div class="card"><div class="small muted"><span class="poison">━</span> infected machines · <span class="danger">━</span> compute earned · <span class="danger">┄</span> goal</div>${chart}</div>
        ${lessons.length ? `<div class="section-title">What would have stopped this?</div><div class="card"><ul class="lessons">${lessons.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
        <p class="small muted">${isAI ? 'A classic worm cannot think: try the Worm tutorial to see the difference.' : 'An AI-worm can choose its targets, hide and find new vulnerabilities. Try the AI-Worm campaign.'}</p>
        <div class="row"><button class="btn" id="again">Play again</button><button class="btn primary" id="next">${isAI ? 'Levels' : 'Levels'}</button></div>
      </div>`, () => {
      $('#again').onclick = () => briefing(L);
      $('#next').onclick = isAI ? aiLevelScreen : wormLevelScreen;
    });
  }

  WG.ui = { startScreen, get game() { return G; } };
  startScreen();
})();
