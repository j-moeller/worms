/* The game screen: the composition root. It builds a level's parts (game.compose), puts up the markup, wires the
 * DOM to them and starts the frame. Every button only posts a command; keys go to the controls; the map's
 * pointer events go through input to the gesture machine. Nothing else here knows how the parts work.
 *   WG.game.start(level, opts)   from the level screens (ui.js)
 *   WG.game.current              the running level's parts (state, bus, …), for a look in the console
 *   WG.game.lastLog              the recording of the last level played (record.js)
 *   WG.game.replay(log, { speed })   a recording plays itself on the game screen (replay.js) */
(function () {
  'use strict';
  const WG = window.WG, game = WG.game, T = WG.TUN;
  const { $, esc, reduceMotion, on, I, buzz } = WG.kit;

  let debriefAt = 0; // the debrief of the level that just ended, on its way
  function start(level, opts) {
    clearTimeout(debriefAt); // a new level (or a replay) before the last one's debrief: no debrief
    if (game.current) end(game.current);
    game.report.reset();
    const parts = game.compose({
      level, opts: Object.assign({ seenCards: WG.ui.progress.cards }, opts),
      bus: game.createBus({ quiet: ['engine:changed', 'panel:touch', 'gesture:heldMove'] }), config: game.config, ui: WG.ui, charge: WG.charge, buzz,
    });
    game.current = parts;
    WG.ui.show(markup(parts.state.isAI), () => wire(parts));
  }
  // the level's parts go; its recording stays for a look (WG.game.lastLog)
  function end(parts) {
    if (parts.gone) return;
    parts.gone = true;
    try { game.lastLog = parts.record.log(); } catch (e) { game.report(e, 'record'); }
    if (game.current === parts) game.current = null;
    parts.dispose();
  }
  game.replay = (log, { speed } = {}) => {
    const level = WG.LEVELS.find((l) => l.id === log.level);
    if (!level) throw new Error(`no level ${log.level}`);
    start(level, Object.assign({}, log.opts, { seed: log.seed, replay: log, speed }));
  };

  const markup = (isAI) => `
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
      </div>`;

  // the DOM, wired to the parts; returns the cleanup that show() runs when the screen goes
  function wire(parts) {
    const { state, bus, map, input, gesture, controls, loop, opening, replay } = parts;
    const post = (name, data) => () => bus.post(name, data);
    const gm = $('#game'), off = [];
    const listen = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); off.push(() => el.removeEventListener(ev, fn, o)); };

    map.mount();
    off.push(input.attach($('#graph-wrap'), gesture.feed));
    $('#leave').onclick = post('askLeave');
    const det = $('#detect');
    det.onclick = post('openDefense');
    det.onkeydown = (e) => { if (state.clickable(det) && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); bus.post('openDefense'); } };
    const panel = $('#panel'), strip = $('#strip');
    on(panel, '[data-pclose]', 'click', post('closePanels'));
    on(strip, '[data-set]', 'click', (b) => bus.post('setCompute', { id: b.dataset.for, setting: b.dataset.set }));
    // never swap the strip's buttons under a finger
    for (const el of [panel, strip]) el.addEventListener('pointerdown', () => bus.emit('panel:touch', { down: true }));
    listen(window, 'pointerup', () => setTimeout(() => bus.emit('panel:touch', { down: false }), 0));
    on(gm, '[data-exit]', 'click', post('exit'));
    // a mode may let only some clicks by (the opening: INFECT and leaving)
    gm.addEventListener('click', (e) => { if (!state.clickable(e.target)) e.stopImmediatePropagation(); }, true);
    // strands, and a tap outside the strip or the panel
    gm.addEventListener('click', (e) => {
      const st = e.target.closest('[data-strand]');
      if (st) { bus.post('toggleStrand', { name: st.dataset.strand }); return; }
      if (state.view.strand && !e.target.closest('#panel')) bus.post('toggleStrand', { name: null });
      if (e.target.closest('#panel, #strip, [data-node], [data-bubble], #detect, #inside, button')) return;
      bus.post('closePanels');
    });
    gm.addEventListener('keydown', (e) => { const st = e.target.closest && e.target.closest('[data-strand]'); if (st && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); st.click(); } });
    listen(document, 'keydown', (e) => { if (e.key === 'Escape' && !WG.ui.drawerOpen) controls.escape(); });
    listen(document, 'visibilitychange', loop.resync);
    let rt = 0;
    listen(window, 'resize', () => { clearTimeout(rt); rt = setTimeout(map.mount, 150); });
    // the end: the map stays a moment, then the debrief (a replay changes no progress)
    bus.on('level:over', ({ sim }) => {
      end(parts);
      debriefAt = setTimeout(() => WG.ui.debrief(sim, { save: !replay.active }), reduceMotion ? 300 : 1400);
    });
    // a recording that never began the game: the player begins it
    bus.on('replay:done', () => { if (state.view.opening) opening.start(); });

    loop.start();
    if (!replay.active) opening.start(); // a replay begins the game itself (the recorded begin)
    return () => {
      clearTimeout(rt);
      for (const f of off) f();
      end(parts);
    };
  }

  game.start = start;
})();
