/* The Mutate tree, a view: when Mutate is picked (mutate:opened) the skill tree opens over the map; the cluster
 * learns the picked skill for the whole worm and splits into two new strands. Its recharge cost grows with the
 * skill. Learning posts 'learn', the back button 'closeMenu'; it closes when the menu does (menu:closed). The
 * game waits while it is open (view.menu). */
(function () {
  'use strict';
  const WG = window.WG;
  const { esc, I, skIco, days } = WG.kit;

  WG.game.define('tree', ['state', 'bus', 'ui'], ({ state, bus, ui }) => {
    let el = null;
    function open({ cid, o }) {
      const sim = state.sim, c = sim.ai.clusters[cid];
      if (!c) return;
      const k = sim.clusterNodes(c).length, rate = sim.pool(c);
      const st = (id) => (sim.skills.has(id) ? 'own' : sim.canLearn(id) ? 'open' : 'locked');
      let tab = ui.CLASS_ORDER.find((cl) => sim.learnable().some((id) => WG.SKILLS[id].cls === cl)) || 'attack', sel = null;
      const draw = () => {
        const cost = sel && st(sel) === 'open' ? sim.mutateCost(k, sel) : 0;
        const foot = !sel ? '' : st(sel) === 'own' ? '<div class="sk-buy"><span></span><span class="chip owned">Owned</span></div>'
          : cost ? `<div class="sk-buy"><span class="sk-cost"><span class="price">${I.bolt}${cost}</span><small>recharge ${esc(days(cost, rate))}</small></span><button class="btn buy" data-learn="${sel}">Learn</button></div>` : '';
        el.innerHTML = `<div class="screen skills-screen" role="dialog" aria-modal="true" aria-label="Mutate">
          <div class="top"><button class="icon-btn" data-mback aria-label="Back">${I.back}</button><h2><span class="ico skills-ico">${skIco('mutate')}</span>Mutate</h2></div>
          ${ui.skTabs(tab)}
          <div class="sk-body">
            <div class="sk-area">${ui.treeHTML(tab, sel, st)}</div>
            ${sel ? `<aside class="sk-detail">${ui.skInfo(sel)}${foot}</aside>` : ''}
          </div></div>`;
      };
      close();
      el = document.createElement('div');
      el.className = 'sk-pick';
      el.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        if (b.dataset.tab) { tab = b.dataset.tab; sel = null; draw(); }
        else if (b.dataset.sk) { sel = sel === b.dataset.sk ? null : b.dataset.sk; draw(); }
        else if ('unsel' in b.dataset) { sel = null; draw(); }
        else if ('mback' in b.dataset) bus.post('closeMenu');
        else if (b.dataset.learn) bus.post('learn', { cid, o, gain: b.dataset.learn });
      });
      draw();
      document.body.appendChild(el);
    }
    function close() { if (el) { el.remove(); el = null; } }

    bus.on('mutate:opened', open);
    bus.on('menu:closed', close);
    return { dispose: close };
  });
})();
