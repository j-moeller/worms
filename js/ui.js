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
    palette: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a9 9 0 100 18c1.1 0 1.6-.9 1.2-1.8l-.4-.9c-.5-1 .3-2.3 1.4-2.3H17a4 4 0 004-4c0-5-4-9-9-9z"/><circle cx="7.5" cy="11" r="1.2" fill="currentColor"/><circle cx="10.5" cy="7" r="1.2" fill="currentColor"/><circle cx="15.5" cy="7.5" r="1.2" fill="currentColor"/></svg>',
    menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
    exit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 4H5v16h5M14 8l4 4-4 4M18 12H9"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    worm: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 15c1.6-3.4 3.8-3.4 5.4 0s3.8 3.4 5.4 0 3.2-4.6 5.4-4.6"/><circle cx="20.4" cy="8.6" r="1.9" fill="currentColor" stroke="none"/></svg>',
    bolt: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M13 2L4 14h7l-1 8 9-12h-7z"/></svg>',
    lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" width="18" height="18"><path d="M5 12l5 5L20 7"/></svg>',
    brain: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" width="18" height="18"><path d="M9 4a3 3 0 00-3 3 3 3 0 00-2 5 3 3 0 002 5 3 3 0 006 1V5a3 3 0 00-3-1zM15 4a3 3 0 013 3 3 3 0 012 5 3 3 0 01-2 5 3 3 0 01-6 1"/></svg>',
    cls_attack: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="6.5"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/></svg>',
    cls_stealth: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3l18 18M10.6 10.6a2 2 0 002.8 2.8M9.9 5.2A9.5 9.5 0 0112 5c5 0 9 4.5 10 7-.4 1-1.2 2.3-2.4 3.5M6.2 6.3C4.1 7.6 2.6 9.6 2 12c1 2.5 5 7 10 7 1.7 0 3.3-.5 4.7-1.3"/></svg>',
    cls_recon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M20 20l-4.8-4.8"/></svg>',
    cls_coord: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="5.5" cy="6" r="2.5"/><circle cx="18.5" cy="6" r="2.5"/><circle cx="12" cy="18.5" r="2.5"/><path d="M8 6h8M7 8.2l3.8 8M17 8.2l-3.8 8"/></svg>',
    infect: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="3.2" fill="currentColor"/><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4M5.3 5.3l2.8 2.8M15.9 15.9l2.8 2.8M18.7 5.3l-2.8 2.8M8.1 15.9l-2.8 2.8"/></svg>',
    rotate: '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><rect x="20" y="6" width="24" height="40" rx="4"/><path d="M8 40a24 24 0 0040 16M48 56l1-7-7-1"/></svg>',
  };
  const boltIco = (cls = 'poison') => `<span class="ico ${cls}">${I.bolt}</span>`;
  const skillsIco = () => `<span class="ico skills-ico">${I.brain}</span>`;
  /* one icon per skill (24 × 24, stroked) */
  const SK = {
    exploit: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 017.6-1.8"/><path d="M12 15v2"/>',
    prompt: '<rect x="2.5" y="6" width="14" height="11" rx="2"/><path d="M2.5 8.5l7 4.5 7-4.5M17.5 14.5h4M19.5 12.5l2 2-2 2"/>',
    credentials: '<circle cx="7.5" cy="12" r="4"/><path d="M11.5 12H21M17.5 12v3M20.5 12v2.5"/>',
    autonomous: '<circle cx="5.5" cy="12" r="2.2"/><path d="M8 11l9-5M8 12h11M8 13l9 5M14.4 4.9l2.6 1.1-1.1 2.6M17 10l2 2-2 2M15.9 15.4l1.1 2.6-2.6 1.1"/>',
    kitPrinter: '<path d="M7 9V3h10v6M7 18H5a2 2 0 01-2-2v-5a2 2 0 012-2h14a2 2 0 012 2v5a2 2 0 01-2 2h-2M7 14h10v7H7z"/>',
    kitTV: '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8M12 17v4"/>',
    kitRouter: '<rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 13L5.5 6M17 13l1.5-7M7 16.5h.01M10 16.5h.01"/>',
    fwHole: '<path d="M3 5h7v14H3zM14 5h7v14h-7zM3 9.7h7M14 9.7h7M3 14.3h7M14 14.3h7M6.5 5v4.7M17.5 5v4.7M6.5 14.3V19M17.5 14.3V19"/>',
    lieLow: '<path d="M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z"/>',
    admin: '<path d="M4.5 17L3 7.5l5 3.8L12 5l4 6.3 5-3.8-1.5 9.5zM4.5 20.5h15"/>',
    fakeLogs: '<path d="M13 3H6.5A1.5 1.5 0 005 4.5v15A1.5 1.5 0 006.5 21H11M8.5 8h6M8.5 12h4"/><path d="M19 11l2 2-7 7h-2v-2z"/>',
    lowProfile: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 10a3 3 0 010 4"/>',
    mutate: '<path d="M8 8l-4 4 4 4M16 8l4 4-4 4M13.5 5.5l-3 13"/>',
    ticketFlood: '<rect x="8" y="3" width="13" height="9" rx="1.5"/><rect x="5.5" y="7" width="13" height="9" rx="1.5" fill="var(--sk-bg)"/><rect x="3" y="11" width="13" height="9" rx="1.5" fill="var(--sk-bg)"/>',
    decoy: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4M5.3 5.3l2.8 2.8M15.9 15.9l2.8 2.8M18.7 5.3l-2.8 2.8M8.1 15.9l-2.8 2.8"/>',
    mailSpam: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M3 8.5l9 6 9-6M4 20.5L20 3.5"/>',
    recon: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><path d="M12 12l6.4-6.4"/>',
    scan: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M20 20l-4.8-4.8"/><circle cx="10.5" cy="10.5" r="2.2"/>',
    research: '<path d="M9 3h6M10 3v6L4.5 18.5A1.7 1.7 0 006 21h12a1.7 1.7 0 001.5-2.5L14 9V3M7 15h10"/>',
    board: '<circle cx="12" cy="10" r="2"/><path d="M12 12v9M7.8 5.8a6 6 0 000 8.4M16.2 5.8a6 6 0 010 8.4M4.9 2.9a10 10 0 000 14.2M19.1 2.9a10 10 0 010 14.2"/>',
    encrypt: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7.5a4 4 0 018 0V11M9 16h.01M12 16h.01M15 16h.01"/>',
    efficient: '<path d="M3.5 17a9 9 0 1117 0"/><path d="M12 15l4.5-5"/><circle cx="12" cy="15" r="1.6"/>',
  };
  const skIco = (id) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SK[id] || ''}</svg>`;

  /* small SVG glyphs for the rising icons, drawn in a 20 × 20 box centred on 0,0 */
  const GLYPH = {
    infect: { bg: '#D7263D', fg: '#fff', d: '<path d="M0-6v12M-6 0h12" stroke-width="2.6"/>' },
    detect: { bg: '#FFC233', fg: '#0A0B0D', d: '<path d="M0-6v6" stroke-width="2.8"/><circle cx="0" cy="5" r="1.6" fill="#0A0B0D" stroke="none"/>' },
    isolate: { bg: '#4FC3F7', fg: '#0A0B0D', d: '<rect x="-5" y="-1" width="10" height="7" rx="1.5"/><path d="M-3-1v-2.5a3 3 0 016 0V-1"/>' },
    clean: { bg: '#4FC3F7', fg: '#0A0B0D', d: '<path d="M-5 0l3.5 3.5L5.5-4" stroke-width="2.4"/>' },
    patch: { bg: '#4FC3F7', fg: '#0A0B0D', d: '<path d="M0-6l6 2.5v3.5c0 3.5-2.6 5.6-6 6.5-3.4-.9-6-3-6-6.5v-3.5z"/>' },
    board: { bg: '#4FC3F7', fg: '#0A0B0D', d: '<path d="M0 6V-1M-4.5-5.5a6.5 6.5 0 000 9M4.5-5.5a6.5 6.5 0 010 9"/><circle cx="0" cy="-1" r="1.6" fill="#0A0B0D" stroke="none"/>' },
    mutate: { bg: '#FF4D5E', fg: '#0A0B0D', d: '<path d="M5-2.5A5.5 5.5 0 00-5-1M-5 2.5A5.5 5.5 0 005 1M5-6v4h-4M-5 6V2h4"/>' },
    learn: { bg: '#FF4D5E', fg: '#0A0B0D', d: '<path d="M-3 3.5h6M-2 6h4M0-6.5a4.5 4.5 0 00-2.8 8V3h5.6V1.5A4.5 4.5 0 000-6.5z"/>' },
    hush: { bg: '#FF4D5E', fg: '#0A0B0D', d: '<path d="M0-6v11M-4 1l4 4 4-4" stroke-width="2.4"/>' },
    notice: { bg: '#FFC233', fg: '#0A0B0D', d: '<path d="M-6.5 0C-4.6-3.4-2.4-4.6 0-4.6S4.6-3.4 6.5 0C4.6 3.4 2.4 4.6 0 4.6S-4.6 3.4-6.5 0z"/><circle r="1.8" fill="#0A0B0D" stroke="none"/>' },
    fail: { bg: '#3A3F48', fg: '#E8E6E3', d: '<path d="M-3.6-3.6l7.2 7.2M3.6-3.6l-7.2 7.2" stroke-width="2.4"/>' },
  };

  /* ---------- progress ----------
   * For now nothing survives a reload: progress lives in memory only, and anything an
   * earlier version saved is wiped when the page loads. */
  const KEY = 'wormlab.progress.v1';
  const fresh = () => ({ worm: {}, ai: { unlocked: 0, skills: [], best: {} }, cards: [] });
  let P = fresh();
  try { localStorage.removeItem(KEY); } catch (e) { /* storage unavailable */ }
  // skills: the start skills are owned from the beginning; the ones the worm learns by mutating join them.
  // The worm takes every owned skill into a level.
  const owns = (id) => WG.START_SKILLS.includes(id) || P.ai.skills.includes(id);
  const loadout = () => Object.keys(WG.SKILLS).filter(owns);
  const nextUp = (id) => !owns(id) && (!WG.SKILL_PARENT[id] || owns(WG.SKILL_PARENT[id]));
  const CLASS_ORDER = ['attack', 'stealth', 'recon', 'coord'];
  const clsIco = (c) => `<span class="ico cls-ico">${I['cls_' + c]}</span>`;
  const save = () => {}; // in memory only (see above)
  const wormLevels = WG.LEVELS.filter((l) => l.mode === 'worm');
  const aiLevels = WG.LEVELS.filter((l) => l.mode === 'aiWorm');

  /* ---------- landscape only ---------- */
  function tryLockLandscape() {
    try { if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {}); } catch (e) { /* not supported */ }
  }
  document.addEventListener('pointerdown', tryLockLandscape, { once: true });
  // the dashed focus ring on machines is for keyboard users: Tab turns it on, a tap or click turns it off
  document.addEventListener('keydown', (e) => { if (e.key === 'Tab') document.documentElement.classList.add('kbd'); });
  document.addEventListener('pointerdown', () => document.documentElement.classList.remove('kbd'));

  /* every button answers a tap: a ripple spreads from the finger */
  document.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('.btn, .pane, .level, .icon-btn, .tbtn, .tact, .seg-ctl button, .sk-tabs button');
    if (!b || b.disabled || reduceMotion) return;
    if (getComputedStyle(b).position === 'static') b.style.position = 'relative';
    const r = b.getBoundingClientRect(), d = 2.2 * Math.max(r.width, r.height);
    const wrap = document.createElement('span');
    wrap.className = 'rip-wrap';
    wrap.innerHTML = `<span class="rip" style="width:${d}px;height:${d}px;left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px"></span>`;
    b.appendChild(wrap);
    setTimeout(() => wrap.remove(), 600);
  });

  /* ---------- screen plumbing ---------- */
  let cleanup = null;
  function show(html, bind) {
    if (cleanup) { cleanup(); cleanup = null; }
    closeDrawer(true);
    closeMutate();
    app.innerHTML = html;
    app.scrollTop = 0;
    if (bind) cleanup = bind() || null;
  }
  /* Drawers slide in from the right (menus, confirmations). */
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
  const aiDeco = '<svg class="deco" viewBox="0 0 100 100" fill="none" stroke="#FF4D5E" stroke-width="2"><circle cx="50" cy="50" r="22"/><circle cx="50" cy="50" r="8" fill="#FF4D5E"/><path d="M50 28V14M50 86V72M28 50H14M86 50H72M34 34l-9-9M66 66l9 9M66 34l9-9M34 66l-9 9"/></svg>';

  function startScreen() {
    show(`
      <div class="screen start">
        <div class="top"><div class="logo"><b>WORM</b><i>LAB</i></div><span class="grow"></span>
          <button class="btn" id="skills">${skillsIco()} Skills</button>
          <button class="icon-btn" id="menu" aria-label="Menu">${I.menu}</button></div>
        <div class="panes">
          <button class="pane worm" id="go-worm">${wormDeco}<h3>Tutorial</h3></button>
          <button class="pane ai" id="go-ai">${aiDeco}<h3>AI-Worm</h3></button>
        </div>
      </div>`, () => {
      // the first time, the tutorial starts right away; after that, the level list
      $('#go-worm').onclick = () => { if (!P.tutorialSeen && WG.tutorial) { P.tutorialSeen = true; WG.tutorial.start(); } else wormLevelScreen(); };
      $('#go-ai').onclick = aiLevelScreen;
      $('#skills').onclick = () => skillsScreen(startScreen);
      $('#menu').onclick = menuDrawer;
    });
  }

  // icon, short label (game header), long label (how to play)
  const LEGEND = [
    ['printer', 'Printer', 'Printer / IoT'],
    ['router', 'Router', 'Router'],
    ['laptop', 'Laptop', 'Laptop / PC'],
    ['server1', 'Server', 'Server (mail, web, VPN …)'],
    ['server3', 'Backend', 'Backend server: every extra box doubles the compute'],
  ];
  function legendHtml(short) {
    return LEGEND.map(([k, s, l]) => `<span class="lg">${shapeIcon(k, 'grey')}${esc(short ? s : l)}</span>`).join('');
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
          <p>Grey machines are clean; <b class="blood">coloured</b> machines run your worm. The <b class="danger">yellow fill</b> of a machine is its suspicion: how close the defenders are to noticing it. Computing raises it, faster on higher settings and on closely watched machines; network activity (exploits, recon, board traffic, mail) adds more. When the machine is full, the defenders take it offline and the copy on it is lost. The <b>ring</b> around a selected machine shows its compute setting: one <span class="poison">segment</span> Low, two Medium, three High. Only <b>Lie low</b> lowers a machine's suspicion. An <span class="danger">eye</span> marks a watched segment: suspicion rises faster there.</p>
          <p>Top left: <b>${boltIco()} compute</b> connected right now, and your progress towards the level's goal. Top right: how many copies are running. When the defenders analyse a <b>strand</b> of your worm, a countdown with its name appears there; when it runs out, every copy of that strand is deleted. <b>Mutate</b> splits a cluster into two new strands: an analysis then only catches one half. Bottom: the defenders' <b>alert</b> level. It never goes back down. Tap it for details.</p>
          <p><b>Network segments</b> are the dashed boxes; routers sit between them. <b>Holes:</b> every vulnerability your worm knows has its own colour. A small dot on a clean machine means your worm could get in there with it; a hollow dot means the defenders have patched it. The legend at the top counts the machines still open. In AI-worm mode dots only show on machines whose vulnerabilities a copy has discovered, and a cluster only uses the holes it knows itself.</p>
          <p>Tap a machine to open its menu on the right. <b>AI-worm:</b> copies that reach a message board form a <b>cluster</b>: they share what they know and their compute, and you set one compute level for all of them (Low, Medium, High). A copy without a board is a cluster of one. <b>Lie low</b> works per machine; a board that lies low breaks its cluster up until it is done.</p>
          <p><b class="idea">Prompts.</b> A cluster that is waiting for you shows a bubble at its board for a moment, then a small brain badge. Tap one of its machines, pick a class and then any skill your worm has: it happens right away, at that machine or for the whole cluster. An attack asks for its target: tap it on the map. Then the cluster recharges: it gathers the skill's cost from its compute before its next prompt; then the bubble comes back. Big skills need more compute in the cluster and recharge longer.</p>
          <p><b>Skills</b> come in four classes: attack, stealth, reconnaissance and coordination. Your worm learns them by <b>Mutate</b>: pick one on the skill tree, and the cluster pays for it with its compute; each one needs the skill before it in the tree. <b>Skills</b> on the start screen shows what your worm has. Every skill beyond the six you start with makes your worm heavier: it draws suspicion sooner and copies itself less reliably.</p>
          <p><b class="poison">Red packets</b> are copies sharing compute with their message board: the busier the line, the more compute behind it. Once they know you are there, the defenders' firewall stops traffic between segments (<b class="ice">blue</b>); <b>Exploit firewall</b> punches a hole.</p>`);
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
        <div class="top"><button class="icon-btn" id="back" aria-label="Back">${I.back}</button><h2 class="blood">Tutorial</h2>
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
      on(app, '.level[data-id]', 'click', (b) => play(WG.LEVELS.find((l) => l.id === b.dataset.id)));
    });
  }

  function aiLevelScreen() {
    show(`
      <div class="screen">
        <div class="top"><button class="icon-btn" id="back" aria-label="Back">${I.back}</button><h2 class="poison">AI-Worm</h2>
          <p class="muted small grow">Reach a level's compute goal to unlock the next.</p>
          <button class="btn" id="shop">${skillsIco()} Skills</button></div>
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
        if (i <= P.ai.unlocked) play(aiLevels[i]);
      });
    });
  }

  /* ---------- skills: a tree per class; tap an icon for its title and description ---------- */
  // tidy tree: leaves side by side, parents centred above their children
  function skillTree(cls) {
    const ids = Object.keys(WG.SKILLS).filter((id) => WG.SKILLS[id].cls === cls);
    const kids = (id) => ids.filter((k) => WG.SKILL_PARENT[k] === id);
    const roots = ids.filter((id) => !WG.SKILL_PARENT[id] || !ids.includes(WG.SKILL_PARENT[id]));
    const pos = {};
    let leaf = 0, depth = 0;
    const place = (id, d) => {
      depth = Math.max(depth, d);
      const ch = kids(id);
      if (!ch.length) pos[id] = { x: leaf++, y: d };
      else { ch.forEach((c) => place(c, d + 1)); pos[id] = { x: (pos[ch[0]].x + pos[ch[ch.length - 1]].x) / 2, y: d }; }
    };
    roots.forEach((r) => place(r, 0));
    return { ids, pos, cols: Math.max(1, leaf), rows: depth + 1 };
  }
  // one class of the tree: lines and icons; st(id) is 'own', 'open' (can be learned next) or 'locked'
  function treeHTML(tab, sel, st) {
    const t = skillTree(tab);
    // slot size of the tree: shrink on short screens so every row stays visible
    const SY = Math.max(66, Math.min(96, Math.floor((innerHeight - 150) / t.rows))), SX = Math.max(76, Math.min(92, SY));
    const W = t.cols * SX, H = t.rows * SY;
    const xy = (id) => [(t.pos[id].x + 0.5) * SX, (t.pos[id].y + 0.5) * SY];
    const lines = t.ids.filter((id) => WG.SKILL_PARENT[id] && t.pos[WG.SKILL_PARENT[id]]).map((id) => {
      const [x1, y1] = xy(WG.SKILL_PARENT[id]), [x2, y2] = xy(id), my = (y1 + y2) / 2;
      return `<path class="${st(id) === 'own' ? 'own' : ''}" d="M${x1} ${y1}V${my}H${x2}V${y2}"/>`;
    }).join('');
    const nodes = t.ids.map((id) => {
      const [x, y] = xy(id), k = st(id);
      return `<button class="sk-node ${k} ${sel === id ? 'sel' : ''}" data-sk="${id}" style="left:${x}px;top:${y}px" aria-label="${esc(WG.SKILLS[id].name)}">${skIco(id)}${k === 'locked' ? `<span class="sk-lock">${I.lock}</span>` : ''}</button>`;
    }).join('');
    return `<div class="sk-tree" style="width:${W}px;height:${H}px"><svg class="sk-lines" width="${W}" height="${H}" aria-hidden="true">${lines}</svg>${nodes}</div>`;
  }
  const skTabs = (tab) => `<div class="sk-tabs" role="tablist">${CLASS_ORDER.map((c) => `<button role="tab" data-tab="${c}" aria-selected="${c === tab}">${clsIco(c)}<span>${esc(WG.SKILL_CLASSES[c].name)}</span></button>`).join('')}</div>`;
  const skInfo = (id) => `<div class="phead"><h3><span class="sk-big">${skIco(id)}</span>${esc(WG.SKILLS[id].name)}</h3><button class="icon-btn" data-unsel aria-label="Close">${I.close}</button></div>
          <p>${esc(WG.SKILLS[id].info)}</p>`;
  // between levels: what the worm has, and what it can learn next by mutating. Nothing to buy.
  function skillsScreen(back, tab = 'attack', sel = null) {
    const st = (id) => (owns(id) ? 'own' : nextUp(id) ? 'open' : 'locked');
    const render = () => `
      <div class="screen skills-screen">
        <div class="top"><button class="icon-btn" id="back" aria-label="Back">${I.back}</button><h2>${skillsIco()} Skills</h2></div>
        ${skTabs(tab)}
        <div class="sk-body">
          <div class="sk-area">${treeHTML(tab, sel, st)}</div>
          ${sel ? `<aside class="sk-detail">${skInfo(sel)}${owns(sel) ? '<div class="sk-buy"><span></span><span class="chip owned">Owned</span></div>' : ''}</aside>` : ''}
        </div>
      </div>`;
    const rerender = () => { app.innerHTML = render(); $('#back').onclick = back; };
    show(render(), () => {
      $('#back').onclick = back;
      on(app, '[data-tab]', 'click', (b) => { tab = b.dataset.tab; sel = null; rerender(); });
      on(app, '[data-sk]', 'click', (b) => { sel = sel === b.dataset.sk ? null : b.dataset.sk; rerender(); });
      on(app, '[data-unsel]', 'click', () => { sel = null; rerender(); });
    });
  }

  /* ---------- a level starts right away, on its map: INFECT, then the first machine ---------- */
  function play(level) {
    tryLockLandscape();
    startGame(level, level.mode === 'worm' ? { build: level.preset } : { skills: loadout() });
  }

  /* =====================================================================
   * Game screen: network graph, compute top left, detection bar at the
   * bottom, node menu and LLM prompts in a panel on the right.
   * ===================================================================== */
  let G = null;

  // heat colour: grey → yellow → red
  function heatColor(p) {
    const lerp = (a, b, t) => Math.round(a + (b - a) * t);
    const mix = (c1, c2, t) => `rgb(${lerp(c1[0], c2[0], t)},${lerp(c1[1], c2[1], t)},${lerp(c1[2], c2[2], t)})`;
    const g = [139, 145, 156], y = [255, 194, 51], r = [255, 77, 94];
    return p <= 50 ? mix(g, y, p / 50) : mix(y, r, (p - 50) / 50);
  }
  const ARC_GAP = 7;
  /* the compute ring: three segments from the top, clockwise; Low lights one, Medium two, High all three */
  function ringSegs(R) {
    const C = 2 * Math.PI * R, gap = 8, L = C / 3 - gap, off = (gap / 2 / C) * 360;
    return [0, 1, 2].map((i) => `<circle class="cseg s${i}" r="${R.toFixed(1)}" transform="rotate(${(-90 + i * 120 + off).toFixed(1)})" stroke-dasharray="${L.toFixed(1)} ${C.toFixed(1)}"/>`).join('');
  }
  const LIT = { low: 1, medium: 2, high: 3 };

  /* graph space for a stage of w × h pixels: bigger networks get more room */
  function layoutFor(scn, w, h) {
    const aspect = w && h ? w / h : 1.8;
    const count = scn.nodes.length;
    const minH = count > 20 ? 500 : count > 12 ? 420 : 380;
    const H = Math.round(Math.min(560, Math.max(minH, h || 0)));
    const W = Math.round(H * Math.min(3.2, Math.max(1.3, aspect)));
    return WG.buildGraph(scn, { W, H });
  }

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
        <g class="press"><g class="land">
        <circle class="arc-track" r="${R.toFixed(1)}"/>
        ${ringSegs(R)}
        <g class="icon" transform="scale(${sh.scale})">
          <path class="body" d="${sh.sil}"/>
          <rect class="fill" clip-path="url(#clip-${gn.icon})" x="${-sh.ext}" y="${sh.bottom}" width="${2 * sh.ext}" height="0" data-top="${sh.top}" data-bottom="${sh.bottom}"/>
          <path class="outline" d="${sh.line}"/>
          <path class="detail" d="${sh.detail}"/>
        </g>
        </g></g>
        <circle class="fog-ring" r="15"/>
        <text class="unknown-mark" y="5">?</text>
        <g class="cves"></g>
        <text class="nlabel" x="${gn.label.dx.toFixed(1)}" y="${gn.label.dy.toFixed(1)}" text-anchor="${gn.label.anchor}">${esc(gn.id)}</text>
        <g class="badge wat" transform="translate(${(sh.r * 0.85).toFixed(1)} ${(-sh.r * 0.85).toFixed(1)})"><circle r="7"/><path d="M-4 0C-2.8-2.1-1.5-2.8 0-2.8S2.8-2.1 4 0C2.8 2.1 1.5 2.8 0 2.8S-2.8 2.1-4 0z"/></g>
        <g class="badge brn" transform="translate(${(sh.r * 0.85 + 15).toFixed(1)} ${(-sh.r * 0.85).toFixed(1)})"><circle r="7"/><path transform="translate(-4.8 -4.6) scale(.4)" d="M9 4a3 3 0 00-3 3 3 3 0 00-2 5 3 3 0 002 5 3 3 0 006 1V5a3 3 0 00-3-1zM15 4a3 3 0 013 3 3 3 0 012 5 3 3 0 01-2 5 3 3 0 01-6 1"/></g>
        <g class="badge det" transform="translate(${(sh.r * 0.85).toFixed(1)} ${(-sh.r * 0.85).toFixed(1)})"><circle r="7"/><path d="M0-3.5v3.6M0 2.6v.4"/></g>
        <g class="badge low" transform="translate(${(-sh.r * 0.85).toFixed(1)} ${(sh.r * 0.85).toFixed(1)})"><circle r="7"/><path transform="translate(-5.4 -5.4) scale(.45)" d="M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z"/></g>
        <g class="badge adm" transform="translate(${(sh.r * 0.85).toFixed(1)} ${(sh.r * 0.85).toFixed(1)})"><circle r="7"/><path d="M-4 3l-.8-5.2 2.6 1.9L0-4l2.2 3.7 2.6-1.9L4 3z"/></g>
        <g class="badge brd" transform="translate(${(-sh.r * 0.85).toFixed(1)} ${(-sh.r * 0.85).toFixed(1)})"><circle r="7"/><path d="M0 4V0M-2.8-3.2a4 4 0 000 5.4M2.8-3.2a4 4 0 010 5.4"/></g>
        ${gn.isRouter ? `<g class="badge fwb" transform="translate(${(-sh.r * 0.95).toFixed(1)} ${(sh.r * 0.8).toFixed(1)})"><circle r="9"/><path d="M0-5.6l4.4 1.7v2.9c0 2.9-1.9 4.8-4.4 5.9-2.5-1.1-4.4-3-4.4-5.9v-2.9z"/></g>` : ''}
      </g>`;
    }).join('');
    return `<svg id="graph" class="graph" viewBox="0 0 ${graph.W} ${graph.H}" preserveAspectRatio="xMidYMid meet" aria-label="Network graph">
      <defs>${clips}<radialGradient id="glowG"><stop offset="0" style="stop-color:var(--cap-light);stop-opacity:.9"/><stop offset=".5" style="stop-color:var(--cap);stop-opacity:.42"/><stop offset="1" style="stop-color:var(--cap);stop-opacity:0"/></radialGradient></defs>
      <g class="segs">${segs}</g><g class="edges">${edges}</g><g id="comm"></g><g id="orders"></g><g id="gest"></g><g class="nodes">${nodes}</g><g id="fx"></g><g id="bubbles"></g><g id="pops"></g></svg>`;
  }

  function startGame(level, opts) {
    const sim = new WG.Sim(level, opts);
    sim.seenCards = new Set(P.cards); // each teaching card shows once ever
    const isAI = level.mode === 'aiWorm';
    G = { sim, graph: null, isAI, pan: 0, aspect: 0, speed: isAI ? 1 : 2, panel: null, panelKey: '', panelAt: 0, pointerInPanel: false, teachOpen: false, menuOpen: false,
      prev: {}, bank: {}, nextEarn: {}, lastEarned: 0, raf: 0, last: 0, acc: 0, bubbles: {}, orders: {}, gest: null, noClickUntil: 0, packets: [], paths: {}, commAcc: {}, goalShown: false, cveIdx: {}, cveKey: '',
      hold: { cap: {}, known: {}, scan: {} }, fxActive: {}, knownSeen: sim.ai ? new Set(sim.ai.known) : null, capLanding: 0, playerCap: null, lastShake: 0,
      opening: { id: level.entry[0] } };
    // until the first tap the map shows patient zero clean (and, for an AI-worm, nothing it would see)
    G.hold.cap[level.entry[0]] = Infinity;
    if (sim.ai) for (const id of sim.ai.known) if (id !== level.entry[0]) G.hold.known[id] = Infinity;
    for (const n of Object.values(sim.nodes)) { G.prev[n.id] = snap(sim, n); G.fxActive[n.id] = sim.active(n); }
    for (const v of sim.malware.exploits) cveColor(v);
    show(`
      <div class="game ${isAI ? 'ai' : 'worm'}" id="game">
        <header class="hud">
          <div class="compute" title="Compute connected right now (CU per day)">
            <span class="ico poison">${I.bolt}</span><b id="rate">0</b>
            <div class="goal" id="goal"><div class="track"><i id="goal-fill"></i></div><span id="goal-txt"></span></div>
          </div>
          <div class="legend"><span class="cve-legend" id="cves" aria-label="Holes the worm knows: machines still open"></span></div>
          <div class="ctrl">
            <span class="worms" id="worms" title="Copies running now">${I.worm}<b id="wcount">1</b></span>
            <span class="day" id="day">Day 1</span>
            <button class="icon-btn" id="leave" aria-label="Leave level">${I.exit}</button>
          </div>
        </header>
        <main class="stage">
          <div class="graph-wrap" id="graph-wrap"></div>
          <div class="strands" id="strands"></div>
          <aside class="panel" id="panel" aria-live="polite" hidden></aside>
        </main>
        <footer class="detect" id="detect" role="button" tabindex="0" aria-label="Defenders: details">
          <span class="lbl">Defenders</span>
          <span class="state-chip s0" id="det-state">${esc(WG.STAGE_NAMES[0])}</span>
          <div class="abar"><i id="det-fill"></i>${T.alertAt.slice(1).map((v) => `<b style="left:${v}%"></b>`).join('')}</div>
        </footer>
        <div class="strip" id="strip" aria-live="polite" hidden></div>
      </div>`, () => {
      mountGraph();
      const svg = $('#graph-wrap');
      // a press, a tap, a hold, a swipe: see the gestures below
      svg.addEventListener('pointerdown', gestDown);
      svg.addEventListener('contextmenu', (e) => { if (e.target.closest('[data-node]')) e.preventDefault(); }); // a long press is a hold here
      for (const ev of ['pointerup', 'pointercancel']) svg.addEventListener(ev, unpressAll);
      on(svg, '[data-bubble]', 'click', (b) => tapNode(b.dataset.bubble));
      svg.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        const b = e.target.closest('[data-bubble]'), g = e.target.closest('[data-node]');
        if (G && G.opening) return;
        if (b) { e.preventDefault(); tapNode(b.dataset.bubble); } else if (g) { e.preventDefault(); tapNode(g.dataset.node); }
      });
      $('#leave').onclick = leaveDrawer;
      const det = $('#detect');
      det.onclick = () => openPanel({ mode: 'defense' });
      det.onkeydown = (e) => { if (G && !G.opening && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openPanel({ mode: 'defense' }); } };
      const panel = $('#panel'), strip = $('#strip');
      on(panel, '[data-pclose]', 'click', () => closePanel());
      on(strip, '[data-set]', 'click', (b) => { if (!G || !G.isAI) return; const n = G.sim.nodes[b.dataset.for], c = n && G.sim.active(n) && G.sim.clusterFor(n); if (c) G.sim.setSetting(c.id, b.dataset.set); renderPanel(true); });
      for (const el of [panel, strip]) el.addEventListener('pointerdown', () => { if (G) G.pointerInPanel = true; });
      // the opening: only INFECT (and leaving) take a tap
      $('#game').addEventListener('click', (e) => {
        if (!G || !G.opening || e.target.closest('#leave, #infect')) return;
        e.stopPropagation();
      }, true);
      // the click the browser sends after a hold or a swipe is not a tap
      $('#game').addEventListener('click', (e) => { if (G && G.noClickUntil > now()) { e.stopPropagation(); e.preventDefault(); } }, true);
      $('#game').addEventListener('click', (e) => {
        if (!G) return;
        const st = e.target.closest('[data-strand]');
        if (st) { G.strandView = G.strandView === st.dataset.strand ? null : st.dataset.strand; if (G.strandView && G.panel) closePanel(); render(); return; }
        if (G.strandView && !e.target.closest('#panel')) { G.strandView = null; render(); }
        if (!G.panel) return;
        if (e.target.closest('#panel, #strip, [data-node], [data-bubble], #detect, button')) return;
        closePanel();
      });
      $('#game').addEventListener('keydown', (e) => { const st = e.target.closest && e.target.closest('[data-strand]'); if (st && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); st.click(); } });
      const onEsc = (e) => {
        if (e.key !== 'Escape' || !G || drawer || G.teachOpen) return;
        if (mutateEl) closeMutate(); else if (G.gest) gestEnd(false); else if (G.panel) closePanel();
      };
      document.addEventListener('keydown', onEsc);
      window.addEventListener('pointerup', onPointerUp);
      const vis = () => { if (G) G.last = performance.now(); }; // no catch-up burst after the tab was hidden
      document.addEventListener('visibilitychange', vis);
      let rt = 0;
      const resize = () => { clearTimeout(rt); rt = setTimeout(() => { if (G) mountGraph(); }, 150); };
      window.addEventListener('resize', resize);
      G.last = performance.now();
      G.raf = requestAnimationFrame(frame);
      opening();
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
    if (G.gest) gestEnd(false);
    G.graph = layoutFor(G.sim.scn, w, h);
    G.aspect = aspect;
    GV.id = null; GV.gk = "";
    wrap.innerHTML = graphSvg(G.sim, G.graph);
    G.bubbles = {}; G.packets = []; G.paths = {};
    applyPan();
    if (G.opening && G.opening.marks) G.opening.marks();
  }
  /* the map stays put: the strip and the defenders' panel float over it */
  function applyPan() {
    const svg = $('#graph');
    if (!svg) return;
    G.pan = 0;
    svg.style.transform = '';
  }
  function onPointerUp() { if (G) setTimeout(() => { if (G) G.pointerInPanel = false; }, 0); }

  // The game runs at one fixed pace; it waits for the first infection and pauses for teaching cards, the leave dialog and a hidden tab.
  function paused() { return !G || !!G.opening || G.teachOpen || G.menuOpen || document.hidden; }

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
      runOrders();
    }
    render();
    stepSelector(dt);
    stepGest(dt);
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
    return { inf: n.infection, active: sim.active(n), patched: n.patched.size, board: !!n.board, strand: n.strand, knows: n.knows ? n.knows.size : 0, heat: n.heat, known: sim.isKnown(n) };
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
    // top right: copies running now, and a countdown per strand the defenders analyse
    $('#day').textContent = `Day ${Math.floor(sim.day) + 1}`;
    const act = sim.activeNodes();
    $('#wcount').textContent = act.filter((n) => vActive(sim, n)).length;
    renderStrands(sim, act);
    // bottom: the alert level, one bar with a marker per stage (it never goes back)
    $('#det-fill').style.width = Math.min(100, d.alert).toFixed(1) + '%';
    if (G.lastStage !== d.stage) {
      const chip = $('#det-state');
      chip.className = 'state-chip s' + d.stage;
      chip.textContent = WG.STAGE_NAMES[d.stage];
      if (G.lastStage !== undefined && !reduceMotion) { const el = $('#detect'); el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
      G.lastStage = d.stage;
    }

    $('#game').classList.toggle('opening', !!G.opening);
    const known = wormKnows(sim);
    watchFx(sim);
    renderCves(sim, known);
    renderGraph(known);
    renderOrders();
    renderPops();
    renderBubbles();
    if (G.panel && performance.now() - G.panelAt > 250) renderPanel();
    if (!G.teachOpen && !G.opening && sim.cards.length) teachCard(sim.cards.shift());
  }

  /* a countdown per strand under analysis: when it runs out, every copy of that strand is deleted */
  function renderStrands(sim, act) {
    const rows = Object.entries(sim.def.analyses).map(([name, a]) => ({ name, left: sim.remaining(a), copies: act.filter((m) => m.strand === name).length }));
    const el = $('#strands');
    const key = rows.map((r) => r.name).join('|');
    if (el.dataset.key !== key) {
      el.dataset.key = key;
      el.innerHTML = rows.map((r) => `<div class="strand" data-strand="${esc(r.name)}" role="button" tabindex="0" aria-label="Show the copies of strand ${esc(r.name)}"><span class="sn">${esc(r.name)}</span><div class="track"><i></i></div><b>${I.worm}<span class="sc"></span></b></div>`).join('');
    }
    rows.forEach((r, i) => {
      const row = el.children[i];
      row.querySelector('i').style.width = (r.left * 100).toFixed(1) + '%';
      row.querySelector('.sc').textContent = r.copies;
      row.classList.toggle('low', r.left < 0.2);
      row.classList.toggle('on', G.strandView === r.name);
    });
    if (G.strandView && !rows.some((r) => r.name === G.strandView)) G.strandView = null; // its analysis is over
  }

  /* ---------- attack vectors: one colour per vulnerability the worm knows ----------
   * Clean machines show a pip for every hole the worm could use there (hollow once patched);
   * the legend counts the machines still open per vulnerability. Colours avoid the map's
   * meanings (red = worm, yellow = danger, blue = defenders, purple = prompts). */
  const CVE_COLORS = ['#FF9F45', '#36D6B5', '#8C9BFF', '#F2EEE6', '#FF8FB8', '#C8A27A', '#B7E46B'];
  function wormKnows(sim) {
    const out = new Set();
    for (const n of sim.activeNodes()) if (n.knows) for (const v of n.knows) out.add(v);
    return out;
  }
  function cveColor(vid) {
    if (!(vid in G.cveIdx)) G.cveIdx[vid] = Object.keys(G.cveIdx).length;
    const i = G.cveIdx[vid] % CVE_COLORS.length;
    return `var(--hole${i}, ${CVE_COLORS[i]})`; // a style can swap the hole colours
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
        if (!sim.isKnown(n) || !sim.isScanned(n) || !n.stack.includes(sim.vulns[vid].software)) continue;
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
    if (!vKnown(sim, n)) return 'unknown';
    if (vActive(sim, n)) return 'captured';
    if (sim.active(n)) return 'clean'; // the worm is still on its way
    if (n.infection === 'isolated' || !n.online) return 'isolated'; // taken offline for inspection, or shut down
    return 'clean';
  }

  function renderGraph(known) {
    const sim = G.sim;
    // a strand's copies stand out while its countdown is open; a copy held with its fan open stays lit
    const sv = G.strandView || null;
    $('#game').classList.toggle('clview', !!sv);
    const held = G.gest && G.gest.phase === 'fan' ? G.gest.id : null;
    for (const g of app.querySelectorAll('#graph [data-node]')) {
      const n = sim.nodes[g.dataset.node];
      const st = nodeState(sim, n);
      const act = vActive(sim, n); // the worm runs there, and the map shows it already
      const sel = G.panel && G.panel.mode === 'node' && G.panel.id === n.id;
      const s = st === 'unknown' || !act ? 0 : Math.min(100, n.heat);
      const fw = sim.ai && sim.def.firewall && G.graph.byId[n.id].isRouter ? (sim.hasHole(n) ? ' fw fw-open' : ' fw') : '';
      const watched = act && sim.watched(n) ? ' watched' : '';
      const waits = sim.ai && act && waitsBadge(n) ? ' waits' : '';
      const clm = act && sv && n.strand === sv ? ' clm' : '';
      const low = sim.ai && act && sim.lyingLow(n) ? ' low' : '';
      const run = st.startsWith('captured') ? ` run l${sim.mode !== 'aiWorm' ? 3 : sim.lyingLow(n) ? 0 : LIT[n.setting] || 0}` : '';
      const cls = `nd ${st}${run}${sel ? ' sel' : ''}${n.board && act ? ' board' : ''}${n.admin && act ? ' admin' : ''}${s >= 1 ? ' hot' : ''}${s >= 66 ? ' sus-hi' : ''}${fw}${watched}${waits}${clm}${low}${held === n.id ? ' held' : ''}`;
      if (g.getAttribute('class') !== cls) g.setAttribute('class', cls);
      // heat fill: the icon fills up with red as a detection gets more likely
      const frac = st.startsWith('captured') ? s / 100 : 0;
      const rect = g.querySelector('.fill');
      const top = +rect.dataset.top, bottom = +rect.dataset.bottom;
      const h = (bottom - top + 2) * frac;
      rect.setAttribute('y', (bottom + 1 - h).toFixed(1));
      rect.setAttribute('height', h.toFixed(1));
      // attack vectors: holes the worm knows on machines it has not taken yet
      const holes = st === 'clean' && known && vScanned(sim, n) ? holesOn(sim, n, known) : [];
      const hk = holes.map((h) => h[0] + (h[1] ? '-' : '+')).join();
      if (g.dataset.holes !== hk) { g.dataset.holes = hk; g.querySelector('.cves').innerHTML = pipsSvg(G.graph.byId[n.id], holes); }
    }
    // edges: red where both ends run the worm, faded towards unknown machines
    for (const line of app.querySelectorAll('#graph [data-edge]')) {
      const e = G.graph.edges[+line.dataset.edge];
      const a = sim.nodes[e.a], b = sim.nodes[e.b];
      const comm = G.commEdges && G.commEdges.has(e.a < e.b ? e.a + '|' + e.b : e.b + '|' + e.a);
      const cls = `edge ${e.type}${vActive(sim, a) && vActive(sim, b) ? ' hot' : ''}${comm ? ' comm' : ''}${!vKnown(sim, a) || !vKnown(sim, b) ? ' fog' : ''}`;
      if (line.getAttribute('class') !== cls) line.setAttribute('class', cls);
    }
  }

  /* ---------- effects: captures, discovery, scans (visual only; the engine has already decided) ----------
   * A capture: a red dot travels from the infecting machine along the links, then the machine
   * is hit (rings, sparks, a squash, a subtle shake). Until the dot lands the machine still looks
   * clean ("holds"). Discovery: radar rings; machines show what they are as the wave reaches
   * them. Scanning: probe dots travel to every machine; its holes appear when the probe lands. */
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);
  const easeGentle = (t) => 1 - (1 - t) * (1 - t); // a steadier ease-out, for the radar
  const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const easeInOutQuad = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  const easeBack = (t) => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
  function tween(ms, fn, ease = easeOut) {
    return new Promise((res) => {
      if (reduceMotion || ms <= 0) { fn(1); res(); return; }
      const t0 = performance.now();
      const tick = (now) => { const t = Math.max(0, Math.min(1, (now - t0) / ms)); fn(ease(t)); if (t < 1) requestAnimationFrame(tick); else res(); };
      requestAnimationFrame(tick);
    });
  }
  const svgEl = (tag, attrs) => { const el = document.createElementNS(SVGNS, tag); for (const k in attrs) el.setAttribute(k, attrs[k]); return el; };
  const fxLayer = () => app.querySelector('#fx');
  const nodeEl = (id) => app.querySelector(`#graph [data-node="${id}"]`);
  const now = () => performance.now();
  // what the map shows: the engine's state, minus what is still on its way
  const vActive = (sim, n) => sim.active(n) && !(G.hold.cap[n.id] > now());
  const vKnown = (sim, n) => sim.isKnown(n) && !(G.hold.known[n.id] > now());
  const vScanned = (sim, n) => sim.isScanned(n) && !(G.hold.scan[n.id] > now());

  function fxRing(x, y, r0, r1, cls, ms, w = 3, ease = easeOut) {
    const L = fxLayer();
    if (!L || reduceMotion) return;
    const c = svgEl('circle', { cx: x.toFixed(1), cy: y.toFixed(1), r: r0, class: 'tring ' + cls, 'stroke-width': w });
    L.appendChild(c);
    tween(ms, (t) => { c.setAttribute('r', (r0 + (r1 - r0) * t).toFixed(1)); c.setAttribute('stroke-width', (w * (1 - t) + 0.2).toFixed(2)); c.setAttribute('opacity', (1 - t).toFixed(3)); }, ease).then(() => c.remove());
  }
  function fxSparks(x, y, count) {
    const L = fxLayer();
    if (!L || reduceMotion) return;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.4, d = 28 + Math.random() * 34;
      const p = svgEl('circle', { cx: x, cy: y, r: (1.6 + Math.random() * 2).toFixed(1), class: 'tspark blood' });
      L.appendChild(p);
      tween(480 + Math.random() * 240, (t) => { p.setAttribute('cx', (x + Math.cos(a) * d * t).toFixed(1)); p.setAttribute('cy', (y + Math.sin(a) * d * t + 10 * t * t).toFixed(1)); p.setAttribute('opacity', (1 - t).toFixed(3)); }).then(() => p.remove());
    }
  }
  // a dot along a path of machines; resolves when it arrives (graph units per second)
  function fxTravel(ids, cls, trail, speed, r) {
    const pts = ids.map((id) => G.graph.byId[id]).filter(Boolean);
    let total = 0;
    const segs = [];
    for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); segs.push({ a: pts[i - 1], b: pts[i], l, s: total }); total += l; }
    const ms = Math.max(320, Math.min(1300, (total / speed) * 1000));
    const L = fxLayer();
    if (!L || reduceMotion || !segs.length) return { ms: 0, done: Promise.resolve() };
    const dot = svgEl('circle', { class: cls, r, cx: pts[0].x, cy: pts[0].y });
    L.appendChild(dot);
    let last = 0;
    const done = tween(ms, (t) => {
      const d = t * total, sg = segs.find((s) => d <= s.s + s.l) || segs[segs.length - 1];
      const u = sg.l ? Math.min(1, (d - sg.s) / sg.l) : 1;
      const x = sg.a.x + (sg.b.x - sg.a.x) * u, y = sg.a.y + (sg.b.y - sg.a.y) * u;
      dot.setAttribute('cx', x.toFixed(1)); dot.setAttribute('cy', y.toFixed(1));
      if (t - last > 0.05) { last = t; const tr = svgEl('circle', { class: trail, cx: x.toFixed(1), cy: y.toFixed(1), r: (r * 0.7).toFixed(1) }); L.appendChild(tr); setTimeout(() => tr.remove(), 500); }
    }, easeInOut).then(() => dot.remove());
    return { ms, done };
  }
  // squash or pop a machine's icon (scale relative to its own)
  function fxIcon(id, ms, k) {
    const el = nodeEl(id), gn = G.graph.byId[id];
    if (!el || !gn || reduceMotion) return Promise.resolve();
    const icon = el.querySelector('.icon'), s = WG.shapeOf(gn.icon).scale;
    return tween(ms, (t) => icon.setAttribute('transform', `scale(${(s * k(t)).toFixed(3)})`), (t) => t).then(() => icon.setAttribute('transform', `scale(${s})`));
  }
  function fxShake(strong) {
    const el = app.querySelector('#game');
    if (!el || reduceMotion || now() - G.lastShake < 900) return;
    G.lastShake = now();
    el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake');
    if (strong) { el.classList.add('hit'); setTimeout(() => el.classList.remove('hit'), 700); }
  }

  /* ---------- selection with weight ----------
   * When a machine's menu opens, its compute ring builds itself: the three segments sweep round from the
   * top, and the machine grows in step with them (from wherever it is, still sunk from the press). When the ring
   * closes, the machine takes the weight and squashes, and a red wave goes out. Tapping it again replays it.
   * Letting go plays it backwards: the ring unwinds to the top, last segment first, and the machine shrinks
   * back in step. Stepped with the frame. */
  const SEL = { id: null, ap: 1, landed: true, retap: false, press: null, segs: [], base: null };
  const BUILD_MS = 230, UNWIND_MS = 200;
  const UNW = []; // machines being let go: { id, press, segs, ap, run, wait }
  const BOOP = []; // machines tapped without a menu: they grow, land and let go again: { id, press, ap, base }
  // a tap on a machine: a copy of the worm opens its menu; any other machine only answers with the animation
  function tapNode(id) {
    if (!G) return;
    const n = G.sim.nodes[id];
    if (n && vActive(G.sim, n)) { openPanel({ mode: 'node', id }); return; }
    if (G.panel) closePanel(); // like any tap outside the menu
    boop(id);
  }
  function boop(id) {
    const el = nodeEl(id), press = el && el.querySelector('.press');
    if (!press) return;
    if (reduceMotion) { landFx(id, false); return; }
    for (const list of [BOOP, UNW]) for (let i = list.length - 1; i >= 0; i--) if (list[i].id === id) { if (list === UNW) unwound(list[i]); list.splice(i, 1); }
    const m = /matrix\(([^)]+)\)/.exec(getComputedStyle(press).transform);
    const v = m ? m[1].split(',').map(Number) : [1, 0, 0, 1, 0, 0];
    press.style.transition = 'none';
    BOOP.push({ id, press, ap: 0, base: { s: v[0], y: v[5] } });
  }
  const LIFT = { s: 1.07, y: -2 }; // the chosen machine grows to this while its ring builds
  // where the machine's growth starts: read when the menu opens, before it is marked selected
  function growFrom(id) {
    const pr = nodeEl(id) && nodeEl(id).querySelector('.press');
    const m = pr && /matrix\(([^)]+)\)/.exec(getComputedStyle(pr).transform);
    const v = m ? m[1].split(',').map(Number) : [1, 0, 0, 1, 0, 0];
    SEL.base = { s: v[0], y: v[5] };
    if (SEL.id === id) Object.assign(SEL, { ap: 0, landed: false, retap: true }); // the same machine again
  }
  function selParts(id) {
    const el = nodeEl(id);
    SEL.press = el && el.querySelector('.press');
    SEL.segs = el ? [...el.querySelectorAll('.cseg')].map((c, i) => {
      const [L, C] = c.getAttribute('stroke-dasharray').split(' ').map(Number);
      return { c, L, C, at: (i * C) / 3 + (C / 3 - L) / 2 }; // segment i starts after its share of the gap
    }) : [];
  }
  function selRestore() {
    if (SEL.press) SEL.press.style.transform = '';
    for (const g of SEL.segs) { g.c.setAttribute('stroke-dasharray', `${g.L} ${g.C}`); g.c.style.opacity = ''; }
  }
  // the ring's segments drawn up to e (0 … 1 of the circle, from the top, clockwise)
  function drawSegs(segs, e, done) {
    for (const g of segs) {
      const vis = done ? g.L : Math.max(0, Math.min(g.L, e * g.C - g.at));
      g.c.setAttribute('stroke-dasharray', `${vis.toFixed(2)} ${g.C}`);
      g.c.style.opacity = vis < 0.4 ? '0' : ''; // no round-cap dot before it starts
    }
  }
  function unwound(u) {
    u.press.style.transform = ''; u.press.style.transition = '';
    for (const g of u.segs) { g.c.setAttribute('stroke-dasharray', `${g.L} ${g.C}`); g.c.style.opacity = ''; g.c.style.display = ''; }
  }
  // the selected machine is let go: its ring unwinds from where it got to
  function letGo() {
    const press = SEL.press;
    if (!SEL.id || !press || !press.isConnected || reduceMotion) { selRestore(); return; }
    const run = press.parentNode.classList.contains('run');
    if (run) for (const g of SEL.segs) g.c.style.display = 'block'; // it is no longer selected: keep the ring up while it unwinds
    press.style.transition = 'none'; // shrink exactly in step with the ring, not on the CSS spring
    UNW.push({ id: SEL.id, press, segs: SEL.segs, ap: Math.min(1, SEL.ap), run });
  }
  function stepSelector(dt) {
    if (!G || !G.graph) return;
    const p = G.panel, id = p && p.mode === 'node' && G.graph.byId[p.id] ? p.id : null;
    if (id !== SEL.id) {
      letGo();
      // picked again while it was still unwinding: build on from there
      const k = UNW.findIndex((u) => u.id === id);
      const ap = k >= 0 ? UNW[k].ap : 0;
      if (k >= 0) { unwound(UNW[k]); UNW.splice(k, 1); }
      Object.assign(SEL, { id, ap, landed: false, retap: false, press: null, segs: [] });
      if (id) { if (!SEL.base) SEL.base = { s: 1, y: 0 }; selParts(id); }
    }
    // a tap without a menu: grow as if selected, squash at the top, hold for the squash, then let go
    for (let i = BOOP.length - 1; i >= 0; i--) {
      const b = BOOP[i];
      if (!b.press.isConnected) { BOOP.splice(i, 1); continue; }
      b.ap = Math.min(1, b.ap + dt / BUILD_MS);
      const e = easeInOutQuad(b.ap);
      b.press.style.transform = `translateY(${(b.base.y + (LIFT.y - b.base.y) * e).toFixed(2)}px) scale(${(b.base.s + (LIFT.s - b.base.s) * e).toFixed(4)})`;
      if (b.ap >= 1) { BOOP.splice(i, 1); landFx(b.id, false); UNW.push({ id: b.id, press: b.press, segs: [], ap: 1, run: false, wait: 320 }); }
    }
    for (let i = UNW.length - 1; i >= 0; i--) {
      const u = UNW[i];
      if (!u.press.isConnected) { UNW.splice(i, 1); continue; }
      if (u.wait > 0) { u.wait -= dt; continue; }
      u.ap = Math.max(0, u.ap - dt / UNWIND_MS);
      const e = easeInOutQuad(u.ap);
      if (u.run) drawSegs(u.segs, e, false);
      u.press.style.transform = `translateY(${(LIFT.y * e).toFixed(2)}px) scale(${(1 + (LIFT.s - 1) * e).toFixed(4)})`;
      if (u.ap <= 0) { unwound(u); UNW.splice(i, 1); }
    }
    if (!id) return;
    if (SEL.press && !SEL.press.isConnected) { selParts(id); SEL.ap = 1; SEL.landed = true; } // the map was redrawn
    if (reduceMotion) { if (!SEL.landed) { SEL.landed = true; selRestore(); } return; }
    if (SEL.ap < 1) SEL.ap = Math.min(1, SEL.ap + dt / BUILD_MS);
    const e = easeInOutQuad(SEL.ap);
    drawSegs(SEL.segs, e, SEL.ap >= 1); // the ring: each segment draws in once the sweep reaches it
    // the machine grows with it, unless a finger is pressing it down (CSS sinks it then)
    if (SEL.press) {
      if (SEL.press.parentNode.hasAttribute('data-pressed')) SEL.press.style.transform = '';
      else {
        const b = SEL.base || { s: 1, y: 0 };
        SEL.press.style.transform = `translateY(${(b.y + (LIFT.y - b.y) * e).toFixed(2)}px) scale(${(b.s + (LIFT.s - b.s) * e).toFixed(4)})`;
      }
    }
    if (!SEL.landed && SEL.ap >= 1) { SEL.landed = true; landFx(id, SEL.retap); }
  }
  // the machine takes the ring's weight: a squash from the ground up, a faint wave, a tick on phones
  function landFx(id, light) {
    const el = nodeEl(id), gn = G.graph.byId[id];
    if (!el || !gn) return;
    const land = el.querySelector('.land'), k = light ? 0.6 : 1;
    if (land && land.animate) land.animate([
      { transform: 'scale(1, 1)' },
      { transform: `scale(${1 + 0.13 * k}, ${1 - 0.17 * k})`, offset: 0.25 },
      { transform: `scale(${1 - 0.05 * k}, ${1 + 0.08 * k})`, offset: 0.55 },
      { transform: `scale(${1 + 0.02 * k}, ${1 - 0.02 * k})`, offset: 0.8 },
      { transform: 'scale(1, 1)' },
    ], { duration: 460, easing: 'ease-out' });
    const R = WG.shapeOf(gn.icon).r + ARC_GAP;
    fxRing(gn.x, gn.y, R, R + 22 * k + 6, 'sel-wave', 520, 2);
    buzz(light ? 4 : 8);
  }

  /* ---------- touch gestures on the map ----------
   * Tap: a copy of the worm is picked (its ring builds, the strip shows its numbers); any other machine only
   * bounces. An AI-worm's copies also take a hold and a swipe:
   * - Hold: the copy glows. Hold on: the rest of the map darkens and the skill classes fan out above it. Swipe
   *   onto a class, then onto one of its skills, and let go to run it; let go anywhere else and nothing happens.
   * - Swipe towards a machine its cluster could attack: the glow follows the finger and snaps onto it. Let go
   *   there and the cluster attacks it from then on (the orders above).
   * - Swipe onto another copy: from then on only copies count, and every one the finger passes is picked. Let
   *   go and they relay to the first copy, which becomes a message board: one cluster. */
  const SLOP = 10, GLOW_MS = 160, FAN_MS = 520;
  const FAN_CLS = ['attack', 'stealth', 'recon'];
  const CLS_SHORT = { attack: 'Attack', stealth: 'Stealth', recon: 'Recon', coord: 'Coordination' };
  const AIMED = new Set(['exploit', 'prompt']); // attacks: by a swipe onto the target
  const GV = { id: null, glow: 0, orb: 0, ox: null, oy: 0, or: 20, snap: null, group: [], gk: '' }; // the glow on the map, fading after the gesture
  let fanEl = null, capEl = null;
  function unpressAll() { for (const g of app.querySelectorAll('#graph [data-pressed]')) g.removeAttribute('data-pressed'); }
  function gestDown(e) {
    const g = e.target.closest('[data-node]');
    if (!g || !G || G.gest || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const id = g.dataset.node;
    if (G.opening) return;
    unpressAll(); g.setAttribute('data-pressed', ''); // it sinks under the finger
    const live = G.isAI && vActive(G.sim, G.sim.nodes[id]);
    const gs = G.gest = { id, pid: e.pointerId, sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY, phase: 'press', live, glow: false,
      snap: null, group: null, cls: null, item: null, timers: [] };
    if (live) {
      gs.timers.push(setTimeout(() => { if (G && G.gest === gs && gs.phase === 'press') gs.glow = true; }, GLOW_MS));
      gs.timers.push(setTimeout(() => { if (G && G.gest === gs && gs.phase === 'press') openFan(gs); }, FAN_MS));
    }
    window.addEventListener('pointermove', gestMove);
    window.addEventListener('pointerup', gestUp);
    window.addEventListener('pointercancel', gestCancel);
  }
  function gestMove(e) {
    const gs = G && G.gest;
    if (!gs || e.pointerId !== gs.pid) return;
    gs.x = e.clientX; gs.y = e.clientY;
    if (gs.phase === 'press') {
      if (Math.hypot(gs.x - gs.sx, gs.y - gs.sy) < SLOP) return;
      for (const t of gs.timers) clearTimeout(t);
      unpressAll();
      gs.phase = gs.live ? 'swipe' : 'off'; // only copies of the worm swipe
      gs.glow = gs.live;
    }
    if (gs.phase === 'swipe') swipeAt(gs);
    else if (gs.phase === 'fan') fanAt(gs);
  }
  function gestUp(e) { const gs = G && G.gest; if (gs && e.pointerId === gs.pid) gestEnd(true); }
  function gestCancel(e) { const gs = G && G.gest; if (gs && e.pointerId === gs.pid) gestEnd(false); }
  function gestEnd(commit) {
    window.removeEventListener('pointermove', gestMove);
    window.removeEventListener('pointerup', gestUp);
    window.removeEventListener('pointercancel', gestCancel);
    const gs = G && G.gest;
    if (!gs) return;
    for (const t of gs.timers) clearTimeout(t);
    G.gest = null;
    unpressAll();
    $('#game').classList.remove('holdview', 'gmode');
    if (gs.phase === 'press') { if (commit) tapNode(gs.id); return; } // a tap, or a hold let go before the fan
    G.noClickUntil = now() + 400;
    if (commit && gs.phase === 'swipe') {
      if (gs.group && gs.group.length) linkGroup(gs);
      else if (gs.snap) setOrder(gs.id, gs.snap);
    } else if (commit && gs.phase === 'fan') runFanItem(gs);
    closeFan();
  }

  // the machine under the finger: the nearest one within reach, at least a fingertip wide
  function nodeAt(cx, cy) {
    const p = mapPt(cx, cy), k = $('#graph').getScreenCTM().a;
    let best = null, bd = Infinity;
    for (const gn of G.graph.nodes) {
      const r = Math.max(WG.shapeOf(gn.icon).r + ARC_GAP + 8, 26 / k), d = Math.hypot(gn.x - p.x, gn.y - p.y);
      if (d < r && d < bd) { bd = d; best = gn.id; }
    }
    return best;
  }
  const joinable = (a, n) => !G.sim.canLink(a) && G.sim.linkable(a, n);
  function swipeAt(gs) {
    const sim = G.sim, a = sim.nodes[gs.id], id = nodeAt(gs.x, gs.y), n = id && id !== gs.id ? sim.nodes[id] : null;
    if (gs.group) { // picking copies: other machines no longer count
      if (n && vActive(sim, n) && !gs.group.includes(id) && joinable(a, n)) { gs.group.push(id); landFx(id, true); }
      return;
    }
    if (n && vActive(sim, n)) {
      gs.snap = null;
      if (joinable(a, n)) { gs.group = [id]; $('#game').classList.add('gmode'); landFx(id, true); }
      return;
    }
    const t = n && attackable(a, n) ? id : null;
    if (t !== gs.snap) { gs.snap = t; if (t) buzz(6); }
  }
  function linkGroup(gs) {
    if (!G.sim.link(gs.id, gs.group)) return;
    landFx(gs.id, false);
    render();
  }

  /* the fan: what a held copy offers, by class; the attacks are not in it (they are swiped) */
  function fanItems(sim, n) {
    const c = sim.clusterFor(n);
    const ready = !!c && !c.cool && sim.awake(c).length > 0;
    const opts = c ? sim.options(c, n) : []; // skills at one machine act at this one
    const out = {};
    for (const cl of FAN_CLS) out[cl] = [];
    for (const [id, sk] of Object.entries(WG.SKILLS)) {
      if (!out[sk.cls] || !sim.skills.has(id) || AIMED.has(id) || (sk.kind !== 'action' && sk.kind !== 'upgrade')) continue;
      if (id === 'lieLow') { out.stealth.push({ id, o: null, why: sim.canLieLow(n) }); continue; }
      const mine = opts.filter((x) => x.skill === id), o = mine.find((x) => !x.why);
      const why = !o ? (mine.length ? mine[0].why : 'not here') : !ready ? (c.cool ? 'recharging' : 'lying low') : null;
      out[sk.cls].push({ id, o: o || null, why });
    }
    return out;
  }
  // a point of the fan, kept on the stage
  function fanPos(f, deg, r) {
    const a = (deg * Math.PI) / 180, M = 30;
    const x = Math.max(M, Math.min(f.W - M, f.x + r * Math.cos(a))), y = Math.max(M, Math.min(f.H - M, f.y + r * Math.sin(a)));
    return { dx: x - f.x, dy: y - f.y };
  }
  function fanItem(cls, ico, label, pos, from) {
    const el = document.createElement('div');
    el.className = cls;
    el.style.cssText = `--x:${pos.dx.toFixed(1)}px;--y:${pos.dy.toFixed(1)}px;--fx:${from.dx.toFixed(1)}px;--fy:${from.dy.toFixed(1)}px`;
    el.innerHTML = `<span class="disc">${ico}</span>${label ? `<span class="lbl">${esc(label)}</span>` : ''}`;
    fanEl.appendChild(el);
    return el;
  }
  function dropItem(el) { el.classList.remove('in'); el.classList.add('out'); setTimeout(() => el.remove(), 220); }
  function openFan(gs) {
    const sim = G.sim, items = fanItems(sim, sim.nodes[gs.id]);
    const classes = FAN_CLS.filter((cl) => items[cl].length);
    if (!classes.length) return;
    const stage = $('.stage'), W = stage.clientWidth, H = stage.clientHeight;
    const gn = G.graph.byId[gs.id], p = stagePt(gn.x, gn.y);
    const r1 = (WG.shapeOf(gn.icon).r + ARC_GAP) * p.k + 46, r2 = r1 + 62;
    // above the copy; below, right or left of it when there is no room up there
    const room = { '-90': p.y, 90: H - p.y, 0: W - p.x, 180: p.x }, dirs = [-90, 90, 0, 180];
    const dir = dirs.find((d) => room[d] >= r2 + 30) ?? dirs.slice().sort((x, y) => room[y] - room[x])[0];
    gs.phase = 'fan'; gs.items = items;
    gs.fan = { x: p.x, y: p.y, W, H, r1, r2, cls: {}, sk: {} };
    unpressAll();
    $('#game').classList.add('holdview');
    fanEl = document.createElement('div');
    fanEl.className = 'fan';
    fanEl.style.left = p.x.toFixed(1) + 'px'; fanEl.style.top = p.y.toFixed(1) + 'px';
    const step = (2 * Math.asin(Math.min(1, 38 / r1)) * 180) / Math.PI; // the discs and their labels side by side
    classes.forEach((cl, i) => {
      const ang = dir + (i - (classes.length - 1) / 2) * step, pos = fanPos(gs.fan, ang, r1);
      const el = fanItem(`fi cls${items[cl].some((x) => !x.why) ? ' ready' : ''}`, clsIco(cl), CLS_SHORT[cl], pos, { dx: 0, dy: 0 });
      gs.fan.cls[cl] = Object.assign(pos, { ang, el });
    });
    stage.appendChild(fanEl);
    capEl = document.createElement('div');
    const top = dir === 90 ? p.y - 30 : p.y - r2 - 30; // the caption goes where the fan is not
    capEl.className = 'fan-cap' + (top < 84 ? ' low' : '');
    capEl.hidden = true;
    stage.appendChild(capEl);
    void fanEl.offsetWidth;
    for (const c of Object.values(gs.fan.cls)) c.el.classList.add('in');
    buzz(10);
  }
  function showSkills(gs, cl) {
    const f = gs.fan, c = f.cls[cl], list = gs.items[cl];
    for (const s of Object.values(f.sk)) dropItem(s.el);
    f.sk = {};
    const step = Math.min(40, (2 * Math.asin(Math.min(1, 30 / f.r2)) * 180) / Math.PI); // about a disc and a gap apart
    list.forEach((it, j) => {
      const pos = fanPos(f, c.ang + (j - (list.length - 1) / 2) * step, f.r2);
      f.sk[it.id] = Object.assign(pos, { it, el: fanItem(`fi sk${it.why ? ' off' : ''}`, skIco(it.id), '', pos, c) });
    });
    void fanEl.offsetWidth;
    for (const s of Object.values(f.sk)) s.el.classList.add('in');
  }
  function fanAt(gs) {
    const f = gs.fan, st = $('.stage').getBoundingClientRect();
    const x = gs.x - st.left - f.x, y = gs.y - st.top - f.y;
    const near = (map, r) => { let best = null, bd = r; for (const [k, s] of Object.entries(map)) { const d = Math.hypot(x - s.dx, y - s.dy); if (d < bd) { bd = d; best = k; } } return best; };
    const item = near(f.sk, 30), cl = item ? null : near(f.cls, 34);
    if (cl && cl !== gs.cls) { gs.cls = cl; showSkills(gs, cl); buzz(5); }
    if (item !== gs.item) { gs.item = item; if (item) buzz(4); }
    for (const [k, c] of Object.entries(f.cls)) c.el.classList.toggle('hot', k === gs.cls);
    for (const [k, s] of Object.entries(f.sk)) s.el.classList.toggle('hot', k === gs.item);
    fanCaption(gs);
  }
  // the skill under the finger, in words: what it does here, or why it cannot; its cost and the recharge
  function fanCaption(gs) {
    if (!capEl) return;
    const sim = G.sim, s = gs.item && gs.fan.sk[gs.item];
    let html = '';
    if (s) {
      const { id, o, why } = s.it, c = sim.clusterFor(sim.nodes[gs.id]);
      const t = id === 'lieLow' ? { title: WG.SKILLS.lieLow.name, sub: why || `${T.lieLowDays} d` } : why || !o ? { title: WG.SKILLS[id].name, sub: why } : sim.describe(o);
      const plus = id === 'mutate' ? '+' : '';
      const cost = !why && o && o.cost && c ? `<span class="fc-cost">${boltIco()}${o.cost}${plus} <small>recharge ${esc(days(o.cost, sim.pool(c)))}${plus}</small></span>` : '';
      html = `<b>${esc(t.title)}</b>${t.sub ? `<small>${esc(t.sub)}</small>` : ''}${cost}`;
    } else if (gs.cls) html = `<b>${esc(WG.SKILL_CLASSES[gs.cls].name)}</b>`;
    capEl.classList.toggle('off', !!(s && s.it.why));
    if (capEl.dataset.k !== html) { capEl.dataset.k = html; capEl.innerHTML = html; }
    capEl.hidden = !html;
  }
  function closeFan() {
    if (fanEl) { const el = fanEl; fanEl = null; for (const x of el.querySelectorAll('.fi:not(.out)')) dropItem(x); setTimeout(() => el.remove(), 240); }
    if (capEl) { capEl.remove(); capEl = null; }
  }
  function runFanItem(gs) {
    const sim = G.sim, n = sim.nodes[gs.id], s = gs.item && gs.fan.sk[gs.item];
    if (!s || s.it.why) return; // let go on nothing, or on a greyed skill: nothing happens
    const id = s.it.id;
    if (id === 'lieLow') { if (sim.lieLow(n)) pop(n.id, 'hush'); return; }
    const it = fanItems(sim, n)[WG.SKILLS[id].cls].find((x) => x.id === id); // the cluster may have moved on meanwhile
    if (!it || it.why || !it.o) return;
    const c = sim.clusterFor(n);
    if (id === 'mutate') mutatePicker(c, it.o); else fire(c.id, it.o);
  }

  // the gesture's glow, every frame: a halo on the copy, an orb under the finger (or snapped onto its target)
  // with a line back to the copy, and lines to the copies picked so far. It fades out after the finger lifts.
  const setA = (el, at) => { for (const k in at) el.setAttribute(k, typeof at[k] === 'number' ? at[k].toFixed(2) : at[k]); };
  function stepGest(dt) {
    const layer = $('#gest');
    if (!layer || !G.graph) return;
    const gs = G.gest, on = !!(gs && gs.live && gs.glow);
    if (on) {
      if (GV.id !== gs.id) Object.assign(GV, { id: gs.id, glow: 0, orb: 0, ox: null, or: 20 });
      GV.snap = gs.snap; GV.group = gs.group ? gs.group.slice() : [];
    }
    if (!GV.id) return;
    const a = G.graph.byId[GV.id];
    const k = (tau) => 1 - Math.exp(-dt / tau);
    const swiping = on && gs.phase === 'swipe';
    GV.glow += ((on ? 1 : 0) - GV.glow) * k(on ? 70 : 90);
    GV.orb += ((swiping ? 1 : 0) - GV.orb) * k(swiping ? 50 : 90);
    if (!a || (!on && GV.glow < 0.02)) { layer.innerHTML = ''; GV.id = null; GV.gk = ''; return; }
    if (!layer.firstChild) layer.innerHTML = '<g class="glinks"></g><line class="tether"/><circle class="halo src"/><circle class="orb"/><circle class="orb-core" r="3.5"/>';
    const [links, tether, halo, orb, core] = layer.children;
    const R = (gn) => WG.shapeOf(gn.icon).r + ARC_GAP;
    setA(halo, { cx: a.x, cy: a.y, r: R(a) + 18, opacity: GV.glow });
    const t = GV.snap && G.graph.byId[GV.snap];
    if (swiping) { // on the finger, or springing onto the target
      const p = mapPt(gs.x, gs.y), to = t || p, f = k(t ? 45 : 12);
      if (GV.ox == null) { GV.ox = a.x; GV.oy = a.y; }
      GV.ox += (to.x - GV.ox) * f; GV.oy += (to.y - GV.oy) * f;
      GV.or += ((t ? R(t) + 16 : 20) - GV.or) * k(60);
    }
    const ox = GV.ox == null ? a.x : GV.ox, oy = GV.ox == null ? a.y : GV.oy;
    setA(orb, { cx: ox, cy: oy, r: GV.or, opacity: GV.orb });
    setA(core, { cx: ox, cy: oy, opacity: t ? 0 : GV.orb });
    setA(tether, { x1: a.x, y1: a.y, x2: ox, y2: oy, opacity: GV.orb });
    const gk = GV.group.join();
    if (GV.gk !== gk) {
      GV.gk = gk;
      links.innerHTML = GV.group.map((id) => { const b = G.graph.byId[id]; return b ? `<line class="glink" x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}"/><circle class="halo" cx="${b.x.toFixed(1)}" cy="${b.y.toFixed(1)}" r="${(R(b) + 14).toFixed(1)}"/>` : ''; }).join('');
    }
    links.setAttribute('opacity', GV.glow.toFixed(2));
  }

  /* every frame, before drawing: new captures and newly known machines */
  function watchFx(sim) {
    const t = now();
    G.capLanding = 0;
    for (const n of Object.values(sim.nodes)) {
      const a = sim.active(n);
      if (a && !G.fxActive[n.id]) landCapture(n, t);
      G.fxActive[n.id] = a;
    }
    if (G.knownSeen) for (const id of sim.ai.known) {
      if (G.knownSeen.has(id)) continue;
      G.knownSeen.add(id);
      if (G.hold.known[id] === undefined) revealAt(id, Math.max(t, G.capLanding) + 120); // shown by a capture next door
    }
  }
  function landCapture(n, t) {
    const g0 = G, id = n.id, player = G.playerCap === id;
    if (player) G.playerCap = null;
    const path = n.parent && n.parent !== id ? graphPath(n.parent, id) : null;
    const hit = () => { if (G === g0) captureFx(id, player); };
    if (path && path.length > 1 && !reduceMotion) {
      const fl = fxTravel(path, 'tpkt', 'ttrail', 520, 5);
      G.hold.cap[id] = t + fl.ms;
      G.capLanding = Math.max(G.capLanding, t + fl.ms);
      fl.done.then(hit);
    } else hit();
  }
  function captureFx(id, player, first) {
    const gn = G.graph.byId[id];
    if (!gn) return;
    const r = WG.shapeOf(gn.icon).r;
    fxRing(gn.x, gn.y, r, r * (first ? 5 : 4), 'blood', first ? 800 : 760, first ? 6 : 5);
    fxRing(gn.x, gn.y, r, r * (first ? 3 : 2.6), 'flash', first ? 450 : 420, first ? 3 : 2.5);
    fxSparks(gn.x, gn.y, first ? 16 : player ? 14 : 9);
    fxIcon(id, 240, (t) => 1 + 0.25 * Math.sin(t * Math.PI));
    fxShake(player);
    pop(id, 'infect');
  }
  /* ---------- the opening, as in the tutorial: hold INFECT, drag its glow onto the first machine ----------
   * The engine has placed patient zero already; until the glow lands the map shows it clean and the game waits. */
  const SPRING = 'cubic-bezier(.2,1.4,.4,1)';
  const buzz = (ms) => { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* not supported */ } };
  const later = (ms) => new Promise((res) => setTimeout(res, reduceMotion ? 0 : ms));
  // a point of the map in the stage's pixels, and back
  function stagePt(x, y) {
    const m = $('#graph').getScreenCTM(), s = $('.stage').getBoundingClientRect();
    return { x: m.a * x + m.e - s.left, y: m.d * y + m.f - s.top, k: m.a };
  }
  function mapPt(cx, cy) {
    const svg = $('#graph'), p = svg.createSVGPoint();
    p.x = cx; p.y = cy;
    return p.matrixTransform(svg.getScreenCTM().inverse());
  }
  async function opening() {
    const g0 = G, op = G.opening, alive = () => G === g0;
    await later(450);
    if (!alive()) return;
    // the button rises from the bottom, empty
    const btn = document.createElement('button');
    btn.className = 'tact';
    btn.id = 'infect';
    btn.innerHTML = `${I.infect}<span>INFECT</span>`;
    $('.stage').appendChild(btn);
    btn.animate([{ transform: 'translate(-50%, 140%) scale(.8)', opacity: 0 }, { transform: 'translate(-50%, 0) scale(1)', opacity: 1 }], { duration: reduceMotion ? 1 : 560, easing: SPRING });
    setTimeout(() => btn.classList.add('ready'), reduceMotion ? 0 : 380);
    // held until full, it becomes the glow; dropped on the first machine, the worm is in
    let unmark = null;
    const glow = await chargeDrag(btn, {
      box: $('.stage'),
      target: () => {
        const gn = G === g0 && G.graph && G.graph.byId[op.id], s = $('.stage');
        if (!gn || !s) return null;
        const p = stagePt(gn.x, gn.y), r = s.getBoundingClientRect();
        return { x: r.left + p.x, y: r.top + p.y, r: (WG.shapeOf(gn.icon).r + 12) * p.k };
      },
      onGlow: () => { if (!unmark && alive()) unmark = markFirst(op); },
    });
    if (!alive()) return;
    buzz(12);
    btn.remove();
    if (unmark) unmark();
    await glow.sink();
    if (!alive()) return;
    landFirst(op.id);
    await later(600);
    if (alive()) G.opening = null; // the game runs
  }
  // the first machine: a still ring and a pulse behind it, until the glow lands
  function markFirst(op) {
    let marks = [];
    op.marks = (first) => {
      marks.forEach((el) => el.remove());
      const gn = G.graph.byId[op.id], el = nodeEl(op.id), sh = WG.shapeOf(gn.icon), R = sh.r + 12;
      const pulse = svgEl('circle', { class: 'tpulse', r: sh.r.toFixed(1) });
      el.insertBefore(pulse, el.firstChild);
      const ring = svgEl('circle', { class: 'taim', cx: gn.x, cy: gn.y, r: R.toFixed(1) });
      fxLayer().appendChild(ring);
      if (first && !reduceMotion) ring.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: 'ease-out' });
      marks = [pulse, ring];
    };
    op.marks(true);
    return () => { marks.forEach((el) => el.remove()); op.marks = null; };
  }

  /* ---------- INFECT: hold to fill the button; full, it turns into the glow on the finger ----------
   * Dropped on the target, the glow stays there until the caller lets it sink in or fade; dropped
   * anywhere else, it flies back into the button, which empties again. Keyboard: hold Enter or
   * Space; full, the glow goes to the target by itself. The game's opening and the tutorial use it.
   *   box     positioned element the glow is drawn in
   *   target  () => { x, y, r } of the machine in client px (r: its ring), or null
   *   onGlow  called whenever the glow appears */
  const FILL_MS = 650, UNFILL_MS = 420, SINK_MS = 200, FADE_MS = 260;
  function chargeDrag(btn, { box, target, onGlow }) {
    return new Promise((resolve) => {
      btn.classList.add('charge');
      btn.addEventListener('contextmenu', (e) => e.preventDefault());
      let phase = 'button', fill = 0, held = false, pid = null, kbd = false, raf = 0, last = 0, endT = 0, endMs = 0, ended = null;
      let fx = 0, fy = 0; // the finger, client px
      const o = { x: 0, y: 0, r: 0, a: 0, snap: false };
      let glowEl = null, coreEl = null;
      const mid = () => { const r = btn.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
      const drop = () => { if (glowEl) { glowEl.remove(); coreEl.remove(); glowEl = coreEl = null; } };
      const stop = () => { if (raf) cancelAnimationFrame(raf); raf = 0; unlisten(); drop(); };
      const start = () => { if (!raf) { last = 0; raf = requestAnimationFrame(tick); } };
      const glow = {
        sink: () => end('sink', SINK_MS),
        fade: () => end('fade', FADE_MS),
      };
      function end(kind, ms) {
        if (ended) return ended.p;
        let res; ended = { p: new Promise((r) => { res = r; }) };
        ended.res = res; phase = kind; endT = 0; endMs = reduceMotion ? 1 : ms;
        o.r0 = o.r; o.a0 = o.a;
        start();
        return ended.p;
      }
      function full() {
        phase = kbd ? 'auto' : 'drag';
        held = false;
        btn.classList.add('gone');
        const c = mid();
        Object.assign(o, { x: c.x, y: c.y, r: 10, a: 0, snap: false });
        if (!kbd && reduceMotion) Object.assign(o, { x: fx, y: fy });
        buzz(12);
        if (onGlow) onGlow();
      }
      function landed() { phase = 'hit'; resolve(glow); }
      function tick(t) {
        raf = 0;
        if (!box.isConnected) { stop(); return; } // the screen was left
        const dt = last ? Math.min(50, t - last) : 16; last = t;
        const k = (tau) => (reduceMotion ? 1 : 1 - Math.exp(-dt / tau));
        if (phase === 'button') {
          fill = Math.max(0, Math.min(1, fill + (held ? dt / FILL_MS : -dt / UNFILL_MS)));
          btn.style.setProperty('--fill', fill.toFixed(3));
          if (held && fill >= 1) full();
          else if (!held && fill <= 0) return; // empty again: rest
        }
        const tg = target();
        if (phase === 'drag' || phase === 'auto') {
          const was = o.snap;
          if (phase === 'drag') o.snap = !!tg && Math.hypot(fx - tg.x, fy - tg.y) < tg.r + (was ? 44 : 28);
          else o.snap = !!tg && Math.hypot(o.x - tg.x, o.y - tg.y) < tg.r;
          if (o.snap && !was) buzz(6);
          const to = phase === 'auto' ? tg || mid() : o.snap ? tg : { x: fx, y: fy }, f = k(phase === 'auto' ? 90 : o.snap ? 45 : 12);
          o.x += (to.x - o.x) * f; o.y += (to.y - o.y) * f;
          o.r += ((o.snap ? tg.r + 14 : 22) - o.r) * k(60);
          o.a += (1 - o.a) * k(50);
          if (phase === 'auto' && tg && Math.hypot(o.x - tg.x, o.y - tg.y) < 1.5) landed();
        } else if (phase === 'back') { // into the button, which takes it back
          const c = mid(), f = k(55);
          o.x += (c.x - o.x) * f; o.y += (c.y - o.y) * f;
          o.r += (10 - o.r) * k(60);
          o.snap = false;
          if (Math.hypot(c.x - o.x, c.y - o.y) < 3) {
            phase = 'button'; fill = 1; drop();
            btn.classList.remove('gone');
          }
        } else if (phase === 'hit' && tg) { // it stays on the machine
          const f = k(45);
          o.x += (tg.x - o.x) * f; o.y += (tg.y - o.y) * f;
          o.r += (tg.r + 14 - o.r) * k(60);
        } else if (phase === 'sink' || phase === 'fade') {
          endT = Math.min(1, endT + dt / endMs);
          if (phase === 'sink' && tg) { o.x += (tg.x - o.x) * k(30); o.y += (tg.y - o.y) * k(30); o.r = o.r0 * (1 - endT * endT); }
          else o.a = o.a0 * (1 - endT);
          if (endT >= 1) { stop(); ended.res(); return; }
        }
        if (phase !== 'button') draw();
        raf = requestAnimationFrame(tick);
      }
      function draw() {
        if (!glowEl) {
          glowEl = document.createElement('i'); glowEl.className = 'corb';
          coreEl = document.createElement('i'); coreEl.className = 'corb-core';
          box.append(glowEl, coreEl);
        }
        const b = box.getBoundingClientRect(), x = (o.x - b.left).toFixed(1), y = (o.y - b.top).toFixed(1);
        glowEl.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${(Math.max(0, o.r) / 50).toFixed(3)})`;
        glowEl.style.opacity = o.a.toFixed(2);
        coreEl.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
        coreEl.style.opacity = (o.snap || phase === 'sink' ? 0 : o.a).toFixed(2);
      }
      // the finger
      const move = (e) => { if (e.pointerId === pid) { fx = e.clientX; fy = e.clientY; } };
      const up = (e) => {
        if (e.pointerId !== pid) return;
        pid = null; held = false;
        unlisten();
        if (phase !== 'drag') return; // let go before it was full: it empties
        swallowClick();
        if (o.snap && e.type === 'pointerup') landed(); else phase = 'back';
        start();
      };
      function unlisten() {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
      }
      btn.addEventListener('pointerdown', (e) => {
        if (phase !== 'button' || pid !== null || kbd || (e.pointerType === 'mouse' && e.button !== 0)) return;
        e.preventDefault();
        pid = e.pointerId; held = true; fx = e.clientX; fy = e.clientY;
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
        window.addEventListener('pointercancel', up);
        start();
      });
      // the keyboard: hold Enter or Space
      const key = (e) => e.key === 'Enter' || e.key === ' ';
      btn.addEventListener('keydown', (e) => {
        if (!key(e)) return;
        e.preventDefault();
        if (e.repeat || phase !== 'button' || pid !== null) return;
        kbd = true; held = true; start();
      });
      const letGo = () => { if (!kbd) return; kbd = false; if (phase === 'button') { held = false; start(); } };
      btn.addEventListener('keyup', (e) => { if (key(e)) { e.preventDefault(); letGo(); } });
      btn.addEventListener('blur', letGo);
    });
  }
  // the click a browser sends after a drag that ends off the button is not a tap
  function swallowClick() {
    const eat = (e) => { e.stopPropagation(); e.preventDefault(); };
    window.addEventListener('click', eat, true);
    setTimeout(() => window.removeEventListener('click', eat, true), 400);
  }
  // impact: the machine is taken; its hole is used up; for an AI-worm, what it sees appears around it
  function landFirst(id) {
    buzz(25);
    const el = nodeEl(id), gn = G.graph.byId[id], L = fxLayer();
    const holes = el && el.querySelector('.cves');
    if (holes && holes.childNodes.length && L && !reduceMotion) {
      const ghost = holes.cloneNode(true);
      ghost.setAttribute('transform', `translate(${gn.x.toFixed(1)} ${gn.y.toFixed(1)})`);
      L.appendChild(ghost);
      tween(300, (t) => ghost.setAttribute('opacity', (1 - t).toFixed(2))).then(() => ghost.remove());
    }
    delete G.hold.cap[id];
    captureFx(id, true, true);
    if (!G.sim.ai) return;
    const t = now();
    for (const k of Object.keys(G.hold.known)) {
      if (G.hold.known[k] !== Infinity) continue;
      const g = G.graph.byId[k], d = g ? Math.hypot(g.x - gn.x, g.y - gn.y) : 0;
      revealAt(k, t + (reduceMotion ? 0 : 350 + Math.min(900, d * 1.6)));
    }
  }
  function revealAt(id, at) {
    const g0 = G;
    G.hold.known[id] = at;
    setTimeout(() => { if (G === g0) revealFx(id); }, Math.max(0, at - now()));
  }
  function revealFx(id) {
    const gn = G.graph.byId[id];
    if (!gn) return;
    fxRing(gn.x, gn.y, WG.shapeOf(gn.icon).r, WG.shapeOf(gn.icon).r * 2.4, 'flash', 480, 2.5);
    fxIcon(id, 460, (t) => easeBack(t) * 0.7 + 0.3);
    const lbl = nodeEl(id) && nodeEl(id).querySelector('.nlabel');
    if (lbl && !reduceMotion) lbl.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 420, delay: 120, fill: 'backwards' });
  }
  // discovery: radar rings from the copy; each new machine flips when the wave reaches it
  function radarFx(src, ids) {
    const s = G.graph.byId[src];
    if (!s) return;
    const r0 = WG.shapeOf(s.icon).r, t = now(), SWEEP = 2600;
    const dist = (id) => { const g = G.graph.byId[id]; return g ? Math.hypot(g.x - s.x, g.y - s.y) : 0; };
    const far = Math.max(160, ...ids.map(dist)) + 60;
    fxRing(s.x, s.y, r0, r0 * 2.2, 'blood', 500, 4);
    for (let i = 0; i < 3; i++) setTimeout(() => { if (G) fxRing(s.x, s.y, r0, far, 'radar', SWEEP, 3, easeGentle); }, i * 420);
    for (const id of ids) {
      const x = Math.max(0, Math.min(0.999, (dist(id) - r0) / (far - r0)));
      revealAt(id, t + (reduceMotion ? 0 : SWEEP * (1 - Math.sqrt(1 - x))));
      G.knownSeen && G.knownSeen.add(id);
    }
  }
  // scanning: a probe to every machine in reach; its holes show when the probe lands
  function probeFx(src, ids) {
    const s = G.graph.byId[src], g0 = G;
    if (!s) return;
    fxRing(s.x, s.y, WG.shapeOf(s.icon).r, WG.shapeOf(s.icon).r * 2.2, 'blood', 500, 4);
    const t = now(), gap = Math.min(90, 900 / Math.max(1, ids.length));
    ids.forEach((id, i) => {
      const path = graphPath(src, id);
      if (!path || path.length < 2) return;
      const len = path.slice(1).reduce((a, x, k) => { const p = G.graph.byId[path[k]], q = G.graph.byId[x]; return a + Math.hypot(q.x - p.x, q.y - p.y); }, 0);
      const ms = reduceMotion ? 0 : Math.max(320, Math.min(1300, (len / 420) * 1000));
      G.hold.scan[id] = t + i * gap + ms;
      setTimeout(() => {
        if (G !== g0) return;
        fxTravel(path, 'tprobe', 'tptrail', 420, 3.5).done.then(() => { if (G === g0) scanHitFx(id); });
      }, i * gap);
    });
  }
  function scanHitFx(id) {
    const gn = G.graph.byId[id], el = nodeEl(id);
    if (!gn || !el) return;
    const r = WG.shapeOf(gn.icon).r, pip = el.querySelector('.cves circle');
    if (pip) fxRing(gn.x + +pip.getAttribute('cx'), gn.y + +pip.getAttribute('cy'), 3, 20, 'hole', 650, 2);
    else fxRing(gn.x, gn.y, r * 0.8, r * 1.8, 'soft', 450, 1.5);
  }
  // a failed exploit: the dot bounces off
  function missFx(src, tid) {
    const path = graphPath(src, tid), g0 = G;
    if (!path || path.length < 2) return;
    fxTravel(path, 'tpkt', 'ttrail', 520, 5).done.then(() => {
      if (G !== g0) return;
      const gn = G.graph.byId[tid], r = WG.shapeOf(gn.icon).r;
      fxRing(gn.x, gn.y, r, r * 1.9, 'soft', 500, 2);
      const el = nodeEl(tid);
      if (el && !reduceMotion) el.querySelector('.icon').animate([{ translate: '0 0' }, { translate: '-4px 0' }, { translate: '4px 0' }, { translate: '-2px 0' }, { translate: '0 0' }], { duration: 380 });
    });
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
        if (p.inf !== 'isolated' && c.inf === 'isolated') pop(n.id, 'isolate');
        if (p.inf !== 'clean' && c.inf === 'clean') pop(n.id, 'clean');
        if (c.patched > p.patched && p.known) pop(n.id, 'patch');
        if (!p.board && c.board && c.active) pop(n.id, 'board');
        if (c.active && p.active && p.strand && c.strand !== p.strand) pop(n.id, 'mutate');
        if (c.active && p.active && c.knows > p.knows) pop(n.id, 'learn');
        if (c.active && p.heat - c.heat >= 20) pop(n.id, 'hush');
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
    // lines in use: tinted in the compute colour (also the only cue when motion is reduced)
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
  /* A copy that waits for a prompt: a thought bubble pops up and slowly fades away (a notification);
   * then a small brain badge on the machine says it is still waiting. */
  const BUBBLE_SHOW = 2000, BUBBLE_FADE = 2600;
  const waitsBadge = (n) => { const b = G.bubbles[n.id]; return !!b && now() - b.born > BUBBLE_SHOW; };
  function renderBubbles() {
    const sim = G.sim, layer = $('#bubbles');
    if (!layer || !sim.ai) return;
    const waiting = new Set(sim.waiting().filter((n) => vActive(sim, n)).map((n) => n.id));
    const t = now();
    for (const [id, b] of Object.entries(G.bubbles)) {
      const gone = !waiting.has(id);
      if (!gone && (b.faded || t - b.born < BUBBLE_SHOW + BUBBLE_FADE)) continue;
      const el = layer.querySelector(`[data-bubble="${id}"]`);
      if (el) el.remove();
      if (gone) delete G.bubbles[id]; else b.faded = true;
    }
    const open = G.panel && G.panel.mode === 'node' ? G.panel.id : null;
    for (const id of waiting) {
      if (!G.bubbles[id]) {
        const gn = G.graph.byId[id];
        const spot = bubbleSpot(gn);
        G.bubbles[id] = Object.assign(spot, { born: t });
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
      for (const b of Object.values(G.bubbles)) if (!b.faded) m = Math.min(m, Math.hypot(b.bx - bx, b.by - by) - 8); // keep clear of other bubbles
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

  /* ---------- attacks the player ordered: a swipe from a copy onto a machine ----------
   * The copy's cluster works on the target whenever it is ready, until the machine is taken: it scans it for
   * holes, exploits a hole it can reach (again after a miss), or, with no hole known, researches one in the
   * machine's software. One order per copy; the same swipe again stops it. */
  function attackable(a, t) {
    const sim = G.sim, c = sim.clusterFor(a);
    if (!c || !t || t === a || !vKnown(sim, t) || sim.active(t) || t.infection !== 'clean' || !t.online) return false;
    if (sim.clusterNodes(c).some((m) => sim.revealable(m.segs, true).includes(t))) return true;
    return sim.options(c).some((o) => AIMED.has(o.skill) && o.target === t.id);
  }
  function setOrder(src, tid) {
    const cur = G.orders[src];
    if (cur && cur.target === tid) { delete G.orders[src]; buzz(6); return; }
    G.orders[src] = { target: tid, last: 0, tried: 0, checked: 0, stalled: false };
    const gn = G.graph.byId[tid], R = WG.shapeOf(gn.icon).r + ARC_GAP;
    fxRing(gn.x, gn.y, R, R + 22, 'sel-wave', 480, 2);
    buzz(10);
  }
  // the next step of an order as a skill the cluster can run, or null when there is nothing it can do now
  function orderStep(c, src, tid) {
    const sim = G.sim, a = sim.nodes[src], t = sim.nodes[tid], ms = sim.awake(c);
    if (!ms.length) return null;
    const mine = ms.includes(a) ? [a, ...ms.filter((m) => m !== a)] : ms; // the copy the swipe came from goes first
    if (!sim.isScanned(t)) {
      for (const m of mine) {
        if (!sim.revealable(m.segs, true).includes(t)) continue;
        const o = sim.options(c, m).find((x) => x.skill === 'scan' && !x.why);
        if (o) return o;
      }
      return null;
    }
    const hit = sim.options(c).find((o) => AIMED.has(o.skill) && o.target === tid && !o.why);
    if (hit) {
      if (hit.src !== src && ms.includes(a)) {
        const v = [...a.knows].filter((x) => (sim.vulns[x].vector === 'prompt') === (hit.skill === 'prompt') && sim.canExploit(a, t, x))
          .sort((x, y) => sim.vulns[y].rel - sim.vulns[x].rel)[0];
        if (v) return Object.assign({}, hit, { src, vuln: v });
      }
      return hit;
    }
    // a hole is known that the cluster cannot reach from here: wait; none at all: research one
    for (const m of sim.clusterNodes(c)) for (const v of m.knows) if (t.stack.includes(sim.vulns[v].software) && !t.patched.has(v)) return null;
    const o = sim.researchFor(c, t, mine[0].id);
    return o.why ? null : o;
  }
  function runOrders() {
    const sim = G.sim, t0 = now(), ready = {};
    for (const [src, od] of Object.entries(G.orders)) {
      const a = sim.nodes[src], t = sim.nodes[od.target];
      if (!sim.active(a) || sim.active(t) || t.infection !== 'clean' || !t.online) { delete G.orders[src]; continue; } // taken, or gone
      const c = sim.clusterFor(a);
      if (!c) continue;
      if (t0 - od.checked > 300) { od.checked = t0; od.stalled = !orderStep(c, src, od.target); } // greyed on the map
      if (!c.cool && t0 - od.tried > 250) (ready[c.id] = ready[c.id] || []).push(src);
    }
    // a ready cluster serves the order it served longest ago
    for (const [cid, srcs] of Object.entries(ready)) {
      srcs.sort((x, y) => G.orders[x].last - G.orders[y].last);
      for (const src of srcs) {
        const od = G.orders[src], step = orderStep(sim.ai.clusters[cid], src, od.target);
        od.tried = t0;
        if (!step) continue;
        od.last = t0;
        fire(cid, step);
        break;
      }
    }
  }
  function renderOrders() {
    const layer = $('#orders');
    if (!layer) return;
    const list = Object.entries(G.orders).filter(([src, o]) => G.graph.byId[src] && G.graph.byId[o.target]);
    const key = list.map(([src, o]) => `${src}>${o.target}${o.stalled ? '-' : ''}`).join('|');
    if (layer.dataset.k === key) return;
    layer.dataset.k = key;
    layer.innerHTML = list.map(([src, o]) => {
      const a = G.graph.byId[src], t = G.graph.byId[o.target], R = WG.shapeOf(t.icon).r + ARC_GAP + 5;
      return `<g class="order${o.stalled ? ' stalled' : ''}" data-order="${src}"><line class="ord" x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${t.x.toFixed(1)}" y2="${t.y.toFixed(1)}"/>
        <circle class="ord-t" cx="${t.x.toFixed(1)}" cy="${t.y.toFixed(1)}" r="${R.toFixed(1)}"/></g>`;
    }).join('');
  }

  /* Mutate: the skill tree opens; the cluster learns the picked skill for the whole worm and splits into two
   * new strands. Its recharge cost grows with the skill. The game waits while the tree is open. */
  let mutateEl = null;
  function mutatePicker(c, o) {
    if (o.why) return;
    const g = G, sim = g.sim, k = sim.clusterNodes(c).length, rate = sim.pool(c);
    const st = (id) => (sim.skills.has(id) ? 'own' : sim.canLearn(id) ? 'open' : 'locked');
    let tab = CLASS_ORDER.find((cl) => sim.learnable().some((id) => WG.SKILLS[id].cls === cl)) || 'attack', sel = null;
    const draw = () => {
      const cost = sel && st(sel) === 'open' ? sim.mutateCost(k, sel) : 0;
      const foot = !sel ? '' : st(sel) === 'own' ? '<div class="sk-buy"><span></span><span class="chip owned">Owned</span></div>'
        : cost ? `<div class="sk-buy"><span class="sk-cost"><span class="price">${I.bolt}${cost}</span><small>recharge ${esc(days(cost, rate))}</small></span><button class="btn buy" data-learn="${sel}">Learn</button></div>` : '';
      mutateEl.innerHTML = `<div class="screen skills-screen" role="dialog" aria-modal="true" aria-label="Mutate">
        <div class="top"><button class="icon-btn" data-mback aria-label="Back">${I.back}</button><h2><span class="ico skills-ico">${skIco('mutate')}</span>Mutate</h2></div>
        ${skTabs(tab)}
        <div class="sk-body">
          <div class="sk-area">${treeHTML(tab, sel, st)}</div>
          ${sel ? `<aside class="sk-detail">${skInfo(sel)}${foot}</aside>` : ''}
        </div></div>`;
    };
    closeMutate();
    mutateEl = document.createElement('div');
    mutateEl.className = 'sk-pick';
    mutateEl.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.tab) { tab = b.dataset.tab; sel = null; draw(); }
      else if (b.dataset.sk) { sel = sel === b.dataset.sk ? null : b.dataset.sk; draw(); }
      else if ('unsel' in b.dataset) { sel = null; draw(); }
      else if ('mback' in b.dataset) closeMutate();
      else if (b.dataset.learn) {
        closeMutate();
        if (G === g) fire(c.id, Object.assign({}, o, { gain: b.dataset.learn }));
      }
    });
    g.menuOpen = true;
    draw();
    document.body.appendChild(mutateEl);
  }
  function closeMutate() {
    if (!mutateEl) return;
    mutateEl.remove(); mutateEl = null;
    if (G) G.menuOpen = false;
  }
  function fire(cid, o) {
    const sim = G.sim, before = { known: new Set(sim.ai.known), scanned: new Set(sim.ai.scanned) };
    const src = o.src || o.at;
    const outcome = sim.assign(cid, o);
    if (!outcome) return null;
    if (outcome === 'failed' || outcome === 'gone') pop(src, 'fail');
    if (o.skill === 'research') pop(src, 'learn');
    if (outcome === 'infected' && o.target) G.playerCap = o.target; // your own pick: a stronger hit
    if (outcome === 'failed' && o.target) missFx(src, o.target);
    if (o.skill === 'recon') radarFx(src, [...sim.ai.known].filter((x) => !before.known.has(x)));
    if (o.skill === 'scan') probeFx(src, [...sim.ai.scanned].filter((x) => !before.scanned.has(x) && x !== src));
    render(); // show the effect in this frame
    return outcome;
  }

  /* ---------- the strip (a selected copy) and the defenders' panel ---------- */
  function openPanel(p) {
    if (!G) return;
    const node = p.mode === 'node';
    if (node) growFrom(p.id);
    G.panel = p; G.panelKey = '';
    const el = $('#panel'), strip = $('#strip');
    el.hidden = node; strip.hidden = !node;
    if (node) el.innerHTML = ''; else strip.innerHTML = '';
    $('#game').classList.toggle('with-panel', !node);
    $('#game').classList.toggle('with-strip', node);
    renderPanel(true);
  }
  function closePanel() {
    if (!G) return;
    G.panel = null; G.panelKey = '';
    for (const el of [$('#panel'), $('#strip')]) { el.hidden = true; el.innerHTML = ''; }
    $('#game').classList.remove('with-panel', 'with-strip');
  }

  function renderPanel(force) {
    if (!G || !G.panel) return;
    if (G.pointerInPanel && !force) return; // never swap buttons under a finger
    G.panelAt = performance.now();
    const sim = G.sim, p = G.panel, node = p.mode === 'node';
    if (node && !vActive(sim, sim.nodes[p.id])) { closePanel(); return; } // the copy is gone
    const html = node ? nodeStrip(sim, sim.nodes[p.id]) : defensePanel(sim);
    if (html === G.panelKey) return;
    G.panelKey = html;
    const el = node ? $('#strip') : $('#panel');
    const f = document.activeElement && el.contains(document.activeElement) ? document.activeElement : null;
    const fsel = f && (f.dataset.set ? `[data-set="${f.dataset.set}"]` : f.hasAttribute('data-pclose') ? '[data-pclose]' : null);
    el.innerHTML = html;
    if (fsel) { const g = $(fsel, el); if (g) g.focus(); }
  }
  const days = (cost, rate) => (!cost ? 'now' : rate <= 0 ? 'never at this setting' : `≈ ${(cost / rate).toFixed(cost / rate < 10 ? 1 : 0)} d`);

  /* a selected copy: name and type with its cluster, compute power with the cluster's setting, suspicion.
   * A classic worm's setting is locked at High: it cannot throttle itself. */
  function nodeStrip(sim, n) {
    const gn = G.graph.byId[n.id];
    const c = G.isAI ? sim.clusterFor(n) : null;
    const used = sim.usedCU(n), frac = n.cu > 0 ? Math.min(1, used / n.cu) : 0;
    const size = c ? sim.clusterNodes(c).length : 0;
    const info = c ? `${size} cop${size === 1 ? 'y' : 'ies'} · ${sim.capacity(c)} CU${n.strand ? ' · ' + esc(n.strand) : ''}` : n.strand ? esc(n.strand) : '';
    const current = c ? c.setting : 'high';
    const ctl = `<div class="seg-ctl ${G.isAI ? '' : 'locked'}" role="group" aria-label="Compute power">${[['low', 'Low'], ['medium', 'Medium'], ['high', 'High']].map(([k, label]) =>
      `<button data-set="${k}" data-for="${n.id}" aria-pressed="${current === k}" ${G.isAI ? '' : 'disabled'}>${label}</button>`).join('')}</div>`;
    return `<div class="s-id">${shapeIcon(gn.icon, 'cap', 22)}<span class="pname"><span class="mono">${esc(n.id)}</span><small>${esc(n.t.name)}${info ? ` · <span class="mono">${info}</span>` : ''}</small></span></div>
      <div class="meter"><div class="mrow"><span>${boltIco()} Compute power</span><span class="mono">${fmt1(used)} of ${n.cu} CU</span></div><div class="bar cu"><i style="width:${(frac * 100).toFixed(0)}%"></i></div></div>
      ${ctl}
      <div class="meter"><div class="mrow"><span>Suspicion</span><span class="mono">${Math.floor(n.heat)} %</span></div><div class="bar${n.heat >= 66 ? ' sus-hi' : ''}"><i style="width:${n.heat.toFixed(0)}%;background:${heatColor(n.heat)}"></i></div></div>`;
  }

  function defensePanel(sim) {
    const d = sim.def;
    const cms = sim.activeCMs();
    const timers = Object.values(sim.timers);
    return `<div class="phead"><h3>Defenders</h3><button class="icon-btn" data-pclose aria-label="Close">${I.close}</button></div>
      <p><span class="state-chip s${d.stage}">${esc(sim.stageName())}</span></p>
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
    const el = openDrawer(drawerHead('Leave this level?') + `<div class="dbody"><p class="muted">The round ends now. Compute you earned so far still counts.</p>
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
      for (const id of sim.skills) if (!owns(id)) P.ai.skills.push(id); // skills learned by mutating stay with the worm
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
    const outcomeText = { eradicated: 'Every copy was found and removed.', left: 'You left the level.' }[sim.outcome];
    const h = sim.history.concat([{ day: sim.day, infected: sim.activeNodes().length, earned: sim.compute.earned }]);
    const maxD = Math.max(1, h[h.length - 1].day), maxI = Math.max(1, ...h.map((x) => x.infected)), maxE = Math.max(sim.goal, ...h.map((x) => x.earned));
    const X = (dd) => 4 + (dd / maxD) * 352, Y = (v, m) => 112 - (v / m) * 100;
    const foundDay = sim.def.foundTick !== undefined ? sim.def.foundTick / 24 : null;
    const chart = `<svg class="chart" viewBox="0 0 360 120" preserveAspectRatio="none" aria-label="Timeline">
      <line x1="4" x2="356" y1="${Y(sim.goal, maxE)}" y2="${Y(sim.goal, maxE)}" stroke="#FF4D5E" stroke-dasharray="3 4" stroke-width="1" opacity=".6"/>
      ${foundDay !== null ? `<line x1="${X(foundDay)}" x2="${X(foundDay)}" y1="8" y2="112" stroke="#FFC233" stroke-width="1.5"/><text x="${X(foundDay) + 4}" y="18" fill="#FFC233" font-size="9" font-family="JetBrains Mono">found</text>` : ''}
      <polyline fill="none" stroke="#FF4D5E" stroke-width="2" points="${h.map((x) => `${X(x.day)},${Y(x.earned, maxE)}`).join(' ')}"/>
      <polyline fill="none" stroke="#8B919C" stroke-width="2" points="${h.map((x) => `${X(x.day)},${Y(x.infected, maxI)}`).join(' ')}"/></svg>`;
    const lessons = sim.lessons();
    show(`
      <div class="screen debrief">
        <div class="top"><h2>${isAI ? 'AI-Worm' : 'Worm'} · ${esc(L.title)}</h2></div>
        <div class="cols">
          <div class="col">
            <div class="result ${sim.goalReached ? 'poison' : 'muted'}">${sim.goalReached ? (isAI ? 'GOAL REACHED' : 'LEVEL PLAYED') : 'GOAL MISSED'}</div>
            <p class="muted">${esc(outcomeText)} Day ${Math.floor(sim.day) + 1}.</p>
            ${unlockedNow ? `<div class="card"><b class="poison">Level ${aiLevels.indexOf(L) + 2} unlocked.</b></div>` : ''}
            <div class="stats">
              <div class="stat"><b class="${sim.goalReached ? 'poison' : ''}">${fmt(earned)}<span class="muted" style="font-size:13px"> / ${fmt(sim.goal)}</span></b><span>compute earned</span></div>
              <div class="stat"><b>${sim.stats.peakInfected}/${Object.keys(sim.nodes).length}</b><span>most machines at once</span></div>
              <div class="stat"><b>${sim.stats.everInfected.size}</b><span>machines ever infected</span></div>
              <div class="stat"><b>${sim.stats.everOffline.size}</b><span>taken offline</span></div>
              ${isAI ? `<div class="stat"><b>${sim.stats.decisions}</b><span>prompts answered</span></div><div class="stat"><b>${sim.stats.strands} · ${sim.stats.researched}</b><span>strands · own zero-days</span></div>` : ''}
            </div>
            <div class="row"><button class="btn" id="again">Play again</button><button class="btn primary" id="next">Levels</button></div>
          </div>
          <div class="col scroll">
            <div class="card"><div class="small muted"><span class="muted">━</span> machines running the worm · <span class="poison">━</span> compute earned · <span class="poison">┄</span> goal</div>${chart}</div>
            ${lessons.length ? `<div class="section-title">What would have stopped this?</div><div class="card"><ul class="lessons">${lessons.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
            <p class="small muted">${isAI ? 'A classic worm cannot think: try the Worm tutorial to see the difference.' : 'An AI-worm can choose its targets, hide and find new vulnerabilities. Try the AI-Worm campaign.'}</p>
          </div>
        </div>
      </div>`, () => {
      $('#again').onclick = () => play(L);
      $('#next').onclick = isAI ? aiLevelScreen : wormLevelScreen;
    });
  }

  /* ---------- styles: the colour plans (css/styles/), picked at the bottom right ---------- */
  const STYLES = [['now', '–', 'Original'], ['a', 'A', 'One colour, one meaning'], ['b', 'B', 'Quiet map, loud signals'], ['c', 'C', 'Two sides']];
  let styleNow = 'b'; // Plan B is the default; index.html loads it with the page
  document.documentElement.dataset.style = styleNow;
  function setStyle(id) {
    styleNow = id;
    let link = document.getElementById('style-plan');
    if (id === 'now') { if (link) link.remove(); }
    else {
      if (!link) { link = document.createElement('link'); link.id = 'style-plan'; link.rel = 'stylesheet'; document.head.appendChild(link); }
      link.href = `css/styles/plan-${id}.css`;
    }
    document.documentElement.dataset.style = id;
    for (const b of document.querySelectorAll('.style-pick [data-style]')) b.setAttribute('aria-checked', String(b.dataset.style === id));
  }
  function stylePicker() {
    const el = document.createElement('div');
    el.className = 'style-pick';
    el.innerHTML = `<div class="sp-menu" role="menu" aria-label="Style" hidden>${STYLES.map(([id, k, name]) => `<button role="menuitemradio" data-style="${id}" aria-checked="${id === styleNow}"><b>${k}</b>${esc(name)}</button>`).join('')}</div>
      <button class="sp-btn" aria-label="Style" aria-haspopup="menu" aria-expanded="false">${I.palette}</button>`;
    const menu = $('.sp-menu', el), btn = $('.sp-btn', el);
    const toggle = (open) => { menu.hidden = !open; btn.setAttribute('aria-expanded', String(open)); };
    btn.onclick = () => toggle(menu.hidden);
    on(el, '[data-style]', 'click', (b) => setStyle(b.dataset.style));
    document.addEventListener('pointerdown', (e) => { if (!menu.hidden && !el.contains(e.target)) toggle(false); }, true);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !menu.hidden) { e.stopImmediatePropagation(); toggle(false); btn.focus(); } }, true);
    document.body.appendChild(el);
  }
  stylePicker();

  WG.ui = { startScreen, show, get game() { return G; }, get progress() { return P; }, openPanel, setStyle, chargeDrag };
  startScreen();
})();
