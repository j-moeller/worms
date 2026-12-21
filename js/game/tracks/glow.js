/* Track glow: the gesture's glow. A halo on the copy (brighter as a hold charges), an orb under the finger (it
 * pulses, kit.pulse) or snapped onto its target (it holds still), a tether back to the copy, lines to the copies
 * picked. It fades out after the
 * gesture; a copy the map zooms into (the zoom mode) keeps its glow. */
(function () {
  'use strict';
  const WG = window.WG;
  const { $, setA, pulse } = WG.kit;

  WG.game.track('glow', ({ state, map }) => {
    const { ringR, mapPt } = map;
    const GV = { id: null, glow: 0, orb: 0, ox: null, oy: 0, or: 20, snap: null, group: [], gk: '', pt: 0, pa: 0, sw: false };
    function step(dt) {
      const layer = $('#gest');
      if (!layer) return;
      const gs = state.input, live = !!gs && (gs.phase === 'hold' || gs.phase === 'held' || gs.phase === 'swipe');
      const z = state.findMode('zoom');
      const id = live ? gs.id : z ? z.id : null;
      const level = live && gs.phase === 'hold' ? 0.3 + 0.7 * gs.p : 1;
      if (id) {
        if (GV.id !== id) Object.assign(GV, { id, glow: 0, orb: 0, ox: null, or: 20, pa: 0 });
        const it = live && gs.phase === 'swipe' && gs.intent;
        GV.snap = it && it.kind === 'attack' ? it.target : null;
        GV.group = it && it.kind === 'link' ? it.picked.slice() : [];
      }
      if (!GV.id) return;
      const a = map.graph.byId[GV.id];
      const k = (tau) => 1 - Math.exp(-dt / tau);
      const on = id === GV.id, swiping = on && live && gs.phase === 'swipe';
      GV.glow += ((on ? level : 0) - GV.glow) * k(on ? 70 : 90);
      GV.orb += ((swiping ? 1 : 0) - GV.orb) * k(swiping ? 50 : 90);
      if (swiping && !GV.sw) GV.pt = 0; // a new swipe: the beat starts from rest
      GV.sw = swiping; GV.pt += dt;
      if (!a || (!on && GV.glow < 0.02)) { layer.innerHTML = ''; GV.id = null; GV.gk = ''; return; }
      if (!layer.firstChild) layer.innerHTML = '<g class="glinks"></g><line class="tether"/><circle class="halo src"/><circle class="orb"/><circle class="orb-core"/>';
      const [links, tether, halo, orb, core] = layer.children;
      setA(halo, { cx: a.x, cy: a.y, r: ringR(a) + 18, opacity: GV.glow });
      const t = GV.snap && map.graph.byId[GV.snap];
      if (swiping) { // on the finger, or springing onto the target
        const p = mapPt(gs.x, gs.y), to = t || p, f = k(t ? 45 : 12);
        if (GV.ox == null) { GV.ox = a.x; GV.oy = a.y; }
        GV.ox += (to.x - GV.ox) * f; GV.oy += (to.y - GV.oy) * f;
        GV.or += ((t ? ringR(t) + 16 : 20) - GV.or) * k(60);
      }
      const ox = GV.ox == null ? a.x : GV.ox, oy = GV.ox == null ? a.y : GV.oy;
      GV.pa += ((swiping && !t ? 1 : 0) - GV.pa) * k(120); // on the finger it beats; on a target it holds still
      const b = pulse(GV.pt, GV.pa);
      setA(orb, { cx: ox, cy: oy, r: GV.or * b.orb, opacity: GV.orb * b.a });
      setA(core, { cx: ox, cy: oy, r: 3.5 * b.core, opacity: t ? 0 : GV.orb });
      setA(tether, { x1: a.x, y1: a.y, x2: ox, y2: oy, opacity: GV.orb });
      const gk = GV.group.join();
      if (GV.gk !== gk) {
        GV.gk = gk;
        links.innerHTML = GV.group.map((gid) => { const b = map.graph.byId[gid]; return b ? `<line class="glink" x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}"/><circle class="halo" cx="${b.x.toFixed(1)}" cy="${b.y.toFixed(1)}" r="${(ringR(b) + 14).toFixed(1)}"/>` : ''; }).join('');
      }
      setA(links, { opacity: GV.glow });
    }
    return { step, mounted() { GV.id = null; GV.gk = ''; } };
  });
})();
