/* Track zoom: into a copy (the inside mode) and back out. The map's viewBox closes in on the copy, slowly at
 * first, then faster, as if reaching into it, while the copy glides to the middle of the screen. Everything else
 * fades (--zf), the copy last (--zn). The inside (#inside, drawn by render.js) shows through the copy's ring, a
 * circle that grows with the zoom until it passes every corner of the screen. Out is the same, backwards. It
 * says zoom:start and zoom:end; in between the zoom mode is on the stack (the game waits, no gestures). */
(function () {
  'use strict';
  const WG = window.WG;
  const { $, reduceMotion, easeInOutQuad, smooth } = WG.kit;
  const ZOOM_IN = 760, ZOOM_OUT = 520;

  WG.game.track('zoom', ({ state, bus, map }) => {
    const { nodeEl, ringR, stagePt } = map;
    const Z = { id: null, p: 0, dir: 0, x: 0, y: 0, dx: 0, dy: 0, k: 1, r: 1, S: 0, drawn: -1 };
    function step(dt) {
      const want = state.view.inside;
      if (want && !Z.id) start(want);
      else if (Z.id && want !== Z.id) Z.dir = -1; // out (to go into another copy, out first)
      if (!Z.id) return;
      Z.p = reduceMotion ? (Z.dir > 0 ? 1 : 0) : Math.max(0, Math.min(1, Z.p + (Z.dir * dt) / (Z.dir > 0 ? ZOOM_IN : ZOOM_OUT)));
      if (Z.p <= 0 && Z.dir < 0) { end(); return; }
      if (Z.p !== Z.drawn) apply(); // inside, the zoom stands still: nothing to write
    }
    function start(id) {
      if (!map.graph.byId[id]) return;
      Object.assign(Z, { id, p: 0, dir: 1 });
      measure();
      $('#game').classList.add('zooming');
      bus.emit('zoom:start', { id });
    }
    // where the copy is on the screen (relative to the game) at the map's own scale, the way to the middle, its
    // ring there, and how far the map must zoom for the ring to pass the corners
    function measure() {
      const gn = map.graph.byId[Z.id], gm = $('#game').getBoundingClientRect(), st = $('.stage').getBoundingClientRect();
      const svg = $('#graph'), vb = svg.getAttribute('viewBox');
      svg.setAttribute('viewBox', `0 0 ${map.graph.W} ${map.graph.H}`); // measured on the whole map
      const p = stagePt(gn.x, gn.y);
      svg.setAttribute('viewBox', vb);
      const x = st.left - gm.left + p.x, y = st.top - gm.top + p.y, r = ringR(gn) * p.k;
      const far = Math.hypot(gm.width / 2, gm.height / 2);
      Object.assign(Z, { x, y, dx: gm.width / 2 - x, dy: gm.height / 2 - y, k: p.k, r, S: Math.max(3, (far / r) * 1.15), drawn: -1 });
    }
    function apply() {
      const svg = $('#graph'), gn = map.graph.byId[Z.id], el = nodeEl(Z.id), inside = $('#inside');
      if (!svg || !gn) return;
      Z.drawn = Z.p;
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
    // the map as it was
    function reset() {
      const svg = $('#graph'), el = Z.id && nodeEl(Z.id), gm = $('#game');
      if (svg && map.graph) svg.setAttribute('viewBox', `0 0 ${map.graph.W} ${map.graph.H}`);
      if (el) el.removeAttribute('data-zoom');
      if (gm) { gm.classList.remove('zooming'); gm.style.removeProperty('--zf'); gm.style.removeProperty('--zn'); }
      const id = Z.id;
      Object.assign(Z, { id: null, p: 0, dir: 0, S: 0, drawn: -1 });
      return id;
    }
    function end() { bus.emit('zoom:end', { id: reset() }); }
    // a new layout or size: measure again (and draw again)
    const again = () => { if (Z.id) measure(); };
    return { step, mounted: again, resized: again, dispose() { if (Z.id) reset(); } };
  });
})();
