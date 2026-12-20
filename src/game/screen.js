/* The game screen: it starts a level, lays out the map, wires the DOM to the systems and runs the frame.
 *   input → gesture → controls → actions → state → render, anim
 * Each frame: the engine ticks (unless the game is stopped), the gesture's clock, the view follows the engine,
 * effects notice what changed, the state is drawn, the animations step. The opening (INFECT), teaching cards
 * and the leave dialog live here too. */
(function () {
  'use strict';
  const WG = window.WG, game = WG.game, T = WG.TUN;
  const { $, esc, reduceMotion, on, I, SPRING, buzz, later } = WG.kit;
  const { layoutFor, graphSvg, stagePt } = game.map;
  const act = game.act;
  let G = null;
  game.onSession((s) => { G = s; });

  function start(level, opts) {
    const s = game.newSession(level, opts);
    s.sim.seenCards = new Set(WG.ui.progress.cards); // each teaching card shows once ever
    s.clock = { raf: 0, last: 0, acc: 0 };
    game.begin(s);
    const isAI = s.isAI;
    WG.ui.show(`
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
      </div>`, () => wire(s));
  }

  // the DOM, wired to the systems; returns the cleanup that show() runs when the screen goes
  function wire(s) {
    mountGraph();
    const gm = $('#game'), off = [];
    const listen = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); off.push(() => el.removeEventListener(ev, fn, o)); };
    off.push(game.input.attach($('#graph-wrap'), game.gesture.feed));
    $('#leave').onclick = leaveDrawer;
    const det = $('#detect');
    det.onclick = () => act.openDefense();
    det.onkeydown = (e) => { if (G && !G.view.opening && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); act.openDefense(); } };
    const panel = $('#panel'), strip = $('#strip');
    on(panel, '[data-pclose]', 'click', () => act.closePanels());
    on(strip, '[data-set]', 'click', (b) => { if (G && G.isAI) act.setCompute(b.dataset.for, b.dataset.set); });
    for (const el of [panel, strip]) el.addEventListener('pointerdown', () => { if (G) G.draw.panelTouch = true; });
    listen(window, 'pointerup', () => setTimeout(() => { if (G) G.draw.panelTouch = false; }, 0));
    on(gm, '[data-exit]', 'click', () => act.exit());
    // the opening: only INFECT (and leaving) take a tap
    gm.addEventListener('click', (e) => {
      if (!G || !G.view.opening || e.target.closest('#leave, #infect')) return;
      e.stopPropagation();
    }, true);
    // strands, and a tap outside the strip or the panel
    gm.addEventListener('click', (e) => {
      if (!G) return;
      const st = e.target.closest('[data-strand]');
      if (st) { act.toggleStrand(st.dataset.strand); return; }
      if (G.view.strand && !e.target.closest('#panel')) act.toggleStrand(null);
      if (!G.view.selected && !G.view.defense) return;
      if (e.target.closest('#panel, #strip, [data-node], [data-bubble], #detect, #inside, button')) return;
      act.closePanels();
    });
    gm.addEventListener('keydown', (e) => { const st = e.target.closest && e.target.closest('[data-strand]'); if (st && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); st.click(); } });
    // Escape: the Mutate tree, then a gesture, then the inside of a machine, then the strip or the panel
    listen(document, 'keydown', (e) => {
      if (e.key !== 'Escape' || !G || WG.ui.drawerOpen || G.view.teach) return;
      if (act.closeMutate()) return;
      if (G.input) game.gesture.cancel();
      else if (G.view.inside) act.exit();
      else act.closePanels();
    });
    listen(document, 'visibilitychange', () => { if (G) G.clock.last = performance.now(); }); // no catch-up burst after the tab was hidden
    let rt = 0;
    listen(window, 'resize', () => { clearTimeout(rt); rt = setTimeout(() => { if (G === s) mountGraph(); }, 150); });
    s.clock.last = performance.now();
    s.clock.raf = requestAnimationFrame(frame);
    opening();
    return () => {
      cancelAnimationFrame(s.clock.raf);
      clearTimeout(rt);
      for (const f of off) f();
      act.closeMutate();
      if (G === s) game.end();
    };
  }

  /* the map, laid out for the stage's shape; again when the shape changes enough */
  function mountGraph() {
    const wrap = $('#graph-wrap');
    if (!wrap || !G) return;
    const w = wrap.clientWidth, h = wrap.clientHeight;
    if (G.graph && (!w || !h || w < h)) return; // portrait: the rotate overlay is up; keep the old layout
    const aspect = w && h ? w / h : 1.8;
    if (G.graph && Math.abs(aspect - G.aspect) / G.aspect < 0.08) { game.anim.measure(); return; }
    game.gesture.cancel();
    G.graph = layoutFor(G.sim.scn, w, h);
    G.aspect = aspect;
    wrap.innerHTML = graphSvg(G.sim, G.graph);
    game.traffic.reset();
    G.draw.bubbles = {};
    G.paths = {};
    game.anim.remount();
    if (G.view.opening && G.view.opening.marks) G.view.opening.marks();
  }

  /* ---------- the frame ---------- */
  function frame(t) {
    if (!G) return;
    const sim = G.sim, c = G.clock;
    const dt = Math.min(250, t - c.last);
    c.last = t;
    // the game runs at one fixed pace; it waits for the opening, dialogs, the inside of a machine (and the
    // zoom there and back) and a hidden tab
    if (!game.stopped() && !game.anim.zooming()) {
      c.acc += dt * G.speed;
      while (c.acc >= T.tickMs && !sim.outcome) {
        c.acc -= T.tickMs;
        sim.step();
      }
      game.traffic.tick(dt / 1000);
      game.orders.tick();
    }
    game.gesture.tick(dt);
    game.tidy();
    game.fx.watch(sim);
    game.fx.pops();
    if (!G.view.teach && !G.view.opening && !G.view.inside && sim.cards.length) teachCard(sim.cards.shift());
    game.render();
    game.anim.step(dt);
    if (sim.outcome) {
      game.end();
      setTimeout(() => WG.ui.debrief(sim), reduceMotion ? 300 : 1400);
      return;
    }
    c.raf = requestAnimationFrame(frame);
  }

  /* ---------- the opening, as in the tutorial: hold INFECT, drag its glow onto the first machine ----------
   * The engine has placed patient zero already; until the glow lands the map shows it clean and the game waits. */
  async function opening() {
    const g0 = G, op = G.view.opening, alive = () => G === g0;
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
    const glow = await WG.charge.drag(btn, {
      box: $('.stage'),
      target: () => {
        const gn = alive() && G.graph && G.graph.byId[op.id], st = $('.stage');
        if (!gn || !st) return null;
        const p = stagePt(gn.x, gn.y), r = st.getBoundingClientRect();
        return { x: r.left + p.x, y: r.top + p.y, r: (WG.shapeOf(gn.icon).r + 12) * p.k };
      },
      onGlow: () => { if (!unmark && alive()) unmark = game.fx.markFirst(op); },
    });
    if (!alive()) return;
    buzz(12);
    btn.remove();
    if (unmark) unmark();
    await glow.sink();
    if (!alive()) return;
    game.fx.landFirst(op.id);
    await later(600);
    if (alive()) G.view.opening = null; // the game runs
  }

  /* ---------- teaching cards (modal; the game waits) ---------- */
  function teachCard(cd) {
    const g = G, seen = WG.ui.progress.cards;
    g.view.teach = true;
    if (!seen.includes(cd.id)) seen.push(cd.id);
    const el = document.createElement('div');
    el.className = 'teach';
    el.innerHTML = `<div class="inner" role="dialog" aria-modal="true"><div class="k">LEARN</div><h3>${esc(cd.title)}</h3><p>${esc(cd.body)}</p><button class="btn primary">Got it</button></div>`;
    document.body.appendChild(el);
    const btn = $('button', el);
    btn.focus();
    btn.onclick = () => { el.remove(); g.view.teach = false; };
    el.addEventListener('click', (e) => { if (e.target === el) btn.onclick(); });
  }

  /* ---------- leaving ---------- */
  function leaveDrawer() {
    const g = G, ui = WG.ui;
    if (!g) return;
    g.view.menu = true;
    const el = ui.openDrawer(ui.drawerHead('Leave this level?') + `<div class="dbody"><p class="muted">The round ends now. Compute you earned so far still counts.</p>
      <div class="row"><button class="btn" data-close>Keep playing</button><button class="btn primary" id="really">Leave</button></div></div>`, null, () => { g.view.menu = false; });
    $('#really', el).onclick = () => { ui.closeDrawer(true); g.view.menu = false; g.sim.end('left'); };
  }

  game.start = start;
  game.screen = { mountGraph };
})();
