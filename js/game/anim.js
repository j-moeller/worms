/* Animation state: what moves on the map over time because the state or the input changed. Each track keeps
 * its own state, follows what it reads (the view, the gesture) or what it hears (selected, poked), and is
 * stepped with the frame, after the state is drawn:
 *   press    the machine under a still finger sinks (CSS, [data-pressed])
 *   select   the selected copy's compute ring builds and the copy grows with it; when the ring closes the copy
 *            takes the weight (select:landed). A copy let go unwinds: the ring runs back to the top, last
 *            segment first, and the copy shrinks in step. A poked machine bounces (bounce:landed).
 *   shake    a copy being held trembles, more as the hold charges
 *   glow     the gesture's glow: a halo on the copy (brighter as a hold charges), an orb under the finger or
 *            snapped onto its target, a tether back to the copy, lines to the copies picked
 *   zoom     into a copy (view.inside) and back out: the map zooms in on it while everything else fades, and
 *            the inside opens from within its ring, a circle that grows past the screen. Out is the same,
 *            backwards. It says zoom:start and zoom:end; while it runs, the game waits and the map takes no
 *            gesture.
 * One-shot effects (rings, sparks, travelling dots, pops) are fx.js. */
(function () {
  'use strict';
  const WG = window.WG;
  const { $, reduceMotion, setA, easeInOutQuad, smooth } = WG.kit;
  const ZOOM_IN = 760, ZOOM_OUT = 520;
  const BUILD_MS = 230, UNWIND_MS = 200;
  const LIFT = { s: 1.07, y: -2 }; // the chosen machine grows to this while its ring builds

  WG.game.define('anim', ['state', 'bus', 'map'], ({ state, bus, map }) => {
    const { nodeEl, ringR, mapPt, stagePt } = map;
    /* ---------- press ---------- */
    let pressed = null;
    function stepPress() {
      const gs = state.input, id = gs && (gs.phase === 'press' || gs.phase === 'hold') ? gs.id : null;
      const el = id && nodeEl(id);
      if (id === pressed && (!el || el.hasAttribute('data-pressed'))) return;
      for (const g of document.querySelectorAll('#graph [data-pressed]')) g.removeAttribute('data-pressed');
      pressed = id;
      if (el) el.setAttribute('data-pressed', '');
    }

    /* ---------- select ---------- */
    const SEL = { id: null, ap: 1, landed: true, retap: false, press: null, segs: [], base: null };
    const UNW = []; // machines being let go: { id, press, segs, ap, run, wait }
    const BOOP = []; // machines tapped without a menu: they grow, land and let go again: { id, press, ap, base }
    // a poked machine: it grows as if selected, squashes at the top, and settles back
    function bounce(id) {
      const el = nodeEl(id), press = el && el.querySelector('.press');
      if (!press) return;
      if (reduceMotion) { bus.emit('bounce:landed', { id }); return; }
      for (const list of [BOOP, UNW]) for (let i = list.length - 1; i >= 0; i--) if (list[i].id === id) { if (list === UNW) unwound(list[i]); list.splice(i, 1); }
      const m = /matrix\(([^)]+)\)/.exec(getComputedStyle(press).transform);
      const v = m ? m[1].split(',').map(Number) : [1, 0, 0, 1, 0, 0];
      press.style.transition = 'none';
      BOOP.push({ id, press, ap: 0, base: { s: v[0], y: v[5] } });
    }
    // where the machine's growth starts: read when it is selected, before it is drawn selected
    function selectFrom(id) {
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
    function stepSelect(dt) {
      const sel = state.view.selected, id = sel && map.graph.byId[sel] ? sel : null;
      if (id !== SEL.id) {
        letGo();
        // picked again while it was still unwinding: build on from there
        const k = UNW.findIndex((u) => u.id === id);
        const ap = k >= 0 ? UNW[k].ap : 0;
        if (k >= 0) { unwound(UNW[k]); UNW.splice(k, 1); }
        Object.assign(SEL, { id, ap, landed: false, retap: false, press: null, segs: [] });
        if (id) { if (!SEL.base) SEL.base = { s: 1, y: 0 }; selParts(id); }
      }
      // a bounce: grow as if selected, squash at the top, hold for the squash, then let go
      for (let i = BOOP.length - 1; i >= 0; i--) {
        const b = BOOP[i];
        if (!b.press.isConnected) { BOOP.splice(i, 1); continue; }
        b.ap = Math.min(1, b.ap + dt / BUILD_MS);
        const e = easeInOutQuad(b.ap);
        b.press.style.transform = `translateY(${(b.base.y + (LIFT.y - b.base.y) * e).toFixed(2)}px) scale(${(b.base.s + (LIFT.s - b.base.s) * e).toFixed(4)})`;
        if (b.ap >= 1) { BOOP.splice(i, 1); bus.emit('bounce:landed', { id: b.id }); UNW.push({ id: b.id, press: b.press, segs: [], ap: 1, run: false, wait: 320 }); }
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
      if (!SEL.landed && SEL.ap >= 1) { SEL.landed = true; bus.emit('select:landed', { id, again: SEL.retap }); }
    }

    /* ---------- shake: the held copy trembles, more as the hold charges ---------- */
    const SH = { id: null, t: 0 };
    function stepShake(dt) {
      const gs = state.input, id = gs && gs.phase === 'hold' && !reduceMotion ? gs.id : null;
      if (SH.id && SH.id !== id) { still(SH.id); SH.id = null; }
      if (!id) return;
      if (SH.id !== id) { SH.id = id; SH.t = 0; }
      SH.t += dt;
      const land = nodeEl(id) && nodeEl(id).querySelector('.land');
      if (!land) return;
      const p = gs.p, a = 0.3 + 1.7 * p * p, r = 3 * p * p, t = SH.t;
      land.style.translate = `${(a * Math.sin(t * 0.16)).toFixed(2)}px ${(0.7 * a * Math.sin(t * 0.21 + 1.3)).toFixed(2)}px`;
      land.style.rotate = `${(r * Math.sin(t * 0.13 + 0.7)).toFixed(2)}deg`;
    }
    function still(id) {
      const land = nodeEl(id) && nodeEl(id).querySelector('.land');
      if (land) { land.style.translate = ''; land.style.rotate = ''; }
    }

    /* ---------- glow: the gesture's halo, orb, tether and links; it fades out after the gesture ---------- */
    const GV = { id: null, glow: 0, orb: 0, ox: null, oy: 0, or: 20, snap: null, group: [], gk: '' };
    function stepGlow(dt) {
      const layer = $('#gest');
      if (!layer) return;
      const gs = state.input, live = !!gs && (gs.phase === 'hold' || gs.phase === 'held' || gs.phase === 'swipe');
      const id = live ? gs.id : Z.id; // a copy the map zooms into keeps its glow
      const level = live && gs.phase === 'hold' ? 0.3 + 0.7 * gs.p : 1;
      if (id) {
        if (GV.id !== id) Object.assign(GV, { id, glow: 0, orb: 0, ox: null, or: 20 });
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
      if (!a || (!on && GV.glow < 0.02)) { layer.innerHTML = ''; GV.id = null; GV.gk = ''; return; }
      if (!layer.firstChild) layer.innerHTML = '<g class="glinks"></g><line class="tether"/><circle class="halo src"/><circle class="orb"/><circle class="orb-core" r="3.5"/>';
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
      setA(orb, { cx: ox, cy: oy, r: GV.or, opacity: GV.orb });
      setA(core, { cx: ox, cy: oy, opacity: t ? 0 : GV.orb });
      setA(tether, { x1: a.x, y1: a.y, x2: ox, y2: oy, opacity: GV.orb });
      const gk = GV.group.join();
      if (GV.gk !== gk) {
        GV.gk = gk;
        links.innerHTML = GV.group.map((gid) => { const b = map.graph.byId[gid]; return b ? `<line class="glink" x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}"/><circle class="halo" cx="${b.x.toFixed(1)}" cy="${b.y.toFixed(1)}" r="${(ringR(b) + 14).toFixed(1)}"/>` : ''; }).join('');
      }
      links.setAttribute('opacity', GV.glow.toFixed(2));
    }

    /* ---------- zoom: into a copy (view.inside) and back out ----------
     * The map's viewBox closes in on the copy, slowly at first, then faster, as if reaching into it, while the
     * copy glides to the middle of the screen. Everything else fades (--zf), the copy last (--zn). The inside
     * (#inside, drawn by render.js) shows through the copy's ring, a circle that grows with the zoom until it
     * passes every corner of the screen. */
    const Z = { id: null, p: 0, dir: 0, x: 0, y: 0, dx: 0, dy: 0, k: 1, r: 1, S: 0 };
    function stepZoom(dt) {
      const want = state.view.inside;
      if (want && !Z.id) zoomStart(want);
      else if (Z.id && want !== Z.id) Z.dir = -1; // out (to go into another copy, out first)
      if (!Z.id) return;
      Z.p = reduceMotion ? (Z.dir > 0 ? 1 : 0) : Math.max(0, Math.min(1, Z.p + (Z.dir * dt) / (Z.dir > 0 ? ZOOM_IN : ZOOM_OUT)));
      if (Z.p <= 0 && Z.dir < 0) { zoomEnd(); return; }
      zoomApply();
    }
    function zoomStart(id) {
      if (!map.graph.byId[id]) return;
      Object.assign(Z, { id, p: 0, dir: 1 });
      zoomGeom();
      $('#game').classList.add('zooming');
      bus.emit('zoom:start', { id });
    }
    // where the copy is on the screen (relative to the game) at the map's own scale, the way to the middle, its
    // ring there, and how far the map must zoom for the ring to pass the corners
    function zoomGeom() {
      const gn = map.graph.byId[Z.id], gm = $('#game').getBoundingClientRect(), st = $('.stage').getBoundingClientRect();
      const svg = $('#graph'), vb = svg.getAttribute('viewBox');
      svg.setAttribute('viewBox', `0 0 ${map.graph.W} ${map.graph.H}`); // measured on the whole map
      const p = stagePt(gn.x, gn.y);
      svg.setAttribute('viewBox', vb);
      const x = st.left - gm.left + p.x, y = st.top - gm.top + p.y, r = ringR(gn) * p.k;
      const far = Math.hypot(gm.width / 2, gm.height / 2);
      Object.assign(Z, { x, y, dx: gm.width / 2 - x, dy: gm.height / 2 - y, k: p.k, r, S: Math.max(3, (far / r) * 1.15) });
    }
    function zoomApply() {
      const svg = $('#graph'), gn = map.graph.byId[Z.id], el = nodeEl(Z.id), inside = $('#inside');
      if (!svg || !gn) return;
      if (el && !el.hasAttribute('data-zoom')) el.setAttribute('data-zoom', '');
      const s = Math.exp(Math.log(Z.S) * Z.p * Z.p), e = easeInOutQuad(Z.p), W = map.graph.W, H = map.graph.H;
      // the copy, s times larger, at its spot moved e of the way to the middle
      const vx = gn.x - gn.x / s - (Z.dx * e) / (Z.k * s), vy = gn.y - gn.y / s - (Z.dy * e) / (Z.k * s);
      svg.setAttribute('viewBox', `${vx.toFixed(2)} ${vy.toFixed(2)} ${(W / s).toFixed(2)} ${(H / s).toFixed(2)}`);
      $('#game').style.setProperty('--zf', smooth(0, 0.45, Z.p).toFixed(3));
      $('#game').style.setProperty('--zn', smooth(0.7, 1, Z.p).toFixed(3));
      if (inside) {
        const open = Z.p >= 1;
        inside.style.clipPath = open ? 'none' : `circle(${Math.max(0, (Z.r - 3) * s).toFixed(1)}px at ${(Z.x + Z.dx * e).toFixed(1)}px ${(Z.y + Z.dy * e).toFixed(1)}px)`;
        inside.style.opacity = smooth(0.42, 0.78, Z.p).toFixed(3);
        inside.classList.toggle('open', open);
      }
    }
    function zoomEnd() {
      const svg = $('#graph'), el = Z.id && nodeEl(Z.id), gm = $('#game');
      if (svg && map.graph) svg.setAttribute('viewBox', `0 0 ${map.graph.W} ${map.graph.H}`);
      if (el) el.removeAttribute('data-zoom');
      if (gm) { gm.classList.remove('zooming'); gm.style.removeProperty('--zf'); gm.style.removeProperty('--zn'); }
      const id = Z.id;
      Object.assign(Z, { id: null, p: 0, dir: 0, S: 0 });
      bus.emit('zoom:end', { id });
    }

    /* ---------- every frame ---------- */
    function step(dt) {
      if (!map.graph) return;
      stepPress();
      stepSelect(dt);
      stepShake(dt);
      stepZoom(dt);
      stepGlow(dt);
    }
    bus.on('selected', ({ id }) => selectFrom(id));
    bus.on('poked', ({ id }) => bounce(id));
    // a new layout: the tracks let go of the old drawing, and the zoom measures the new one; a new size: it measures
    bus.on('map:mounted', () => {
      pressed = null; SH.id = null;
      GV.id = null; GV.gk = '';
      if (Z.id) zoomGeom();
    });
    bus.on('map:resized', () => { if (Z.id) zoomGeom(); });

    return { step };
  });
})();
