/* Actions: everything the player's input can make happen. Each one changes the state (view, orders, or the
 * engine) and, where the change deserves it, starts an animation or an effect. Nothing here reads the pointer,
 * and nothing draws by itself: the next frame shows the new state. */
(function () {
  'use strict';
  const WG = window.WG, game = WG.game;
  const { esc, buzz, I, skIco, days } = WG.kit;
  let G = null;
  game.onSession((s) => { G = s; });

  const act = (game.act = {
    /* ---------- the view ---------- */
    // a tap on a machine: a copy of the worm is selected; any other machine only bounces
    tapNode(id) {
      if (!G) return;
      if (game.q.isCopy(id)) { act.select(id); return; }
      act.closePanels(); // like any tap outside the strip
      game.anim.bounce(id);
    },
    select(id) {
      game.anim.selectFrom(id); // the ring builds from wherever the machine is now
      G.view.selected = id;
      G.view.defense = false;
    },
    openDefense() { G.view.defense = true; G.view.selected = null; },
    closePanels() { G.view.selected = null; G.view.defense = false; },
    // a strand's countdown tapped: its copies stand out (again: they no longer do)
    toggleStrand(name) {
      G.view.strand = name && G.view.strand !== name ? name : null;
      if (G.view.strand) act.closePanels();
    },
    // a machine picked during a swipe
    highlight(id) { game.fx.land(id, true); },
    // into a copy (the map zooms in; the game waits) and back out
    enter(id) {
      if (!G || G.view.inside || game.anim.zooming() || !game.q.isCopy(id)) return;
      G.view.inside = id;
      buzz(14);
    },
    exit() {
      if (!G || !G.view.inside) return;
      G.view.inside = null;
      buzz(6);
    },

    /* ---------- the game ---------- */
    // the cluster's compute setting (AI-Worm; a classic worm is fixed at High)
    setCompute(id, setting) {
      const n = G.sim.nodes[id], c = G.isAI && n && G.sim.active(n) && G.sim.clusterFor(n);
      if (c) G.sim.setSetting(c.id, setting);
    },
    // an attack order from a copy onto a machine; the same order again stops it (orders.js carries it out)
    order(src, tid) {
      const cur = G.orders[src];
      if (cur && cur.target === tid) { delete G.orders[src]; buzz(6); return; }
      G.orders[src] = { target: tid, last: 0, tried: 0, checked: 0, stalled: false };
      const gn = G.graph.byId[tid], R = game.map.ringR(gn);
      game.fx.ring(gn.x, gn.y, R, R + 22, 'sel-wave', 480, 2);
      buzz(10);
    },
    // copies linked to a board: one cluster
    link(board, ids) {
      if (!G.sim.link(board, ids)) return;
      game.fx.land(board, false);
    },
    // a skill: the cluster runs it now; what it changed shows as effects
    run(cid, o) {
      const sim = G.sim, before = { known: new Set(sim.ai.known), scanned: new Set(sim.ai.scanned) };
      const src = o.src || o.at, fx = game.fx;
      const outcome = sim.assign(cid, o);
      if (!outcome) return null;
      if (outcome === 'failed' || outcome === 'gone') fx.pop(src, 'fail');
      if (o.skill === 'research') fx.pop(src, 'learn');
      if (outcome === 'infected' && o.target) G.fx.playerCap = o.target; // your own pick: a stronger hit
      if (outcome === 'failed' && o.target) fx.miss(src, o.target);
      if (o.skill === 'recon') fx.radar(src, [...sim.ai.known].filter((x) => !before.known.has(x)));
      if (o.skill === 'scan') fx.probe(src, [...sim.ai.scanned].filter((x) => !before.scanned.has(x) && x !== src));
      return outcome;
    },
    lieLow(id) { const n = G.sim.nodes[id]; if (G.sim.lieLow(n)) game.fx.pop(id, 'hush'); },
    /* Mutate: the skill tree opens; the cluster learns the picked skill for the whole worm and splits into two
     * new strands. Its recharge cost grows with the skill. The game waits while the tree is open. */
    mutate(c, o) {
      if (o.why) return;
      const g = G, sim = g.sim, k = sim.clusterNodes(c).length, rate = sim.pool(c), ui = WG.ui;
      const st = (id) => (sim.skills.has(id) ? 'own' : sim.canLearn(id) ? 'open' : 'locked');
      let tab = ui.CLASS_ORDER.find((cl) => sim.learnable().some((id) => WG.SKILLS[id].cls === cl)) || 'attack', sel = null;
      const draw = () => {
        const cost = sel && st(sel) === 'open' ? sim.mutateCost(k, sel) : 0;
        const foot = !sel ? '' : st(sel) === 'own' ? '<div class="sk-buy"><span></span><span class="chip owned">Owned</span></div>'
          : cost ? `<div class="sk-buy"><span class="sk-cost"><span class="price">${I.bolt}${cost}</span><small>recharge ${esc(days(cost, rate))}</small></span><button class="btn buy" data-learn="${sel}">Learn</button></div>` : '';
        mutateEl.innerHTML = `<div class="screen skills-screen" role="dialog" aria-modal="true" aria-label="Mutate">
          <div class="top"><button class="icon-btn" data-mback aria-label="Back">${I.back}</button><h2><span class="ico skills-ico">${skIco('mutate')}</span>Mutate</h2></div>
          ${ui.skTabs(tab)}
          <div class="sk-body">
            <div class="sk-area">${ui.treeHTML(tab, sel, st)}</div>
            ${sel ? `<aside class="sk-detail">${ui.skInfo(sel)}${foot}</aside>` : ''}
          </div></div>`;
      };
      act.closeMutate();
      mutateEl = document.createElement('div');
      mutateEl.className = 'sk-pick';
      mutateEl.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        if (b.dataset.tab) { tab = b.dataset.tab; sel = null; draw(); }
        else if (b.dataset.sk) { sel = sel === b.dataset.sk ? null : b.dataset.sk; draw(); }
        else if ('unsel' in b.dataset) { sel = null; draw(); }
        else if ('mback' in b.dataset) act.closeMutate();
        else if (b.dataset.learn) {
          act.closeMutate();
          if (G === g) act.run(c.id, Object.assign({}, o, { gain: b.dataset.learn }));
        }
      });
      g.view.menu = true;
      draw();
      document.body.appendChild(mutateEl);
    },
    closeMutate() {
      if (!mutateEl) return false;
      mutateEl.remove(); mutateEl = null;
      if (G) G.view.menu = false;
      return true;
    },
  });
  let mutateEl = null;
})();
