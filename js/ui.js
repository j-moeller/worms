/* Screens outside a level: start, menu, level lists, skills, debrief, and the style picker. Landscape only.
 * A level itself is js/game/ (WG.game.start). Depends on data.js, graph.js and kit.js. */
(function () {
  'use strict';
  const WG = window.WG;
  const { $, esc, fmt, reduceMotion, on, I, skIco, boltIco, skillsIco, clsIco, shapeIcon } = WG.kit;
  const app = document.getElementById('app');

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
    WG.game.start(level, level.mode === 'worm' ? { build: level.preset } : { skills: loadout() });
  }

  /* ---------- debrief ---------- */
  // save: false for a replay, which changes no progress
  function debrief(sim, { save: keep = true } = {}) {
    for (const el of document.querySelectorAll('.teach')) el.remove();
    const L = sim.level, isAI = L.mode === 'aiWorm';
    const earned = Math.floor(sim.compute.earned);
    let unlockedNow = false;
    if (keep && isAI) {
      for (const id of sim.skills) if (!owns(id)) P.ai.skills.push(id); // skills learned by mutating stay with the worm
      P.ai.best[L.id] = Math.max(P.ai.best[L.id] || 0, earned);
      const i = aiLevels.indexOf(L);
      if (sim.goalReached && i === P.ai.unlocked && i < aiLevels.length - 1) { P.ai.unlocked++; unlockedNow = true; }
    } else if (keep) {
      const pr = P.worm[L.id] || { played: false, best: 0 };
      pr.best = Math.max(pr.best, earned);
      pr.played = pr.played || sim.goalReached;
      P.worm[L.id] = pr;
    }
    if (keep) save();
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

  WG.ui = {
    startScreen, show, openDrawer, closeDrawer, drawerHead, debrief, play, setStyle,
    get progress() { return P; }, get game() { return WG.game.session; }, get drawerOpen() { return !!drawer; },
    CLASS_ORDER, treeHTML, skTabs, skInfo, // the skill tree, for Mutate in a level
  };
  startScreen();
})();
