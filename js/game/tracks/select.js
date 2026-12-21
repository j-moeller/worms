/* Track select: the selected copy's compute ring builds and the copy grows with it; when the ring closes the copy
 * takes the weight (select:landed). A copy let go unwinds: the ring runs back to the top, last segment first,
 * and the copy shrinks in step. A poked machine bounces: it grows as if selected, squashes at the top, and
 * settles back (bounce:landed). Hears selected (where the growth starts) and poked. */
(function () {
  'use strict';
  const WG = window.WG;
  const { reduceMotion, easeInOutQuad, setAttr } = WG.kit;
  const BUILD_MS = 230, UNWIND_MS = 200;
  const LIFT = { s: 1.07, y: -2 }; // the chosen machine grows to this while its ring builds

  WG.game.track('select', ({ state, bus, map }) => {
    const { nodeEl } = map;
    const SEL = { id: null, ap: 1, landed: true, retap: false, press: null, segs: [], base: null };
    const UNW = []; // machines being let go: { id, press, segs, ap, run, wait }
    const BOOP = []; // machines tapped without a menu: they grow, land and let go again: { id, press, ap, base }
    const scaleOf = (press) => {
      const m = press && /matrix\(([^)]+)\)/.exec(getComputedStyle(press).transform);
      const v = m ? m[1].split(',').map(Number) : [1, 0, 0, 1, 0, 0];
      return { s: v[0], y: v[5] };
    };
    const lift = (b, e) => `translateY(${(b.y + (LIFT.y - b.y) * e).toFixed(2)}px) scale(${(b.s + (LIFT.s - b.s) * e).toFixed(4)})`;

    function bounce(id) {
      const el = nodeEl(id), press = el && el.querySelector('.press');
      if (!press) return;
      if (reduceMotion) { bus.emit('bounce:landed', { id }); return; }
      for (const list of [BOOP, UNW]) for (let i = list.length - 1; i >= 0; i--) if (list[i].id === id) { if (list === UNW) unwound(list[i]); list.splice(i, 1); }
      const base = scaleOf(press);
      press.style.transition = 'none';
      BOOP.push({ id, press, ap: 0, base });
    }
    // where the machine's growth starts: read when it is selected, before it is drawn selected
    function selectFrom(id) {
      SEL.base = scaleOf(nodeEl(id) && nodeEl(id).querySelector('.press'));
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
        setAttr(g.c, 'stroke-dasharray', `${done ? g.L : vis.toFixed(2)} ${g.C}`);
        const op = vis < 0.4 ? '0' : ''; // no round-cap dot before it starts
        if (g.c.style.opacity !== op) g.c.style.opacity = op;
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
    function step(dt) {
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
        b.press.style.transform = lift(b.base, easeInOutQuad(b.ap));
        if (b.ap >= 1) { BOOP.splice(i, 1); bus.emit('bounce:landed', { id: b.id }); UNW.push({ id: b.id, press: b.press, segs: [], ap: 1, run: false, wait: 320 }); }
      }
      for (let i = UNW.length - 1; i >= 0; i--) {
        const u = UNW[i];
        if (!u.press.isConnected) { UNW.splice(i, 1); continue; }
        if (u.wait > 0) { u.wait -= dt; continue; }
        u.ap = Math.max(0, u.ap - dt / UNWIND_MS);
        const e = easeInOutQuad(u.ap);
        if (u.run) drawSegs(u.segs, e, false);
        u.press.style.transform = lift({ s: 1, y: 0 }, e);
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
        const tf = SEL.press.parentNode.hasAttribute('data-pressed') ? '' : lift(SEL.base || { s: 1, y: 0 }, e);
        if (SEL.press.style.transform !== tf) SEL.press.style.transform = tf;
      }
      if (!SEL.landed && SEL.ap >= 1) { SEL.landed = true; bus.emit('select:landed', { id, again: SEL.retap }); }
    }
    bus.on('selected', ({ id }) => selectFrom(id));
    bus.on('poked', ({ id }) => bounce(id));
    return { step };
  });
})();
