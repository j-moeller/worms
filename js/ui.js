/* Screens & rendering. Landscape only. Depends on data.js, sim.js and graph.js. */
(function () {
  'use strict';
  const WG = window.WG, T = WG.TUN;
  const app = document.getElementById('app');
  const SVGNS = 'http://www.w3.org/2000/svg';
  const $ = (sel, el = document) => el.querySelector(sel);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (x) => (x >= 10000 ? (x / 1000).toFixed(1) + 'k' : Math.floor(x).toLocaleString('en-US'));
  const fmt1 = (x) => (x >= 100 ? Math.round(x).toString() : x.toFixed(1).replace(/\.0$/, ''));
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function on(el, sel, ev, fn) { el.addEventListener(ev, (e) => { const t = e.target.closest(sel); if (t && el.contains(t)) fn(t, e); }); }

  /* ---------- icons (inline SVG, no emoji) ---------- */
  const I = {
    menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
    exit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 4H5v16h5M14 8l4 4-4 4M18 12H9"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    bolt: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M13 2L4 14h7l-1 8 9-12h-7z"/></svg>',
    lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" width="18" height="18"><path d="M5 12l5 5L20 7"/></svg>',
    brain: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" width="18" height="18"><path d="M9 4a3 3 0 00-3 3 3 3 0 00-2 5 3 3 0 002 5 3 3 0 006 1V5a3 3 0 00-3-1zM15 4a3 3 0 013 3 3 3 0 012 5 3 3 0 01-2 5 3 3 0 01-6 1"/></svg>',
    cls_attack: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="6.5"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/></svg>',
    cls_stealth: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3l18 18M10.6 10.6a2 2 0 002.8 2.8M9.9 5.2A9.5 9.5 0 0112 5c5 0 9 4.5 10 7-.4 1-1.2 2.3-2.4 3.5M6.2 6.3C4.1 7.6 2.6 9.6 2 12c1 2.5 5 7 10 7 1.7 0 3.3-.5 4.7-1.3"/></svg>',
    cls_recon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M20 20l-4.8-4.8"/></svg>',
    cls_coord: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="5.5" cy="6" r="2.5"/><circle cx="18.5" cy="6" r="2.5"/><circle cx="12" cy="18.5" r="2.5"/><path d="M8 6h8M7 8.2l3.8 8M17 8.2l-3.8 8"/></svg>',
    rotate: '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><rect x="20" y="6" width="24" height="40" rx="4"/><path d="M8 40a24 24 0 0040 16M48 56l1-7-7-1"/></svg>',
  };
  const boltIco = (cls = 'poison') => `<span class="ico ${cls}">${I.bolt}</span>`;

  /* small SVG glyphs for the rising icons, drawn in a 20 × 20 box centred on 0,0 */
  const GLYPH = {
    infect: { bg: '#D7263D', fg: '#fff', d: '<path d="M0-6v12M-6 0h12" stroke-width="2.6"/>' },
    detect: { bg: '#FFC233', fg: '#0A0B0D', d: '<path d="M0-6v6" stroke-width="2.8"/><circle cx="0" cy="5" r="1.6" fill="#0A0B0D" stroke="none"/>' },
    isolate: { bg: '#4FC3F7', fg: '#0A0B0D', d: '<rect x="-5" y="-1" width="10" height="7" rx="1.5"/><path d="M-3-1v-2.5a3 3 0 016 0V-1"/>' },
    clean: { bg: '#4FC3F7', fg: '#0A0B0D', d: '<path d="M-5 0l3.5 3.5L5.5-4" stroke-width="2.4"/>' },
    patch: { bg: '#4FC3F7', fg: '#0A0B0D', d: '<path d="M0-6l6 2.5v3.5c0 3.5-2.6 5.6-6 6.5-3.4-.9-6-3-6-6.5v-3.5z"/>' },
    board: { bg: '#4FC3F7', fg: '#0A0B0D', d: '<path d="M0 6V-1M-4.5-5.5a6.5 6.5 0 000 9M4.5-5.5a6.5 6.5 0 010 9"/><circle cx="0" cy="-1" r="1.6" fill="#0A0B0D" stroke="none"/>' },
    recode: { bg: '#4CE36B', fg: '#0A0B0D', d: '<path d="M5-2.5A5.5 5.5 0 00-5-1M-5 2.5A5.5 5.5 0 005 1M5-6v4h-4M-5 6V2h4"/>' },
    learn: { bg: '#4CE36B', fg: '#0A0B0D', d: '<path d="M-3 3.5h6M-2 6h4M0-6.5a4.5 4.5 0 00-2.8 8V3h5.6V1.5A4.5 4.5 0 000-6.5z"/>' },
    hush: { bg: '#4CE36B', fg: '#0A0B0D', d: '<path d="M0-6v11M-4 1l4 4 4-4" stroke-width="2.4"/>' },
    notice: { bg: '#FFC233', fg: '#0A0B0D', d: '<path d="M-6.5 0C-4.6-3.4-2.4-4.6 0-4.6S4.6-3.4 6.5 0C4.6 3.4 2.4 4.6 0 4.6S-4.6 3.4-6.5 0z"/><circle r="1.8" fill="#0A0B0D" stroke="none"/>' },
    fail: { bg: '#3A3F48', fg: '#E8E6E3', d: '<path d="M-3.6-3.6l7.2 7.2M3.6-3.6l-7.2 7.2" stroke-width="2.4"/>' },
  };

  /* ---------- progress ----------
   * For now nothing survives a reload: progress lives in memory only, and anything an
   * earlier version saved is wiped when the page loads. */
  const KEY = 'wormlab.progress.v1';
  const fresh = () => ({ worm: {}, ai: { unlocked: 0, wallet: 0, skills: [], best: {}, loadout: null }, cards: [] });
  let P = fresh();
  try { localStorage.removeItem(KEY); } catch (e) { /* storage unavailable */ }
  // skills: the four start skills are owned from the beginning; bought ones join them. The loadout is what the worm carries.
  const owns = (id) => WG.START_SKILLS.includes(id) || P.ai.skills.includes(id);
  const loadout = () => (P.ai.loadout || [...WG.START_SKILLS, ...P.ai.skills]).filter(owns);
  const CLASS_ORDER = ['attack', 'stealth', 'recon', 'coord'];
  const clsIco = (c) => `<span class="ico cls-ico">${I['cls_' + c]}</span>`;
  // what carrying k skills does to the worm (same formula as the engine)
  function loadEffect(k) {
    const extra = k - T.loadBase;
    const noise = Math.max(0.6, 1 + T.loadNoisePer * extra), rel = Math.min(1.15, Math.max(0.4, 1 - T.loadRelPer * extra));
    const pct = (x) => (x >= 0 ? '+' : '−') + Math.abs(Math.round(x * 100)) + ' %';
    return { noise, rel, text: extra === 0 ? 'standard weight' : `suspicion ${pct(noise - 1)} · replication ${pct(rel - 1)}`, heavy: extra > 0 };
  }
  const save = () => {}; // in memory only (see above)
  const wormLevels = WG.LEVELS.filter((l) => l.mode === 'worm');
  const aiLevels = WG.LEVELS.filter((l) => l.mode === 'aiWorm');

  /* ---------- landscape only ---------- */
  function tryLockLandscape() {
    try { if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {}); } catch (e) { /* not supported */ }
  }
  document.addEventListener('pointerdown', tryLockLandscape, { once: true });

  /* ---------- screen plumbing ---------- */
  let cleanup = null;
  function show(html, bind) {
    if (cleanup) { cleanup(); cleanup = null; }
    closeDrawer(true);
    app.innerHTML = html;
    app.scrollTop = 0;
    if (bind) cleanup = bind() || null;
  }
  /* Drawers slide in from the right (menus, shop, confirmations). */
  let drawer = null, drawerClosed = null;
  function openDrawer(html, bind, onClose) {
    closeDrawer(true);
    drawerClosed = onClose || null;
    drawer = document.createElement('div');
    drawer.className = 'scrim';
    drawer.innerHTML = `<aside class="drawer" role="dialog" aria-modal="true">${html}</aside>`;
    drawer.addEventListener('click', (e) => { if (e.target === drawer) closeDrawer(); });
    document.body.appendChild(drawer);
    on(drawer, '[data-close]', 'click', () => closeDrawer());
    if (bind) bind(drawer);
    return drawer;
  }
  function closeDrawer(silent) {
    if (!drawer) return;
    drawer.remove(); drawer = null;
    const f = drawerClosed; drawerClosed = null;
    if (f && !silent) f();
  }
  const drawerHead = (title, extra = '') => `<div class="dhead"><h2>${title}</h2>${extra}<button class="icon-btn" data-close aria-label="Close">${I.close}</button></div>`;

  /* ---------- start screen ---------- */
  const wormDeco = '<svg class="deco" viewBox="0 0 100 100" fill="none" stroke="#FF4D5E" stroke-width="2"><circle cx="50" cy="50" r="7" fill="#D7263D"/><circle cx="18" cy="30" r="5"/><circle cx="82" cy="26" r="5" fill="#D7263D"/><circle cx="78" cy="78" r="5"/><circle cx="24" cy="76" r="5" fill="#D7263D"/><path d="M50 50L18 30M50 50L82 26M50 50L78 78M50 50L24 76" opacity=".6"/></svg>';
  const aiDeco = '<svg class="deco" viewBox="0 0 100 100" fill="none" stroke="#4CE36B" stroke-width="2"><circle cx="50" cy="50" r="22"/><circle cx="50" cy="50" r="8" fill="#4CE36B"/><path d="M50 28V14M50 86V72M28 50H14M86 50H72M34 34l-9-9M66 66l9 9M66 34l9-9M34 66l-9 9"/></svg>';

  function startScreen() {
    const played = wormLevels.filter((l) => P.worm[l.id] && P.worm[l.id].played).length;
    show(`
      <div class="screen start">
        <div class="top"><div class="logo"><b>WORM</b><i>LAB</i></div>
          <p class="tagline">Infect a company network. Stay unnoticed. Learn how worms and AI-worms spread.</p>
          <button class="btn" id="skills">${clsIco('attack')} Skills</button>
          <button class="icon-btn" id="menu" aria-label="Menu">${I.menu}</button></div>
        <div class="panes">
          <button class="pane worm" id="go-worm">${wormDeco}<span class="tag">Tutorial</span>
            <h3>Worm</h3><p>Build it. Release it. Learn how networks work.</p>
            <span class="meta">${played}/${wormLevels.length} levels played · all open</span></button>
          <button class="pane ai" id="go-ai">${aiDeco}<span class="tag">Campaign</span>
            <h3>AI-Worm</h3><p>You are the LLM. Spend compute and decide for every copy.</p>
            <span class="meta">Level ${Math.min(P.ai.unlocked + 1, aiLevels.length)}/${aiLevels.length} · ${boltIco()} ${fmt(P.ai.wallet)} CU</span></button>
        </div>
      </div>`, () => {
      $('#go-worm').onclick = wormLevelScreen;
      $('#go-ai').onclick = aiLevelScreen;
      $('#skills').onclick = () => skillsScreen(startScreen);
      $('#menu').onclick = menuDrawer;
    });
  }

  // icon, short label (game header), long label (briefing, how to play)
  const LEGEND = [
    ['printer', 'Printer', 'Printer / IoT'],
    ['router', 'Router', 'Router'],
    ['laptop', 'Laptop', 'Laptop / PC'],
    ['server1', 'Server', 'Server (mail, web, VPN …)'],
    ['server3', 'Backend', 'Backend server: every ring doubles the compute'],
  ];
  function legendHtml(short) {
    return LEGEND.map(([k, s, l]) => `<span class="lg">${shapeIcon(k, 'grey')}${esc(short ? s : l)}</span>`).join('');
  }
  // what kind of machine this is, in words; servers by their rings
  function kindLabel(icon) {
    return { printer: 'Printer / IoT', router: 'Router', laptop: 'Laptop / PC', server1: 'Server · 1 ring', server2: 'Backend server · 2 rings', server3: 'Backend server · 3 rings' }[icon] || '';
  }
  function shapeIcon(icon, tone = 'grey', size = 22) {
    const sh = WG.shapeOf(icon);
    const r = sh.r + 1;
    return `<svg class="shape-ico ${tone}" width="${size}" height="${size}" viewBox="${(-r).toFixed(1)} ${(-r).toFixed(1)} ${(2 * r).toFixed(1)} ${(2 * r).toFixed(1)}" aria-hidden="true">
      <g transform="scale(${sh.scale})"><path class="b" d="${sh.sil}"/><path class="o" d="${sh.line}"/><path class="dt" d="${sh.detail}"/></g></svg>`;
  }

  function menuDrawer() {
    let resetArmed = false;
    const page = (title, body) => openDrawer(drawerHead(title) + `<div class="dbody">${body}</div>`);
    openDrawer(drawerHead('Menu') + `<div class="dbody">
      <div class="menu-list">
        <button class="btn" data-p="modes">The two modes</button>
        <button class="btn" data-p="how">How to play</button>
        <button class="btn" data-p="about">About &amp; research</button>
        <button class="btn" data-p="credits">Credits</button>
        <button class="btn ghost" id="reset">Reset progress</button>
      </div>
      <p class="small muted">Prototype. Everything here is fictional and simplified: no real exploits, no real companies.</p></div>`, (el) => {
      on(el, '[data-p]', 'click', (b) => {
        const p = b.dataset.p;
        if (p === 'modes') page('The two modes', `
          <p><b class="blood">Worm.</b> A classic computer worm copies itself from machine to machine without anyone's help. It is built before release and never changes: it can only use the exploits you gave it, and it spreads blindly.</p>
          <p><b class="poison">AI-Worm.</b> An AI-worm carries a language model. Every copy can think: look around, choose targets, hide, even find new vulnerabilities. In this mode you play that model, and thinking needs compute.</p>`);
        if (p === 'how') page('How to play', `
          <div class="legend-block">${legendHtml()}</div>
          <p>Grey machines are clean; <b class="blood">coloured</b> machines run your worm. The <b>fill</b> of a machine shows how much of its compute your worm uses. The <b>ring</b> around a machine is its suspicion: <span class="poison">green</span>, <span class="danger">yellow</span>, <span class="blood">red</span>. It is the chance that the defenders notice something at their daily check of that machine. Computing adds a base that follows the compute in use; network activity (exploits, recon, board traffic, mail) adds more, which fades over time. Once they have found you, they watch all network traffic and activity no longer fades. A notice (<span class="danger">eye</span>) moves the detection bar; a machine noticed twice in a few days is detected. A quiet worm is never noticed.</p>
          <p>Top left: <b>${boltIco()} compute</b> connected right now, and your progress towards the level's goal. Bottom: the defenders' <b>detection</b> level. Once they have found you, the bar shows how close they are to containing you. Tap it for details.</p>
          <p><b>Network segments</b> are the dashed boxes; routers sit between them. <b>Holes:</b> every vulnerability your worm knows has its own colour. A small dot on a clean machine means your worm could get in there with it; a hollow dot means the defenders have patched it. The legend at the top counts the machines still open. In AI-worm mode a copy only uses the holes it knows itself; message boards share them between copies once a day.</p>
          <p>Tap a machine to open its menu on the right. <b>AI-worm:</b> set each copy's compute there (None, Low, Medium, High).</p>
          <p><b class="idea">Prompts.</b> A copy that is waiting for you shows a bubble. Tap it and pick any skill your worm carries: it happens right away. Then the copy recharges: it gathers the skill's cost in compute (strong machines and high settings are faster) before its next prompt; then the bubble comes back. Big skills, long recharge. The machine's menu shows how far it is.</p>
          <p><b>Skills</b> come in four classes: attack, stealth, reconnaissance and coordination. Pick what your worm carries under <b>Skills</b> on the start screen. Every skill beyond four makes it heavier: it raises suspicion sooner and copies itself less reliably.</p>
          <p><b class="cap-text">Green packets</b> are copies sharing compute with their message board: the busier the line, the more compute behind it. Once they find you, the defenders' firewall stops traffic between segments (<b class="ice">blue</b>); <b>Exploit firewall</b> punches a hole.</p>`);
        if (p === 'about') page('About &amp; research', `<p>This game is an educational project. Links to the institute and its research papers will appear here.</p><p class="muted mono small">&lt;institute URL&gt; · &lt;paper links&gt; (TBD)</p>`);
        if (p === 'credits') page('Credits', `<p>Game design &amp; prototype: the project team.</p><p class="muted small">Fonts: Inter and JetBrains Mono (SIL Open Font License). Icons: drawn for this game.</p>`);
      });
      $('#reset', el).onclick = (e) => {
        if (!resetArmed) { resetArmed = true; e.target.textContent = 'Tap again to erase all progress'; e.target.classList.add('primary'); return; }
        P = fresh(); save(); closeDrawer(true); startScreen();
      };
    });
  }

  /* ---------- level selection ---------- */
  function wormLevelScreen() {
    show(`
      <div class="screen">
        <div class="top"><button class="icon-btn" id="back" aria-label="Back">${I.back}</button><h2 class="blood">Worm · Tutorial</h2>
          <p class="muted small grow">All levels are open. A level counts as played once you reach its compute goal.</p></div>
        <div class="level-grid">${wormLevels.map((l) => {
          const pr = P.worm[l.id];
          return `<button class="level ${pr && pr.played ? 'played' : ''}" data-id="${l.id}">
            <span class="num">${pr && pr.played ? I.check : String(l.index).padStart(2, '0')}</span>
            <h3>${esc(l.title)}</h3><p>${esc(WG.SCENARIOS[l.scenario].name)}</p>
            <span class="badge">${pr ? fmt(pr.best) + ' / ' : 'goal '}${fmt(l.goal)} CU</span></button>`;
        }).join('')}
          <div class="level locked" aria-disabled="true"><span class="num">${I.lock}</span><h3>More levels</h3><p>in design</p></div>
        </div>
      </div>`, () => {
      $('#back').onclick = startScreen;
      on(app, '.level[data-id]', 'click', (b) => briefing(WG.LEVELS.find((l) => l.id === b.dataset.id)));
    });
  }

  function aiLevelScreen() {
    show(`
      <div class="screen">
        <div class="top"><button class="icon-btn" id="back" aria-label="Back">${I.back}</button><h2 class="poison">AI-Worm</h2>
          <p class="muted small grow">Reach a level's compute goal to unlock the next. Everything you earn goes into your wallet.</p>
          <span class="wallet" title="Compute in your wallet">${I.bolt}${fmt(P.ai.wallet)}</span>
          <button class="btn" id="shop">${clsIco('attack')} Skills</button></div>
        <div class="level-path">${aiLevels.map((l, i) => {
          const locked = i > P.ai.unlocked, done = i < P.ai.unlocked, best = P.ai.best[l.id];
          return `<button class="level ${done ? 'played' : ''} ${locked ? 'locked' : ''} ${i === P.ai.unlocked ? 'next' : ''}" data-id="${l.id}" ${locked ? 'aria-disabled="true"' : ''}>
            <span class="num">${locked ? I.lock : done ? I.check : l.index}</span>
            <h3>${esc(l.title)}</h3><p>${esc(WG.SCENARIOS[l.scenario].name)}</p>
            <span class="badge">${locked ? `earn ${fmt(aiLevels[i - 1].goal)} CU in level ${i}` : (best ? 'best ' + fmt(best) + ' / ' : 'goal ') + fmt(l.goal) + ' CU'}</span></button>`;
        }).join('<span class="path-line" aria-hidden="true"></span>')}</div>
      </div>`, () => {
      $('#back').onclick = startScreen;
      $('#shop').onclick = () => skillsScreen(aiLevelScreen);
      on(app, '.level[data-id]', 'click', (b) => {
        const i = aiLevels.findIndex((l) => l.id === b.dataset.id);
        if (i <= P.ai.unlocked) briefing(aiLevels[i]);
      });
    });
  }

  /* ---------- skills: buy them, pick what the AI-worm carries ---------- */
  function skillsScreen(back) {
    const render = () => {
      const carried = new Set(loadout());
      const eff = loadEffect(carried.size);
      const spreads = ['exploit', 'prompt', 'autonomous'].some((x) => carried.has(x));
      return `
      <div class="screen skills-screen">
        <div class="top"><button class="icon-btn" id="back" aria-label="Back">${I.back}</button><h2>Skills</h2>
          <p class="muted small grow">What your AI-worm carries into a level. In the game, every prompt can use any carried skill.</p>
          <span class="wallet" title="Compute in your wallet">${I.bolt}${fmt(P.ai.wallet)}</span></div>
        <div class="loadbar ${eff.heavy ? 'heavy' : ''}">
          <b>Carrying ${carried.size} skill${carried.size === 1 ? '' : 's'}</b><span>${eff.text}</span>
          <span class="muted small grow">Every skill beyond ${T.loadBase} makes the worm heavier: louder, and less reliable at copying itself.</span>
          ${spreads ? '' : '<span class="danger small">No attack skill that spreads: your copies cannot replicate.</span>'}
        </div>
        <div class="skill-cols">${CLASS_ORDER.map((c) => `
          <section class="skill-col"><h3>${clsIco(c)}${esc(WG.SKILL_CLASSES[c].name)}</h3><p class="muted small">${esc(WG.SKILL_CLASSES[c].info)}</p>
            ${Object.entries(WG.SKILLS).filter(([, x]) => x.cls === c).map(([id, x]) => {
              const own = owns(id), on = carried.has(id);
              return `<div class="skill ${on ? 'on' : ''} ${own ? '' : 'buy'}">
                <div class="sk-head"><h4>${esc(x.name)}</h4><span class="cost">${x.cost ? `${I.bolt}${x.cost} CU` : x.kind === 'tool' ? 'kit' : 'passive'}</span></div>
                <p>${esc(x.info)}</p>
                ${own ? `<button class="btn toggle" data-carry="${id}" aria-pressed="${on}">${on ? 'Carried' : 'Carry'}</button>`
                  : `<button class="btn" data-buy="${id}" ${P.ai.wallet < x.price ? 'disabled' : ''}>Buy · <span class="price">${fmt(x.price)}</span></button>`}
              </div>`;
            }).join('')}
          </section>`).join('')}
        </div>
      </div>`;
    };
    const keepScroll = () => { const g = $('.skill-cols'); const y = g ? g.scrollTop : 0; app.innerHTML = render(); bind(); const g2 = $('.skill-cols'); if (g2) g2.scrollTop = y; };
    const bind = () => { $('#back').onclick = back; };
    show(render(), () => {
      bind();
      on(app, '[data-carry]', 'click', (b) => {
        const id = b.dataset.carry, cur = new Set(loadout());
        cur.has(id) ? cur.delete(id) : cur.add(id);
        P.ai.loadout = [...cur]; save(); keepScroll();
      });
      on(app, '[data-buy]', 'click', (b) => {
        const id = b.dataset.buy, x = WG.SKILLS[id];
        if (P.ai.wallet < x.price || owns(id)) return;
        P.ai.wallet -= x.price; P.ai.skills.push(id);
        P.ai.loadout = [...loadout(), id]; // a bought skill is carried right away
        save(); keepScroll();
      });
    });
  }

  /* ---------- briefing + worm build ---------- */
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
      return `<div class="opt"><h4>${clsTag('attack')}${esc(x.name)} <span class="muted small mono">${x.origin === 'nDay' ? 'n-day · 1' : 'zero-day · 4'}</span></h4>
        <p>${esc(WG.SOFTWARE[x.software].name)} · ${x.vector}${x.origin === 'nDay' ? ' · public, patched on most machines' : ''}</p>
        <button class="btn toggle" data-ex="${id}" aria-pressed="${build.exploits.has(id)}">${build.exploits.has(id) ? 'Added' : 'Add'}</button></div>`;
    };
    const clsTag = (c) => `<span class="cls-tag" title="${WG.SKILL_CLASSES[c].name}">${clsIco(c)}</span>`;
    const stepper = (key, label, info, c) => `<div class="opt"><h4>${clsTag(c)}${label}</h4><p>${info}</p>
      <div class="stepper"><button data-dec="${key}" aria-label="Less ${label}">−</button><span>${build[key]}</span><button data-inc="${key}" aria-label="More ${label}">+</button></div></div>`;
    const buildHtml = () => `
      <div class="section-title">Build your worm <span class="budget ${cost() > opts.budget ? 'blood' : ''}">${cost()} / ${opts.budget} points</span></div>
      ${[...opts.zeroDays, ...opts.nDays].map(exploitOpt).join('')}
      ${stepper('aggression', 'Aggression', 'More attempts per day, more noise.', 'attack')}
      ${stepper('stealth', 'Stealth', 'Less noise, a little slower.', 'stealth')}
      <div class="opt"><h4>${clsTag('stealth')}Persistence <span class="muted small mono">2</span></h4><p>Survives the reboot after a patch.</p>
        <button class="btn toggle" data-tog="persistence" aria-pressed="${build.persistence}">${build.persistence ? 'Added' : 'Add'}</button></div>
      ${opts.roles.map((r) => `<div class="opt"><h4>${clsTag('attack')}Credential module <span class="muted small mono">2</span></h4><p>On the AD server: steal domain logins and use them on clients.</p>
        <button class="btn toggle" data-role="${r}" aria-pressed="${build.roles.has(r)}">${build.roles.has(r) ? 'Added' : 'Add'}</button></div>`).join('')}
      <p class="small muted">Once released, the build is locked. A worm cannot change its mind, and it has no reconnaissance: it spreads blindly.</p>`;
    const aiSide = () => {
      const lo = loadout();
      const eff = loadEffect(lo.length);
      const needsPrompt = v.vector === 'prompt' && !lo.includes('prompt');
      return `<div class="section-title">Your worm carries ${lo.length} skill${lo.length === 1 ? '' : 's'} <span class="budget ${eff.heavy ? 'danger' : ''}">${eff.text}</span></div>
        <div class="carry-list">${CLASS_ORDER.map((c) => {
          const ids = lo.filter((id) => WG.SKILLS[id].cls === c);
          return `<div class="carry-row">${clsIco(c)}<b>${esc(WG.SKILL_CLASSES[c].name)}</b><span>${ids.length ? ids.map((id) => esc(WG.SKILLS[id].name)).join(', ') : '<span class="muted">none</span>'}</span></div>`;
        }).join('')}</div>
        ${needsPrompt ? `<div class="card warn"><b class="danger">Tip:</b> ${esc(v.name)} is a prompt injection. Without the skill <b>Self-replicating prompt</b> your copies cannot use it.</div>` : ''}
        ${level.firewallTip && !lo.includes('fwHole') ? '<div class="card warn"><b class="danger">Tip:</b> Once they find you, the defenders here block board traffic between network segments. The skill <b>Exploit firewall</b> punches a hole.</div>' : ''}
        <button class="btn" id="shop">${clsIco('attack')} Edit skills · ${boltIco()} ${fmt(P.ai.wallet)}</button>
        <div class="section-title">Network</div>
        <div class="legend-block">${legendHtml()}</div>`;
    };
    const render = () => `
      <div class="screen briefing">
        <div class="top"><button class="icon-btn" id="back" aria-label="Back">${I.back}</button><h2>${isWorm ? 'Worm' : 'AI-Worm'} · Level ${level.index} · ${esc(level.title)}</h2></div>
        <div class="cols">
          <div class="col">
            <p class="teaches">${esc(level.teaches)}</p>
            <div class="card zd"><div class="k">ZERO-DAY DISCOVERED</div><h3>${esc(v.name)}</h3>
              <dl class="kv"><dt>Affects</dt><dd>${esc(WG.SOFTWARE[v.software].name)}</dd><dt>Vector</dt><dd>${v.vector === 'prompt' ? 'self-replicating prompt (via mail)' : 'remote exploit over ' + WG.SOFTWARE[v.software].channel}</dd>
              <dt>Reliability</dt><dd>${Math.round(v.rel * 100)} %</dd></dl></div>
            <dl class="kv card"><dt>Network</dt><dd>${esc(scn.name)} · ${scn.nodes.length} devices</dd><dt>Patient zero</dt><dd class="mono">${entry.id} (${esc(WG.NODE_TYPES[entry.type].name)})</dd>
              <dt>Goal</dt><dd class="mono">${boltIco()} ${fmt(level.goal)} CU</dd></dl>
            <button class="infect" id="go" ${isWorm && cost() > opts.budget ? 'disabled' : ''}>INFECT</button>
          </div>
          <div class="col scroll">${isWorm ? buildHtml() : aiSide()}</div>
        </div>
      </div>`;
    const bind = () => {
      $('#back').onclick = isWorm ? wormLevelScreen : aiLevelScreen;
      const s = $('#shop'); if (s) s.onclick = () => skillsScreen(() => briefing(level));
      $('#go').onclick = () => {
        if (isWorm && cost() > opts.budget) return;
        tryLockLandscape();
        startGame(level, isWorm ? { build: { exploits: [...build.exploits], aggression: build.aggression, stealth: build.stealth, persistence: build.persistence, roles: [...build.roles] } } : { skills: loadout() });
      };
    };
    const rerender = () => { const sc = $('.col.scroll'); const y = sc ? sc.scrollTop : 0; app.innerHTML = render(); bind(); const sc2 = $('.col.scroll'); if (sc2) sc2.scrollTop = y; };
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

  /* =====================================================================
   * Game screen: network graph, compute top left, detection bar at the
   * bottom, node menu and LLM prompts in a panel on the right.
   * ===================================================================== */
  let G = null;

  // suspicion colour: green → yellow → red
  function heatColor(p) {
    const lerp = (a, b, t) => Math.round(a + (b - a) * t);
    const mix = (c1, c2, t) => `rgb(${lerp(c1[0], c2[0], t)},${lerp(c1[1], c2[1], t)},${lerp(c1[2], c2[2], t)})`;
    const g = [76, 227, 107], y = [255, 194, 51], r = [255, 77, 94];
    return p <= 50 ? mix(g, y, p / 50) : mix(y, r, (p - 50) / 50);
  }
  const ARC_GAP = 7;

  function graphSvg(sim, graph) {
    const clips = WG.ICON_KEYS.map((k) => `<clipPath id="clip-${k}"><path d="${WG.shapeOf(k).sil}"/></clipPath>`).join('');
    const edges = graph.edges.map((e, i) => {
      const a = graph.byId[e.a], b = graph.byId[e.b];
      return `<line class="edge ${e.type}" data-edge="${i}" x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}"/>`;
    }).join('');
    // network segments: dashed rounded boxes, the name on the top border
    const segs = graph.boxes.map((b) => `<g class="seg" data-seg="${b.seg}"><rect class="seg-box" x="${b.x.toFixed(1)}" y="${b.y.toFixed(1)}" width="${b.w.toFixed(1)}" height="${b.h.toFixed(1)}" rx="16"/>
      <rect class="seg-tab" x="${(b.x + 12).toFixed(1)}" y="${(b.y - 7).toFixed(1)}" width="${b.lw.toFixed(1)}" height="14" rx="4"/>
      <text class="seg-label" x="${(b.x + 18).toFixed(1)}" y="${(b.y + 4).toFixed(1)}">${esc(b.name)}</text></g>`).join('');
    const nodes = graph.nodes.map((gn) => {
      const sh = WG.shapeOf(gn.icon);
      const R = sh.r + ARC_GAP;
      const C = 2 * Math.PI * R;
      return `<g class="nd clean" data-node="${gn.id}" transform="translate(${gn.x.toFixed(1)} ${gn.y.toFixed(1)})" role="button" tabindex="0" aria-label="${gn.id}">
        <circle class="hit" r="${(R + 10).toFixed(1)}"/>
        <circle class="sel-ring" r="${(R + 5).toFixed(1)}"/>
        <circle class="arc-track" r="${R.toFixed(1)}"/>
        <circle class="arc" r="${R.toFixed(1)}" transform="rotate(-90)" stroke-dasharray="0 ${C.toFixed(1)}" data-c="${C.toFixed(1)}"/>
        <g class="icon" transform="scale(${sh.scale})">
          <path class="body" d="${sh.sil}"/>
          <rect class="fill" clip-path="url(#clip-${gn.icon})" x="${-sh.ext}" y="${sh.bottom}" width="${2 * sh.ext}" height="0" data-top="${sh.top}" data-bottom="${sh.bottom}"/>
          <path class="outline" d="${sh.line}"/>
          <path class="detail" d="${sh.detail}"/>
        </g>
        <circle class="fog-ring" r="15"/>
        <text class="unknown-mark" y="5">?</text>
        <g class="cves"></g>
        <text class="nlabel" x="${gn.label.dx.toFixed(1)}" y="${gn.label.dy.toFixed(1)}" text-anchor="${gn.label.anchor}">${esc(gn.id)}</text>
        <g class="badge wat" transform="translate(${(sh.r * 0.85).toFixed(1)} ${(-sh.r * 0.85).toFixed(1)})"><circle r="7"/><path d="M-4 0C-2.8-2.1-1.5-2.8 0-2.8S2.8-2.1 4 0C2.8 2.1 1.5 2.8 0 2.8S-2.8 2.1-4 0z"/></g>
        <g class="badge det" transform="translate(${(sh.r * 0.85).toFixed(1)} ${(-sh.r * 0.85).toFixed(1)})"><circle r="7"/><path d="M0-3.5v3.6M0 2.6v.4"/></g>
        <g class="badge brd" transform="translate(${(-sh.r * 0.85).toFixed(1)} ${(-sh.r * 0.85).toFixed(1)})"><circle r="7"/><path d="M0 4V0M-2.8-3.2a4 4 0 000 5.4M2.8-3.2a4 4 0 010 5.4"/></g>
        ${gn.isRouter ? `<g class="badge fwb" transform="translate(${(-sh.r * 0.95).toFixed(1)} ${(sh.r * 0.8).toFixed(1)})"><circle r="9"/><path d="M0-5.6l4.4 1.7v2.9c0 2.9-1.9 4.8-4.4 5.9-2.5-1.1-4.4-3-4.4-5.9v-2.9z"/></g>` : ''}
      </g>`;
    }).join('');
    return `<svg id="graph" class="graph" viewBox="0 0 ${graph.W} ${graph.H}" preserveAspectRatio="xMidYMid meet" aria-label="Network graph">
      <defs>${clips}</defs><g class="segs">${segs}</g><g class="edges">${edges}</g><g id="comm"></g><g class="nodes">${nodes}</g><g id="bubbles"></g><g id="pops"></g></svg>`;
  }

  function startGame(level, opts) {
    const sim = new WG.Sim(level, opts);
    sim.seenCards = new Set(P.cards); // each teaching card shows once ever
    const isAI = level.mode === 'aiWorm';
    G = { sim, graph: null, isAI, pan: 0, aspect: 0, speed: isAI ? 1 : 2, panel: null, panelKey: '', panelAt: 0, pointerInPanel: false, teachOpen: false, menuOpen: false,
      prev: {}, bank: {}, nextEarn: {}, lastEarned: 0, raf: 0, last: 0, acc: 0, bubbles: {}, promptOpts: [], packets: [], paths: {}, commAcc: {}, goalShown: false, cveIdx: {}, cveKey: '' };
    for (const n of Object.values(sim.nodes)) G.prev[n.id] = snap(sim, n);
    for (const v of sim.malware.exploits) cveColor(v);
    show(`
      <div class="game ${isAI ? 'ai' : 'worm'}" id="game">
        <header class="hud">
          <div class="compute" title="Compute connected right now (CU per day)">
            <span class="ico poison">${I.bolt}</span><b id="rate">0</b>
            <div class="goal" id="goal"><div class="track"><i id="goal-fill"></i></div><span id="goal-txt"></span></div>
          </div>
          <div class="legend"><span class="types">${legendHtml(true)}</span><span class="cve-legend" id="cves" aria-label="Holes the worm knows: machines still open"></span></div>
          <div class="ctrl">
            <span class="day" id="day">Day 1</span>
            <button class="icon-btn" id="leave" aria-label="Leave level">${I.exit}</button>
          </div>
        </header>
        <main class="stage">
          <div class="graph-wrap" id="graph-wrap"></div>
          <aside class="panel" id="panel" aria-live="polite" hidden></aside>
        </main>
        <footer class="detect" id="detect" role="button" tabindex="0" aria-label="Defenders: details">
          <span class="lbl" id="det-lbl">Detection</span>
          <span class="state-chip s0" id="det-state">Unknown</span>
          <div class="track"><i id="det-fill"></i></div>
          <span class="pct" id="det-pct">0 %</span>
        </footer>
      </div>`, () => {
      mountGraph();
      const svg = $('#graph-wrap');
      on(svg, '[data-node]', 'click', (g) => openPanel({ mode: 'node', id: g.dataset.node }));
      on(svg, '[data-bubble]', 'click', (b) => openPanel({ mode: 'prompt', id: b.dataset.bubble }));
      svg.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        const b = e.target.closest('[data-bubble]'), g = e.target.closest('[data-node]');
        if (b) { e.preventDefault(); openPanel({ mode: 'prompt', id: b.dataset.bubble }); } else if (g) { e.preventDefault(); openPanel({ mode: 'node', id: g.dataset.node }); }
      });
      $('#leave').onclick = leaveDrawer;
      const det = $('#detect');
      det.onclick = () => openPanel({ mode: 'defense' });
      det.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPanel({ mode: 'defense' }); } };
      const panel = $('#panel');
      on(panel, '[data-pclose]', 'click', () => closePanel());
      on(panel, '[data-set]', 'click', (b) => { if (!G || !G.isAI) return; const n = G.sim.nodes[b.dataset.node]; if (n && G.sim.active(n)) n.setting = b.dataset.set; renderPanel(true); });
      on(panel, '[data-opt]', 'click', (b) => runSkill(+b.dataset.opt));
      on(panel, '[data-prompt]', 'click', (b) => openPanel({ mode: 'prompt', id: b.dataset.prompt }));
      panel.addEventListener('pointerdown', () => { if (G) G.pointerInPanel = true; });
      $('#game').addEventListener('click', (e) => {
        if (!G || !G.panel) return;
        if (e.target.closest('#panel, [data-node], [data-bubble], #detect, button')) return;
        closePanel();
      });
      const onEsc = (e) => { if (e.key === 'Escape' && G && G.panel && !drawer && !G.teachOpen) closePanel(); };
      document.addEventListener('keydown', onEsc);
      window.addEventListener('pointerup', onPointerUp);
      const vis = () => { if (G) G.last = performance.now(); }; // no catch-up burst after the tab was hidden
      document.addEventListener('visibilitychange', vis);
      let rt = 0;
      const resize = () => { clearTimeout(rt); rt = setTimeout(() => { if (G) mountGraph(); }, 150); };
      window.addEventListener('resize', resize);
      G.last = performance.now();
      G.raf = requestAnimationFrame(frame);
      return () => { if (G) cancelAnimationFrame(G.raf); document.removeEventListener('visibilitychange', vis); window.removeEventListener('pointerup', onPointerUp); window.removeEventListener('resize', resize); document.removeEventListener('keydown', onEsc); };
    });
  }
  /* Lay the graph out for the stage's shape: graph units ≈ pixels on big screens, and
   * never fewer units than the network needs, so machines do not overlap on phones. */
  function mountGraph() {
    const wrap = $('#graph-wrap');
    if (!wrap) return;
    const w = wrap.clientWidth, h = wrap.clientHeight;
    if (G.graph && (!w || !h || w < h)) return; // portrait: the rotate overlay is up; keep the old layout
    const aspect = w && h ? w / h : 1.8;
    if (G.graph && Math.abs(aspect - G.aspect) / G.aspect < 0.08) { applyPan(); return; }
    const count = G.sim.scn.nodes.length;
    const minH = count > 20 ? 500 : count > 12 ? 420 : 380;
    const H = Math.round(Math.min(560, Math.max(minH, h)));
    const W = Math.round(H * Math.min(3.2, Math.max(1.3, aspect)));
    G.graph = WG.buildGraph(G.sim.scn, { W, H });
    G.aspect = aspect;
    wrap.innerHTML = graphSvg(G.sim, G.graph);
    G.bubbles = {}; G.packets = []; G.paths = {};
    applyPan();
  }
  /* The panel covers the right side of the stage: slide the graph left so the machine in focus stays visible. */
  function applyPan() {
    const svg = $('#graph');
    if (!svg) return;
    const p = G.panel;
    const id = p && (p.mode === 'node' || p.mode === 'prompt') ? p.id : null;
    let pan = 0;
    if (id) {
      const wrap = $('#graph-wrap'), panel = $('#panel');
      const box = svg.getBoundingClientRect(), wb = wrap.getBoundingClientRect();
      const scale = Math.min(box.width / G.graph.W, box.height / G.graph.H);
      const offX = (box.width - G.graph.W * scale) / 2;
      const gn = G.graph.byId[id];
      const x = box.left - G.pan - wb.left + offX + gn.x * scale; // position without the current pan
      const right = wb.width - panel.offsetWidth - 16;
      const b = p.mode === 'prompt' && G.bubbles[id];
      const need = Math.max(x + 60 * scale, b ? x + (b.bx - gn.x + 30) * scale : 0);
      if (need > right) pan = Math.max(-panel.offsetWidth, right - need);
    }
    G.pan = pan;
    svg.style.transform = pan ? `translateX(${pan.toFixed(0)}px)` : '';
  }
  function onPointerUp() { if (G) setTimeout(() => { if (G) G.pointerInPanel = false; }, 0); }

  // The game runs at one fixed pace; it only pauses for teaching cards, the leave dialog and a hidden tab.
  function paused() { return !G || G.teachOpen || G.menuOpen || document.hidden; }

  function frame(now) {
    if (!G) return;
    const sim = G.sim;
    const dt = Math.min(250, now - G.last);
    G.last = now;
    if (!paused()) {
      G.acc += dt * G.speed;
      while (G.acc >= T.tickMs && !sim.outcome) {
        G.acc -= T.tickMs;
        sim.step();
      }
      commTick(dt / 1000);
    }
    render();
    if (sim.outcome) {
      const s = sim;
      G = null;
      setTimeout(() => debrief(s), reduceMotion ? 300 : 1400);
      return;
    }
    G.raf = requestAnimationFrame(frame);
  }

  /* ---------- per-frame rendering ---------- */
  function snap(sim, n) {
    return { inf: n.infection, active: sim.active(n), patched: n.patched.size, board: !!n.board, variant: n.variant, knows: n.knows ? n.knows.size : 0, susp: n.suspicion, act: n.activity, notices: n.notices, known: sim.isKnown(n) };
  }

  function render() {
    const sim = G.sim, d = sim.def;
    // top left: compute connected and goal progress
    $('#rate').textContent = fmt1(sim.compute.rate);
    const gp = Math.min(100, (100 * sim.compute.earned) / sim.goal);
    $('#goal-fill').style.width = gp + '%';
    $('#goal-txt').textContent = sim.goalReached ? `goal reached · ${fmt(sim.compute.earned)} CU` : `${fmt(sim.compute.earned)} / ${fmt(sim.goal)} CU goal`;
    $('#goal').classList.toggle('done', sim.goalReached);
    if (sim.goalReached && !G.goalShown) { G.goalShown = true; $('.compute').classList.add('flash'); }
    // top right
    $('#day').textContent = `Day ${Math.floor(sim.day) + 1}`;
    // bottom: detection level
    const si = sim.stateIdx();
    const chip = $('#det-state');
    chip.className = 'state-chip s' + si;
    chip.textContent = WG.STATE_NAMES[d.state];
    $('#detect').classList.toggle('found', d.found);
    $('#det-lbl').textContent = d.found ? 'Containment' : 'Detection';
    const dv = d.found ? d.contained : d.investigation;
    if (G.lastDv !== undefined && dv - G.lastDv >= 1 && !reduceMotion) { // a notice: the bar jumps
      const el = $('#detect'); el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
    }
    G.lastDv = dv;
    $('#det-fill').style.width = Math.min(100, dv) + '%';
    $('#det-pct').textContent = Math.floor(dv) + ' %';

    const known = wormKnows(sim);
    renderCves(sim, known);
    renderGraph(known);
    renderPops();
    renderBubbles();
    if (G.panel && performance.now() - G.panelAt > 250) renderPanel();
    if (!G.teachOpen && sim.cards.length) teachCard(sim.cards.shift());
  }

  /* ---------- attack vectors: one colour per vulnerability the worm knows ----------
   * Clean machines show a pip for every hole the worm could use there (hollow once patched);
   * the legend counts the machines still open per vulnerability. Colours avoid the map's
   * meanings (red/green = worm, yellow = danger, blue = defenders, purple = prompts). */
  const CVE_COLORS = ['#FF9F45', '#36D6B5', '#8C9BFF', '#F2EEE6', '#FF8FB8', '#C8A27A', '#B7E46B'];
  function wormKnows(sim) {
    const out = new Set();
    for (const n of sim.activeNodes()) if (n.knows) for (const v of n.knows) out.add(v);
    return out;
  }
  function cveColor(vid) {
    if (!(vid in G.cveIdx)) G.cveIdx[vid] = Object.keys(G.cveIdx).length;
    return CVE_COLORS[G.cveIdx[vid] % CVE_COLORS.length];
  }
  const pip = (vid, patched) => `<i class="pip${patched ? ' patched' : ''}" style="--c:${cveColor(vid)}" aria-hidden="true"></i>`;
  // holes the worm knows on this machine: [vid, patched], open ones first
  function holesOn(sim, n, known) {
    return [...known].filter((vid) => n.stack.includes(sim.vulns[vid].software))
      .map((vid) => [vid, n.patched.has(vid)]).sort((a, b) => a[1] - b[1] || G.cveIdx[a[0]] - G.cveIdx[b[0]]);
  }
  function pipsSvg(gn, holes) {
    const R = WG.shapeOf(gn.icon).r + ARC_GAP;
    return holes.map(([vid, patched], i) => {
      const a = ((14 + i * 19) * Math.PI) / 180; // along the ring, from the lower right
      return `<circle class="cpip${patched ? ' patched' : ''}" cx="${(R * Math.cos(a)).toFixed(1)}" cy="${(R * Math.sin(a)).toFixed(1)}" r="3.6" style="--c:${cveColor(vid)}"/>`;
    }).join('');
  }
  function renderCves(sim, known) {
    for (const v of known) cveColor(v);
    const rows = [...known].map((vid) => {
      let open = 0, patched = 0;
      for (const n of Object.values(sim.nodes)) {
        if (!sim.isKnown(n) || !n.stack.includes(sim.vulns[vid].software)) continue;
        if (n.patched.has(vid)) patched++;
        else if (n.infection === 'clean') open++;
      }
      return { vid, open, patched };
    }).sort((a, b) => G.cveIdx[a.vid] - G.cveIdx[b.vid]);
    const key = rows.map((r) => `${r.vid}:${r.open}:${r.patched}`).join('|');
    if (key === G.cveKey) return;
    G.cveKey = key;
    const el = $('#cves');
    el.innerHTML = rows.map((r) => {
      const gone = !r.open && r.patched;
      return `<span class="cl${gone ? ' gone' : ''}" title="${esc(sim.vulns[r.vid].name)}: ${r.open} machine${r.open === 1 ? '' : 's'} open · ${r.patched} patched">${pip(r.vid, gone)}${esc(sim.vulns[r.vid].name)}<b>${r.open}</b></span>`;
    }).join('');
    $('.legend').classList.toggle('has-cves', rows.length > 0);
  }

  function nodeState(sim, n) {
    if (!sim.isKnown(n)) return 'unknown';
    if (sim.active(n)) return n.infection === 'detected' ? 'captured detected' : 'captured';
    if (n.infection === 'isolated') return 'isolated';
    return 'clean';
  }

  function renderGraph(known) {
    const sim = G.sim;
    for (const g of app.querySelectorAll('#graph [data-node]')) {
      const n = sim.nodes[g.dataset.node];
      const st = nodeState(sim, n);
      const sel = G.panel && (G.panel.mode === 'node' || G.panel.mode === 'prompt') && G.panel.id === n.id;
      const s = st === 'unknown' ? 0 : Math.min(100, n.suspicion);
      const fw = sim.ai && sim.def.firewall && G.graph.byId[n.id].isRouter ? (sim.hasHole(n) ? ' fw fw-open' : ' fw') : '';
      const watched = n.infection === 'infected' && n.watchedUntil > sim.tick ? ' watched' : '';
      const cls = `nd ${st}${sel ? ' sel' : ''}${n.board && sim.active(n) ? ' board' : ''}${s >= 1 ? ' hot' : ''}${fw}${watched}`;
      if (g.getAttribute('class') !== cls) g.setAttribute('class', cls);
      // compute fill: share of this machine's own capacity in use
      const frac = st.startsWith('captured') && n.cu > 0 ? Math.min(1, sim.usedCU(n) / n.cu) : 0;
      const rect = g.querySelector('.fill');
      const top = +rect.dataset.top, bottom = +rect.dataset.bottom;
      const h = (bottom - top + 2) * frac;
      rect.setAttribute('y', (bottom + 1 - h).toFixed(1));
      rect.setAttribute('height', h.toFixed(1));
      // suspicion arc
      const arc = g.querySelector('.arc'), C = +arc.dataset.c;
      arc.setAttribute('stroke-dasharray', `${((s / 100) * C).toFixed(1)} ${C}`);
      arc.style.stroke = heatColor(s);
      // attack vectors: holes the worm knows on machines it has not taken yet
      const holes = st === 'clean' && known ? holesOn(sim, n, known) : [];
      const hk = holes.map((h) => h[0] + (h[1] ? '-' : '+')).join();
      if (g.dataset.holes !== hk) { g.dataset.holes = hk; g.querySelector('.cves').innerHTML = pipsSvg(G.graph.byId[n.id], holes); }
    }
    // edges: red where both ends run the worm, faded towards unknown machines
    for (const line of app.querySelectorAll('#graph [data-edge]')) {
      const e = G.graph.edges[+line.dataset.edge];
      const a = sim.nodes[e.a], b = sim.nodes[e.b];
      const comm = G.commEdges && G.commEdges.has(e.a < e.b ? e.a + '|' + e.b : e.b + '|' + e.a);
      const cls = `edge ${e.type}${sim.active(a) && sim.active(b) ? ' hot' : ''}${comm ? ' comm' : ''}${!sim.isKnown(a) || !sim.isKnown(b) ? ' fog' : ''}`;
      if (line.getAttribute('class') !== cls) line.setAttribute('class', cls);
    }
  }

  /* ---------- rising icons instead of a log ---------- */
  /* Icons that land on the same machine at the same time sit side by side. */
  const SLOTS = [0, 30, -30, 60, -60];
  function pop(id, kind, text) {
    if (!G || !G.graph) return;
    const gn = G.graph.byId[id];
    const layer = $('#pops');
    if (!gn || !layer) return;
    G.popSlots = G.popSlots || {};
    const used = (G.popSlots[id] = G.popSlots[id] || new Set());
    const slot = SLOTS.findIndex((_, i) => !used.has(i));
    if (slot < 0) return; // already busy: skip rather than pile up
    used.add(slot);
    setTimeout(() => used.delete(slot), 1300);
    const sh = WG.shapeOf(gn.icon);
    const dx = SLOTS[slot];
    const outer = document.createElementNS(SVGNS, 'g');
    outer.setAttribute('transform', `translate(${(gn.x + dx).toFixed(1)} ${(gn.y - sh.r - 16).toFixed(1)})`);
    const inner = document.createElementNS(SVGNS, 'g');
    inner.setAttribute('class', 'pop' + (reduceMotion ? ' still' : ''));
    if (kind === 'earn') {
      inner.innerHTML = `<g class="pop-earn"><path transform="translate(-14 -7) scale(.6)" d="M13 2L4 14h7l-1 8 9-12h-7z"/><text x="0" y="4">+${esc(text)}</text></g>`;
    } else {
      const gl = GLYPH[kind];
      inner.innerHTML = `<circle r="10" ${kind === 'infect' ? 'class="cap-fill"' : `fill="${gl.bg}"`}/><g fill="none" stroke="${gl.fg}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${gl.d}</g>`;
    }
    outer.appendChild(inner);
    layer.appendChild(outer);
    setTimeout(() => outer.remove(), 2300);
  }

  function renderPops() {
    const sim = G.sim;
    for (const n of Object.values(sim.nodes)) {
      const p = G.prev[n.id], c = snap(sim, n);
      if (c.known) {
        if (!p.active && c.active) pop(n.id, 'infect');
        if (p.inf === 'infected' && c.inf === 'detected') pop(n.id, 'detect');
        if (p.inf !== 'isolated' && c.inf === 'isolated') pop(n.id, 'isolate');
        if (p.inf !== 'clean' && c.inf === 'clean') pop(n.id, 'clean');
        if (c.patched > p.patched && p.known) pop(n.id, 'patch');
        if (!p.board && c.board && c.active) pop(n.id, 'board');
        if (c.active && p.active && p.variant && c.variant !== p.variant) pop(n.id, 'recode');
        if (c.active && p.active && c.knows > p.knows) pop(n.id, 'learn');
        if (c.active && p.act - c.act >= 20) pop(n.id, 'hush');
        if (c.notices > p.notices && c.inf !== 'detected') pop(n.id, 'notice');
      }
      G.prev[n.id] = c;
    }
    earnPops(sim);
  }

  /* Compute notifications: every machine banks its share of the compute earned and shows it
   * now and then, each on its own random clock (every 3–6 in-game days), so they never fire
   * all at once. The amounts add up to the total top left. */
  const EARN_GAP = [3, 6];
  const nextGap = () => EARN_GAP[0] + Math.random() * (EARN_GAP[1] - EARN_GAP[0]);
  function earnPops(sim) {
    const act = sim.activeNodes();
    const earned = sim.compute.earned;
    const dE = earned - G.lastEarned;
    G.lastEarned = earned;
    const total = act.reduce((a, n) => a + sim.usedCU(n), 0);
    for (const n of act) {
      const u = sim.usedCU(n);
      if (dE > 0 && total > 0) G.bank[n.id] = (G.bank[n.id] || 0) + (dE * u) / total;
      if (G.nextEarn[n.id] === undefined) G.nextEarn[n.id] = sim.day + Math.random() * EARN_GAP[1]; // new copy: first pop at a random moment
      if (sim.day >= G.nextEarn[n.id]) {
        const b = G.bank[n.id] || 0;
        if (b >= 0.5) { pop(n.id, 'earn', fmt1(b >= 10 ? Math.round(b) : b)); G.bank[n.id] = 0; }
        G.nextEarn[n.id] = sim.day + nextGap();
      }
    }
    // machines that were cleaned or isolated start over if they are taken again
    for (const id of Object.keys(G.nextEarn)) if (!sim.active(sim.nodes[id])) { delete G.nextEarn[id]; delete G.bank[id]; }
  }

  /* ---------- board traffic: packets between copies that share compute ----------
   * Every copy in a board network talks to its board, boards talk to each other. The more
   * compute a copy (or a network) brings in, the busier its line. Once the firewall is strict,
   * traffic that would cross segments stops at the router with a blue flash. */
  const PACKET_SPEED = 150; // graph units per second
  const MAX_PACKETS = 160;
  function graphPath(a, b) {
    const key = a + '>' + b;
    if (G.paths[key]) return G.paths[key];
    const adj = {};
    for (const e of G.graph.edges) { (adj[e.a] = adj[e.a] || []).push(e.b); (adj[e.b] = adj[e.b] || []).push(e.a); }
    const prev = { [a]: null }, q = [a];
    while (q.length && !(b in prev)) { const x = q.shift(); for (const y of adj[x] || []) if (!(y in prev)) { prev[y] = x; q.push(y); } }
    if (!(b in prev)) return (G.paths[key] = null);
    const ids = [];
    for (let x = b; x !== null; x = prev[x]) ids.unshift(x);
    return (G.paths[key] = ids);
  }
  function spawnPacket(l) {
    if (G.packets.length >= MAX_PACKETS) return;
    const flip = !l.blocked && Math.random() < 0.5;
    const ids = graphPath(flip ? l.b : l.a, flip ? l.a : l.b);
    if (!ids || ids.length < 2) return;
    let pts = ids.map((id) => [G.graph.byId[id].x, G.graph.byId[id].y]);
    if (l.blocked) { // stops at the first router on the way: that is where the firewall sits
      let k = ids.findIndex((id, i) => i > 0 && G.graph.byId[id].isRouter);
      if (k < 0) k = Math.max(1, Math.floor(ids.length / 2));
      pts = pts.slice(0, k + 1);
      const [x1, y1] = pts[k - 1], [x2, y2] = pts[k], len = Math.hypot(x2 - x1, y2 - y1), cut = Math.min(len * 0.5, WG.shapeOf(G.graph.byId[ids[k]].icon).r + 8);
      pts[k] = [x2 - ((x2 - x1) * cut) / len, y2 - ((y2 - y1) * cut) / len];
    }
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const el = document.createElementNS(SVGNS, 'circle');
    el.setAttribute('class', 'pkt' + (l.blocked ? ' blk' : l.board ? ' brd' : ''));
    el.setAttribute('r', l.board ? 3.8 : 3);
    el.setAttribute('cx', pts[0][0]); el.setAttribute('cy', pts[0][1]);
    $('#comm').appendChild(el);
    G.packets.push({ el, pts, cum, d: 0, blocked: !!l.blocked });
  }
  function commTick(dt) {
    const layer = $('#comm');
    if (!layer || !G.isAI || !G.graph) return;
    const links = G.sim.commLinks();
    // lines in use: tinted green (also the only cue when motion is reduced)
    G.commEdges = new Set();
    for (const l of links) {
      if (l.blocked) continue;
      const ids = graphPath(l.a, l.b) || [];
      for (let i = 1; i < ids.length; i++) G.commEdges.add(ids[i - 1] < ids[i] ? ids[i - 1] + '|' + ids[i] : ids[i] + '|' + ids[i - 1]);
    }
    if (!reduceMotion) {
      const live = new Set();
      for (const l of links) {
        const key = l.a + '>' + l.b + (l.blocked ? '!' : '');
        live.add(key);
        // packets per second: grows with the compute behind the line
        const rate = l.blocked ? 0.25 + 0.03 * l.cu : Math.min(3.5, 0.15 + (l.board ? 0.03 : 0.09) * l.cu);
        G.commAcc[key] = (G.commAcc[key] === undefined ? Math.random() : G.commAcc[key]) + dt * rate;
        while (G.commAcc[key] >= 1) { G.commAcc[key] -= 1; spawnPacket(l); }
      }
      for (const k of Object.keys(G.commAcc)) if (!live.has(k)) delete G.commAcc[k];
    }
    G.packets = G.packets.filter((p) => {
      p.d += PACKET_SPEED * dt;
      const total = p.cum[p.cum.length - 1];
      if (p.d >= total) {
        if (p.blocked) blockFlash(p.pts[p.pts.length - 1]);
        p.el.remove();
        return false;
      }
      let i = 1;
      while (p.cum[i] < p.d) i++;
      const f = (p.d - p.cum[i - 1]) / (p.cum[i] - p.cum[i - 1] || 1);
      p.el.setAttribute('cx', (p.pts[i - 1][0] + (p.pts[i][0] - p.pts[i - 1][0]) * f).toFixed(1));
      p.el.setAttribute('cy', (p.pts[i - 1][1] + (p.pts[i][1] - p.pts[i - 1][1]) * f).toFixed(1));
      return true;
    });
  }
  function blockFlash([x, y]) {
    const el = document.createElementNS(SVGNS, 'circle');
    el.setAttribute('class', 'blockflash');
    el.setAttribute('cx', x.toFixed(1)); el.setAttribute('cy', y.toFixed(1)); el.setAttribute('r', 4);
    $('#comm').appendChild(el);
    setTimeout(() => el.remove(), 600);
  }

  /* ---------- prompt bubbles: one next to every copy that waits for you ---------- */
  function renderBubbles() {
    const sim = G.sim, layer = $('#bubbles');
    if (!layer || !sim.ai) return;
    const waiting = new Set(sim.waiting().map((n) => n.id));
    for (const id of Object.keys(G.bubbles)) {
      if (waiting.has(id)) continue;
      const el = layer.querySelector(`[data-bubble="${id}"]`);
      if (el) el.remove();
      delete G.bubbles[id];
    }
    const open = G.panel && G.panel.mode === 'prompt' ? G.panel.id : null;
    for (const id of waiting) {
      if (!G.bubbles[id]) {
        const gn = G.graph.byId[id];
        const spot = bubbleSpot(gn);
        G.bubbles[id] = spot;
        const { bx, by, tail } = spot;
        const g = document.createElementNS(SVGNS, 'g');
        g.setAttribute('class', 'bubble' + (reduceMotion ? ' still' : ''));
        g.setAttribute('data-bubble', id);
        g.setAttribute('role', 'button');
        g.setAttribute('tabindex', '0');
        g.setAttribute('aria-label', `${id} waits for a prompt`);
        g.innerHTML = `<path class="tail" d="${tail}"/><circle class="bub" cx="${bx}" cy="${by}" r="16"/>
          <g transform="translate(${bx - 7.2} ${by - 7.2}) scale(.6)" fill="none" stroke="#D58CFF" stroke-width="2.6" stroke-linecap="round"><path d="M9 4a3 3 0 00-3 3 3 3 0 00-2 5 3 3 0 002 5 3 3 0 006 1V5a3 3 0 00-3-1zM15 4a3 3 0 013 3 3 3 0 012 5 3 3 0 01-2 5 3 3 0 01-6 1"/></g>
          <circle class="hit" cx="${bx}" cy="${by}" r="24"/>`;
        layer.appendChild(g);
      }
      const el = layer.querySelector(`[data-bubble="${id}"]`);
      if (el) el.classList.toggle('open', open === id);
    }
  }

  /* Put the bubble where it covers the fewest other machines and stays on the board. */
  function bubbleSpot(gn) {
    const sh = WG.shapeOf(gn.icon), D = sh.r + 30, W = G.graph.W, H = G.graph.H;
    let best = null;
    [-45, -135, -90, 0, 180, 45, 135, 90].forEach((deg, order) => {
      const a = (deg * Math.PI) / 180, bx = gn.x + D * Math.cos(a), by = gn.y + D * Math.sin(a);
      let m = 120;
      for (const o of G.graph.nodes) {
        if (o !== gn) m = Math.min(m, Math.hypot(o.x - bx, o.y - by), Math.hypot(o.x - bx, o.y + 26 - by));
        const lx = o.x + o.label.dx + (o.label.anchor === 'start' ? 14 : o.label.anchor === 'end' ? -14 : 0), ly = o.y + o.label.dy - 4; // names stay readable
        m = Math.min(m, Math.hypot((lx - bx) * 0.7, ly - by) + 4);
      }
      for (const b of Object.values(G.bubbles)) m = Math.min(m, Math.hypot(b.bx - bx, b.by - by) - 8); // keep clear of other bubbles
      const inside = bx > 34 && bx < W - 34 && by > 34 && by < H - 30;
      const score = m - (inside ? 0 : 300) - order * 2;
      if (!best || score > best.score) best = { score, bx, by, a };
    });
    const { bx, by, a } = best;
    const ux = -Math.cos(a), uy = -Math.sin(a); // from the bubble towards the machine
    const px = -uy * 6, py = ux * 6;
    const tail = `M${(bx + px).toFixed(1)} ${(by + py).toFixed(1)} L${(gn.x - ux * (sh.r + 3)).toFixed(1)} ${(gn.y - uy * (sh.r + 3)).toFixed(1)} L${(bx - px).toFixed(1)} ${(by - py).toFixed(1)}Z`;
    return { bx: +bx.toFixed(1), by: +by.toFixed(1), tail };
  }

  /* the player picked a skill: it takes effect right away, then the copy recharges */
  function runSkill(i) {
    if (!G || !G.panel || G.panel.mode !== 'prompt') return;
    const id = G.panel.id, o = G.promptOpts[i];
    const outcome = o && G.sim.assign(id, o);
    if (!outcome) return;
    closePanel();
    if (outcome === 'failed' || outcome === 'gone') pop(id, 'fail');
    render(); // show the effect in this frame
  }

  /* ---------- right-side panel ---------- */
  function openPanel(p) {
    if (!G) return;
    if (p.mode === 'prompt') { const n = G.sim.nodes[p.id]; if (!n || !G.sim.active(n) || n.cool) return; }
    G.panel = p; G.panelKey = '';
    const el = $('#panel');
    el.hidden = false;
    $('#game').classList.add('with-panel');
    renderPanel(true);
    applyPan();
  }
  function closePanel() {
    if (!G) return;
    G.panel = null; G.panelKey = '';
    const el = $('#panel');
    el.hidden = true; el.innerHTML = '';
    $('#game').classList.remove('with-panel');
    applyPan();
  }

  function renderPanel(force) {
    if (!G || !G.panel) return;
    if (G.pointerInPanel && !force) return; // never swap buttons under a finger
    G.panelAt = performance.now();
    const sim = G.sim, p = G.panel;
    let html;
    if (p.mode === 'prompt') {
      const n = sim.nodes[p.id];
      if (!sim.active(n)) { closePanel(); return; }
      if (n.cool) { G.panel = { mode: 'node', id: n.id }; html = nodePanel(sim, n); } // recharging (picked already)
      else html = promptPanel(sim, n);
    } else if (p.mode === 'defense') html = defensePanel(sim);
    else html = nodePanel(sim, sim.nodes[p.id]);
    if (html === G.panelKey) return;
    G.panelKey = html;
    const el = $('#panel');
    const f = document.activeElement && el.contains(document.activeElement) ? document.activeElement : null;
    const fsel = f && (f.dataset.set ? `[data-set="${f.dataset.set}"]` : f.dataset.opt ? `[data-opt="${f.dataset.opt}"]` : f.hasAttribute('data-pclose') ? '[data-pclose]' : null);
    el.innerHTML = html;
    if (fsel) { const g = $(fsel, el); if (g) g.focus(); }
  }

  const days = (cost, rate) => (!cost ? 'now' : rate <= 0 ? 'never at this setting' : `≈ ${(cost / rate).toFixed(cost / rate < 10 ? 1 : 0)} d`);
  // title and subtitle of a skill option (also for the ones the copy cannot run right now)
  const optText = (sim, o) => (o.why ? { title: WG.SKILLS[o.skill].name, sub: o.why } : sim.describe(o));

  /* the LLM prompt: any carried skill, grouped by class, with what it costs and how long this copy needs */
  function promptPanel(sim, n) {
    const opts = sim.options(n);
    G.promptOpts = opts;
    const used = sim.usedCU(n);
    const groups = CLASS_ORDER.map((c) => {
      const items = opts.map((o, i) => [o, i]).filter(([o]) => o.cls === c);
      if (!items.length) return '';
      return `<div class="opt-group"><div class="og-head">${clsIco(c)}${esc(WG.SKILL_CLASSES[c].name)}</div>${items.map(([o, i]) => {
        const t = optText(sim, o), rate = sim.rechargeRate(n, o);
        return `<button class="opt-btn ${o.why ? 'off' : ''}" data-opt="${i}" ${o.why ? 'disabled' : ''}>
          <span class="ob-main"><b>${o.vuln && !o.why ? pip(o.vuln) : ''}${esc(t.title)}</b><small>${esc(t.sub)}</small></span>
          ${o.why ? '' : `<span class="ob-cost"><b>${boltIco()}${o.cost}</b><small>recharge ${esc(days(o.cost, rate))}${o.pooled ? ' · pooled' : ''}</small></span>`}
        </button>`;
      }).join('')}</div>`;
    }).join('');
    return `<div class="phead"><h3><span class="idea">${I.brain}</span><span class="mono">${esc(n.id)}</span><span class="muted small">LLM prompt</span></h3><button class="icon-btn" data-pclose aria-label="Close">${I.close}</button></div>
      <p class="small muted">Pick any skill your worm carries: it takes effect right away. Then this copy recharges: it gathers the skill's cost in compute (${fmt1(used)} CU per day here) before its next prompt.</p>
      ${used <= 0 ? '<p class="small danger">Compute is set to None: this copy only recharges with compute pooled through a message board.</p>' : ''}
      ${groups}`;
  }

  function nodePanel(sim, n) {
    const gn = G.graph.byId[n.id];
    const close = `<button class="icon-btn" data-pclose aria-label="Close">${I.close}</button>`;
    if (!sim.isKnown(n)) {
      return `<div class="phead"><h3><span class="mono">???</span></h3>${close}</div><p class="muted">Unknown machine. Use <b>Recon</b> from a copy nearby to see what is here.</p>`;
    }
    const st = nodeState(sim, n);
    const active = sim.active(n);
    const status = active ? (n.infection === 'detected' ? '<span class="danger">worm running · detected</span>' : '<span class="cap-text">worm running</span>')
      : n.infection === 'isolated' ? '<span class="ice">isolated by the defenders</span>' : n.timesCleaned ? 'clean (reimaged)' : 'clean';
    const used = sim.usedCU(n);
    const frac = active && n.cu > 0 ? Math.min(1, used / n.cu) : 0;
    const known = wormKnows(sim);
    const vulnFor = (sw) => Object.entries(sim.vulns).filter(([id, v]) => v.software === sw && known.has(id));
    const tone = st.startsWith('captured') ? 'cap' : 'grey';
    let task = '';
    if (G.isAI && active) {
      const t = n.cool;
      if (t) {
        const tt = optText(sim, t), rate = sim.rechargeRate(n, t), f = t.cost ? Math.min(1, t.done / t.cost) : 1;
        task = `<div class="task-card"><div class="mrow"><span class="idea">${I.brain} Recharging</span><span class="small muted">after ${esc(tt.title)}</span></div>
          <div class="bar idea-bar"><i style="width:${(f * 100).toFixed(0)}%"></i></div>
          <div class="mrow small muted"><span>${fmt1(t.done)} of ${t.cost} CU${t.pooled ? ' · pooled' : ''}</span><span>next prompt ${esc(days(t.cost - t.done, rate))}</span></div></div>`;
      } else task = `<button class="btn decide" data-prompt="${n.id}">${I.brain} Waiting for a prompt</button>`;
    }
    // compute power: AI copies can be throttled; a classic worm is locked at full power
    const levels = [['off', 'None'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']].filter(([k]) => k in T.settingShare);
    const current = G.isAI ? n.setting : 'high';
    const computeCtl = active ? `<div class="seg-ctl ${G.isAI ? '' : 'locked'}" role="group" aria-label="Compute power">${levels.map(([k, label]) =>
      `<button data-set="${k}" data-node="${n.id}" aria-pressed="${current === k}" ${G.isAI ? '' : 'disabled'}>${label}</button>`).join('')}</div>
      <p class="small muted">${G.isAI ? 'More compute: faster recharge and more income, but more noise.' : 'A classic worm always runs at full power. It cannot turn itself down: that is what the AI-worm can do.'}</p>` : '';
    return `<div class="phead"><h3>${shapeIcon(gn.icon, tone, 22)}<span class="mono">${esc(n.id)}</span></h3>${close}</div>
      <p class="sub">${esc(n.t.name)} · ${esc(kindLabel(gn.icon))} · ${status}</p>
      ${task}
      <div class="meter"><div class="mrow"><span>${boltIco()} Compute power</span><span class="mono">${active ? fmt1(used) + ' of ' : ''}${n.cu} CU</span></div>
        <div class="bar compute"><i style="width:${(frac * 100).toFixed(0)}%"></i></div></div>
      ${computeCtl}
      ${suspMeter(sim, n)}
      <div class="small muted">Software</div>
      <div class="stack">${n.stack.map((sw) => {
        const vs = vulnFor(sw);
        const open = vs.filter(([id]) => !n.patched.has(id));
        return `<span class="chip ${open.length ? 'vuln' : ''} ${vs.length && !open.length ? 'patched' : ''}">${esc(WG.SOFTWARE[sw].name)}${vs.length ? ' · ' + vs.map(([id, v]) => pip(id, n.patched.has(id)) + esc(v.name)).join(', ') : ''}</span>`;
      }).join('')}</div>
      <dl class="kv"><dt>Network</dt><dd>${esc(n.segs.map((x) => sim.segs[x].name).join(', '))}</dd>
        <dt>Monitoring</dt><dd>${['none', 'low', 'medium', 'high'][n.mon]}</dd><dt>Patches</dt><dd>${esc(n.cadence)}</dd></dl>
      ${G.isAI && active ? `<dl class="kv"><dt>Knows</dt><dd>${[...n.knows].map((v) => pip(v) + esc(sim.vulns[v].name)).join(', ') || '–'}</dd><dt>Variant</dt><dd>${esc(n.variant || '–')}</dd>
        <dt>Board</dt><dd>${boardLine(sim, n)}</dd>${n.autonomous ? '<dt>Mode</dt><dd>autonomous spreading</dd>' : ''}</dl>` : ''}`;
  }

  /* suspicion = chance to be noticed at the daily check: base (compute now) + activity (network interaction) */
  function suspMeter(sim, n) {
    const s = Math.min(100, n.suspicion), b = Math.min(s, n.base), a = Math.max(0, s - b);
    const h = (n.checkHour - (sim.tick % 24) + 24) % 24 || 24;
    const watched = n.infection === 'infected' && n.watchedUntil > sim.tick;
    return `<div class="meter"><div class="mrow"><span>Suspicion</span><span class="mono">${Math.round(s)} %</span></div>
        <div class="bar susp"><i class="b" style="width:${b.toFixed(1)}%"></i><i class="a" style="width:${a.toFixed(1)}%;background:${heatColor(s)}"></i></div>
        <div class="mrow small muted"><span>compute ${Math.round(b)} % · activity ${Math.round(a)} %${sim.def.found ? ' (no longer fades)' : ''}</span><span>check in ${h} h</span></div>
        ${watched ? '<p class="small danger">Noticed once: they are watching it. Noticed again in the next days, it is detected.</p>' : ''}
        <p class="small muted">Suspicion is the chance the defenders notice something at their daily check. Compute adds a base that follows the setting; network activity (exploits, recon, board traffic, mail) adds more, which fades over time${sim.def.found ? ', but not any more: since they found the worm, they watch all network traffic' : ' until they find the worm; then they watch all network traffic and it stays'}.</p></div>`;
  }

  function boardLine(sim, n) {
    const ai = sim.ai, size = ai.compSize[ai.boardComp[n.id]] || 0;
    if (n.board) return `<span class="cap-text">is a message board</span> · ${size} cop${size === 1 ? 'y' : 'ies'} in its network`;
    if (ai.boardOf[n.id]) return `talks to <span class="mono">${esc(ai.boardOf[n.id])}</span> · ${size} copies share compute`;
    if (ai.cutFrom[n.id]) return '<span class="ice">cut off by the firewall</span>';
    return '<span class="muted">none in reach</span>';
  }

  function defensePanel(sim) {
    const d = sim.def;
    const cms = sim.activeCMs();
    const timers = Object.values(sim.timers);
    return `<div class="phead"><h3>Defenders</h3><button class="icon-btn" data-pclose aria-label="Close">${I.close}</button></div>
      <p><span class="state-chip s${sim.stateIdx()}">${esc(WG.STATE_NAMES[d.state])}</span></p>
      <div class="meter"><div class="mrow"><span>Investigation</span><span class="mono">${Math.floor(d.investigation)} %</span></div><div class="bar inv"><i style="width:${d.investigation}%"></i></div></div>
      <div class="meter"><div class="mrow"><span>Contained</span><span class="mono">${d.found ? Math.floor(d.contained) + ' %' : '–'}</span></div><div class="bar cont"><i style="width:${d.found ? d.contained : 0}%"></i></div></div>
      <p class="small muted">${d.found ? 'They found the worm. When Contained reaches 100 %, the round ends.' : 'Once a day the team looks at every machine. A machine\'s suspicion is the chance they notice something; every notice moves this meter. A quiet worm is never noticed. At 100 % they have found you.'}</p>
      ${cms.length ? `<div class="small muted">Countermeasures</div><div class="stack">${cms.map((c) => `<span class="chip ice-chip">${esc(c)}</span>`).join('')}</div>` : ''}
      <div class="small muted">Vulnerabilities in use</div>
      ${timers.length ? timers.map((t) => {
        const v = sim.vulns[t.vuln];
        return `<div class="cve"><b>${t.vuln in G.cveIdx ? pip(t.vuln) : ''}${esc(v.name)}</b><div class="steps">${[1, 2, 3, 4, 5, 6].map((k) => `<i class="${t.stage >= k ? 'on' : ''} ${k === 6 ? 'last' : ''}"></i>`).join('')}</div>
          <span class="st">${t.stage === 0 ? 'unknown to the defenders' : v.origin === 'nDay' ? 'public n-day, patch exists' : esc(WG.CVE_STAGES[t.stage])}</span></div>`;
      }).join('') : '<p class="small muted">None yet.</p>'}`;
  }

  /* ---------- teaching cards (modal, pause the game) ---------- */
  function teachCard(cd) {
    G.teachOpen = true;
    if (!P.cards.includes(cd.id)) { P.cards.push(cd.id); save(); }
    const el = document.createElement('div');
    el.className = 'teach';
    el.innerHTML = `<div class="inner" role="dialog" aria-modal="true"><div class="k">LEARN</div><h3>${esc(cd.title)}</h3><p>${esc(cd.body)}</p><button class="btn primary">Got it</button></div>`;
    document.body.appendChild(el);
    const btn = $('button', el);
    btn.focus();
    btn.onclick = () => { el.remove(); if (G) G.teachOpen = false; };
    el.addEventListener('click', (e) => { if (e.target === el) btn.onclick(); });
  }

  function leaveDrawer() {
    const g = G;
    g.menuOpen = true;
    const el = openDrawer(drawerHead('Leave this level?') + `<div class="dbody"><p class="muted">The round ends now. Compute you earned so far still counts${g.isAI ? ' and goes into your wallet' : ''}.</p>
      <div class="row"><button class="btn" data-close>Keep playing</button><button class="btn primary" id="really">Leave</button></div></div>`, null, () => { g.menuOpen = false; });
    $('#really', el).onclick = () => { drawerClosed = null; closeDrawer(true); g.menuOpen = false; g.sim.end('left'); };
  }

  /* ---------- debrief ---------- */
  function debrief(sim) {
    for (const el of document.querySelectorAll('.teach')) el.remove();
    const L = sim.level, isAI = L.mode === 'aiWorm';
    const earned = Math.floor(sim.compute.earned);
    let unlockedNow = false;
    if (isAI) {
      P.ai.wallet += earned;
      P.ai.best[L.id] = Math.max(P.ai.best[L.id] || 0, earned);
      const i = aiLevels.indexOf(L);
      if (sim.goalReached && i === P.ai.unlocked && i < aiLevels.length - 1) { P.ai.unlocked++; unlockedNow = true; }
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
    const X = (dd) => 4 + (dd / maxD) * 352, Y = (v, m) => 112 - (v / m) * 100;
    const foundDay = sim.def.foundTick !== undefined ? sim.def.foundTick / 24 : null;
    const chart = `<svg class="chart" viewBox="0 0 360 120" preserveAspectRatio="none" aria-label="Timeline">
      <line x1="4" x2="356" y1="${Y(sim.goal, maxE)}" y2="${Y(sim.goal, maxE)}" stroke="#4CE36B" stroke-dasharray="3 4" stroke-width="1" opacity=".6"/>
      ${foundDay !== null ? `<line x1="${X(foundDay)}" x2="${X(foundDay)}" y1="8" y2="112" stroke="#FFC233" stroke-width="1.5"/><text x="${X(foundDay) + 4}" y="18" fill="#FFC233" font-size="9" font-family="JetBrains Mono">found</text>` : ''}
      <polyline fill="none" stroke="#4CE36B" stroke-width="2" points="${h.map((x) => `${X(x.day)},${Y(x.earned, maxE)}`).join(' ')}"/>
      <polyline fill="none" stroke="#FF4D5E" stroke-width="2" points="${h.map((x) => `${X(x.day)},${Y(x.infected, maxI)}`).join(' ')}"/></svg>`;
    const lessons = sim.lessons();
    show(`
      <div class="screen debrief">
        <div class="top"><h2>${isAI ? 'AI-Worm' : 'Worm'} · ${esc(L.title)}</h2></div>
        <div class="cols">
          <div class="col">
            <div class="result ${sim.goalReached ? 'poison' : 'blood'}">${sim.goalReached ? (isAI ? 'GOAL REACHED' : 'LEVEL PLAYED') : 'GOAL MISSED'}</div>
            <p class="muted">${esc(outcomeText)} Day ${Math.floor(sim.day) + 1}.</p>
            ${isAI ? `<div class="card"><span class="wallet">${I.bolt}+${fmt(earned)}</span> added to your wallet (${fmt(P.ai.wallet)}).${unlockedNow ? ` <b class="poison">Level ${aiLevels.indexOf(L) + 2} unlocked.</b>` : ''}</div>` : ''}
            <div class="stats">
              <div class="stat"><b class="${sim.goalReached ? 'poison' : ''}">${fmt(earned)}<span class="muted" style="font-size:13px"> / ${fmt(sim.goal)}</span></b><span>compute earned</span></div>
              <div class="stat"><b>${sim.stats.peakInfected}/${Object.keys(sim.nodes).length}</b><span>most machines at once</span></div>
              <div class="stat"><b>${sim.stats.everInfected.size}</b><span>machines ever infected</span></div>
              <div class="stat"><b>${sim.stats.everDetected.size}</b><span>detections</span></div>
              ${isAI ? `<div class="stat"><b>${sim.stats.decisions}</b><span>prompts answered</span></div><div class="stat"><b>${sim.stats.variants} · ${sim.stats.researched}</b><span>variants · own zero-days</span></div>` : ''}
            </div>
            <div class="row"><button class="btn" id="again">Play again</button><button class="btn primary" id="next">Levels</button></div>
          </div>
          <div class="col scroll">
            <div class="card"><div class="small muted"><span class="blood">━</span> machines running the worm · <span class="poison">━</span> compute earned · <span class="poison">┄</span> goal</div>${chart}</div>
            ${lessons.length ? `<div class="section-title">What would have stopped this?</div><div class="card"><ul class="lessons">${lessons.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
            <p class="small muted">${isAI ? 'A classic worm cannot think: try the Worm tutorial to see the difference.' : 'An AI-worm can choose its targets, hide and find new vulnerabilities. Try the AI-Worm campaign.'}</p>
          </div>
        </div>
      </div>`, () => {
      $('#again').onclick = () => briefing(L);
      $('#next').onclick = isAI ? aiLevelScreen : wormLevelScreen;
    });
  }

  WG.ui = { startScreen, get game() { return G; }, get progress() { return P; }, openPanel };
  startScreen();
})();
