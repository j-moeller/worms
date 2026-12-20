/* Tutorial: a staged first level that introduces the game one step at a time.
 * No simulation runs here: every step is scripted and waits for the player.
 * Depends on graph.js (machine shapes) and ui.js (screens, WG.ui.show). */
(function () {
  'use strict';
  const WG = window.WG;
  const SVGNS = 'http://www.w3.org/2000/svg';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const HOLE = 'var(--hole0, #FF9F45)'; // the first hole colour on the map (a style can swap it)
  const ARC_GAP = 7;
  // the network: the first laptop, then what reconnaissance finds
  const NET = [
    { id: 'lap-01', icon: 'laptop', x: 300, y: 300 },
    { id: 'rt-01', icon: 'router', x: 525, y: 272 },
    { id: 'srv-01', icon: 'server1', x: 735, y: 168 },
    { id: 'lap-02', icon: 'laptop', x: 728, y: 392 },
  ];
  const LINKS = [['lap-01', 'rt-01'], ['rt-01', 'srv-01'], ['rt-01', 'lap-02']];
  const FULL = { x: 0, y: 0, w: 1000, h: 560 };
  const CLOSE_UP = { x: 300 - 360, y: 300 - 201.6, w: 720, h: 403.2 }; // the first laptop, zoomed in

  const WELCOME = [
    'Security means knowing what an attacker is capable of. You can only defend against what you understand.',
    'Here you learn about network security: what a company network is made of, and how an attack moves through it.',
    'To do that, you will play computer worms. And something new: how AI can become a new kind of threat.',
    'But first, let’s start off easy.',
  ];

  const ICO = {
    exit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 4H5v16h5M14 8l4 4-4 4M18 12H9"/></svg>',
    next: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    infect: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="3.2" fill="currentColor"/><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4M5.3 5.3l2.8 2.8M15.9 15.9l2.8 2.8M18.7 5.3l-2.8 2.8M8.1 15.9l-2.8 2.8"/></svg>',
    radar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><path d="M12 12l6.4-6.4"/></svg>',
    scan: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M20 20l-4.8-4.8"/><circle cx="10.5" cy="10.5" r="2.2" fill="currentColor"/></svg>',
    bolt: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M13 2L4 14h7l-1 8 9-12h-7z"/></svg>',
  };
  const CU_GOAL = 100; // where the compute bar is full

  const ease = {
    out: (t) => 1 - Math.pow(1 - t, 3),
    gentle: (t) => 1 - (1 - t) * (1 - t), // a steadier ease-out, for the radar
    in: (t) => t * t * t,
    inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    back: (t) => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
  };
  const SPRING = 'cubic-bezier(.2,1.4,.4,1)';
  const CANCEL = Symbol('cancel');
  const quiet = (p) => p.catch((e) => { if (e !== CANCEL) throw e; }); // effects may outlive the screen
  const buzz = (ms) => { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* not supported */ } };

  function svgEl(tag, attrs) {
    const el = document.createElementNS(SVGNS, tag);
    for (const k in attrs) el.setAttribute(k, attrs[k]);
    return el;
  }
  function shapeIcon(icon) {
    const sh = WG.shapeOf(icon), r = sh.r + 1;
    return `<svg class="shape-ico" viewBox="${-r} ${-r} ${2 * r} ${2 * r}" aria-hidden="true"><g transform="scale(${sh.scale})"><path class="b" d="${sh.sil}"/><path class="o" d="${sh.line}"/><path class="dt" d="${sh.detail}"/></g></svg>`;
  }
  // bubble text: plain strings, {em: '…'} for a highlighted word, {icon: key} for a machine icon
  const em = (t) => ({ em: t });
  const icon = (k) => ({ icon: k });

  function nodeSvg(n) {
    const sh = WG.shapeOf(n.icon), R = sh.r + ARC_GAP;
    return `<g class="nd clean" data-tn="${n.id}" transform="translate(${n.x} ${n.y})" opacity="0">
      <g class="tin">
        <circle class="fog-ring" r="15"/><text class="unknown-mark" y="5">?</text>
        <g class="icon" transform="scale(${sh.scale})">
          <path class="body" d="${sh.sil}"/>
          <rect class="fill" clip-path="url(#tclip-${n.icon})" x="${-sh.ext}" y="${sh.bottom}" width="${2 * sh.ext}" height="0"/>
          <path class="outline" d="${sh.line}"/>
          <path class="detail" d="${sh.detail}"/>
        </g>
        <g class="cves"></g>
      </g>
      <text class="nlabel" y="${(R + 18).toFixed(1)}" text-anchor="middle">${esc(n.id)}</text>
      <circle class="hit" r="${(R + 6).toFixed(1)}"/>
    </g>`;
  }

  function start() {
    const icons = [...new Set(NET.map((n) => n.icon))];
    WG.ui.show(`
      <div class="tut" id="tut">
        <svg class="tut-map" id="tut-map" viewBox="${FULL.x} ${FULL.y} ${FULL.w} ${FULL.h}" preserveAspectRatio="xMidYMid meet" aria-label="Network">
          <defs>${icons.map((k) => `<clipPath id="tclip-${k}"><path d="${WG.shapeOf(k).sil}"/></clipPath>`).join('')}</defs>
          <g class="edges">${LINKS.map(([a, b]) => { const p = NET.find((n) => n.id === a), q = NET.find((n) => n.id === b); return `<line class="edge fog" data-tl="${a}|${b}" x1="${p.x}" y1="${p.y}" x2="${q.x}" y2="${q.y}" opacity="0"/>`; }).join('')}</g>
          <g class="nodes">${NET.map(nodeSvg).join('')}</g>
          <g class="tfx"></g>
        </svg>
        <div class="tut-ui" id="tut-ui">
          <button class="icon-btn tut-exit" id="tut-exit" aria-label="Leave tutorial">${ICO.exit}</button>
          <i class="tsafe" aria-hidden="true"></i>
        </div>
      </div>`, () => {
      const S = stage();
      const onResize = () => S.relayout();
      window.addEventListener('resize', onResize);
      document.getElementById('tut-exit').onclick = () => WG.ui.startScreen();
      script(S).catch((e) => { if (e !== CANCEL) throw e; });
      return () => { S.alive = false; window.removeEventListener('resize', onResize); };
    });
  }

  /* everything a step needs: timing, camera, coordinates, effects, bubbles and buttons */
  function stage() {
    const root = document.getElementById('tut');
    const svg = document.getElementById('tut-map');
    const ui = document.getElementById('tut-ui');
    const fx = svg.querySelector('.tfx');
    const S = { alive: true, root, svg, ui, fx, cam: Object.assign({}, CLOSE_UP), placed: new Set(), node: {} };
    for (const n of NET) S.node[n.id] = Object.assign({ el: svg.querySelector(`[data-tn="${n.id}"]`), sh: WG.shapeOf(n.icon) }, n);

    const check = () => { if (!S.alive) throw CANCEL; };
    // waits and tweens a tap outside the bubble can cut short (ambient ones, like compute, keep going)
    const waits = new Set(), tweens = new Set();
    S.wait = (ms, { ambient = false } = {}) => new Promise((r) => {
      const w = { r };
      w.timer = setTimeout(() => { waits.delete(w); r(); }, reduce ? Math.min(ms, 40) : ms);
      if (!ambient) waits.add(w);
    }).then(check);
    S.tween = (ms, fn, e = ease.out, { ambient = false } = {}) => new Promise((res) => {
      if (reduce || ms <= 0) { fn(1); res(); return; }
      const tw = { done: false };
      const stop = () => { tw.done = true; tweens.delete(tw); res(); };
      tw.end = () => { if (!tw.done) { fn(e(1)); stop(); } };
      if (!ambient) tweens.add(tw);
      const t0 = performance.now();
      const tick = (now) => {
        if (tw.done) return;
        if (!S.alive) { stop(); return; }
        const t = Math.max(0, Math.min(1, (now - t0) / ms)); // a frame can start just before t0
        fn(e(t));
        if (t < 1) requestAnimationFrame(tick); else stop();
      };
      requestAnimationFrame(tick);
    }).then(check);
    S.clicked = (el) => new Promise((res) => { el.addEventListener('click', () => res(), { once: true }); }).then(check);
    // a Next button a tap outside the bubble presses
    S.awaitNext = (btn) => { S.pendingNext = btn; return S.clicked(btn).finally(() => { if (S.pendingNext === btn) S.pendingNext = null; }); };

    /* a tap outside the bubble: text still typing → show it all; text done → Next;
     * otherwise the waiting animation starts now and running ones jump to their end */
    S.typing = null;
    S.pendingNext = null;
    S.skip = () => {
      if (S.typing && S.typing.active()) { S.typing.finish(); return; }
      if (S.pendingNext && S.pendingNext.isConnected) { S.pendingNext.click(); return; }
      for (const tw of [...tweens]) tw.end();
      if (root.getAnimations) {
        for (const a of root.getAnimations({ subtree: true })) {
          if (a.playState === 'finished' || !isFinite(a.effect.getComputedTiming().endTime)) continue;
          if (a.effect.target && a.effect.target.closest('.tamb')) continue; // compute keeps its own pace
          try { a.finish(); } catch (e) { /* not finishable */ }
        }
      }
      for (const w of [...waits]) { clearTimeout(w.timer); waits.delete(w); w.r(); }
    };
    root.addEventListener('click', (e) => {
      // the bubble, the welcome card, buttons and the machine to pick keep their own meaning
      if (!S.alive || e.target.closest('.tbub, .tcard, button, .nd.aim, .tut-vulns.tap')) return;
      S.skip();
    });

    // camera: the svg viewBox
    S.setCam = (c) => { S.cam = c; svg.setAttribute('viewBox', `${c.x.toFixed(2)} ${c.y.toFixed(2)} ${c.w.toFixed(2)} ${c.h.toFixed(2)}`); S.relayout(); };
    S.camTo = (to, ms) => { const from = Object.assign({}, S.cam); return S.tween(ms, (t) => S.setCam({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t, w: from.w + (to.w - from.w) * t, h: from.h + (to.h - from.h) * t }), ease.inOut); };

    // map ↔ screen (relative to the tutorial's own box)
    S.toScreen = (x, y) => {
      const m = svg.getScreenCTM(), r = root.getBoundingClientRect();
      return { x: m.a * x + m.c * y + m.e - r.left, y: m.b * x + m.d * y + m.f - r.top, k: m.a };
    };
    S.toMap = (sx, sy) => {
      const m = svg.getScreenCTM().inverse(), r = root.getBoundingClientRect();
      const cx = sx + r.left, cy = sy + r.top;
      return { x: m.a * cx + m.c * cy + m.e, y: m.b * cx + m.d * cy + m.f };
    };
    S.relayout = () => { for (const p of S.placed) p(); };
    S.setCam(S.cam);

    // a node's inner group: offset and scale for drops, pops and flips
    S.pose = (n, { dx = 0, dy = 0, sx = 1, sy = 1 } = {}) => n.el.querySelector('.tin').setAttribute('transform', `translate(${dx.toFixed(2)} ${dy.toFixed(2)}) scale(${sx.toFixed(3)} ${sy.toFixed(3)})`);
    // spotlight: the given machines stay bright, the rest of the map dims (null: all bright)
    S.spot = (nodes) => {
      svg.classList.toggle('spot', !!nodes);
      for (const id in S.node) S.node[id].el.classList.toggle('focus', !!nodes && nodes.includes(S.node[id]));
    };
    S.fill = (n, f) => {
      const rect = n.el.querySelector('.fill'), sh = n.sh;
      const h = (sh.bottom - sh.top + 2) * f;
      rect.setAttribute('y', (sh.bottom + 1 - h).toFixed(1));
      rect.setAttribute('height', h.toFixed(1));
    };

    // effects on the map
    S.ring = (x, y, r0, r1, cls, ms, w = 3, e = ease.out) => {
      const c = svgEl('circle', { cx: x, cy: y, r: r0, class: 'tring ' + cls, 'stroke-width': w });
      fx.appendChild(c);
      return quiet(S.tween(ms, (t) => { c.setAttribute('r', (r0 + (r1 - r0) * t).toFixed(1)); c.setAttribute('stroke-width', (w * (1 - t) + 0.2).toFixed(2)); c.setAttribute('opacity', (1 - t).toFixed(3)); }, e)
        .finally(() => c.remove()));
    };
    S.burst = (x, y, cls, count = 14) => {
      const all = [];
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + Math.random() * 0.4, d = 40 + Math.random() * 46, r = 2 + Math.random() * 2.6;
        const p = svgEl('circle', { cx: x, cy: y, r, class: 'tspark ' + cls });
        fx.appendChild(p);
        all.push(quiet(S.tween(520 + Math.random() * 260, (t) => { p.setAttribute('cx', (x + Math.cos(a) * d * t).toFixed(1)); p.setAttribute('cy', (y + Math.sin(a) * d * t + 14 * t * t).toFixed(1)); p.setAttribute('opacity', (1 - t).toFixed(3)); }, ease.out).finally(() => p.remove())));
      }
      return Promise.all(all);
    };
    S.shake = () => { root.classList.remove('shake'); void root.offsetWidth; root.classList.add('shake'); };

    /* speech bubble: anchored to a map point or an element; the text types itself */
    S.say = async (anchor, dir, parts, { next = true, room = false, clear = null, align = 'center' } = {}) => {
      const b = document.createElement('div');
      b.className = `tbub ${dir}`;
      b.setAttribute('role', 'status');
      const html = parts.map((p) => {
        if (typeof p === 'string') return [...p].map((ch) => `<span class="ch">${esc(ch)}</span>`).join('');
        if (p.em) return `<b class="tem">${[...p.em].map((ch) => `<span class="ch">${esc(ch)}</span>`).join('')}</b>`;
        return `<span class="ch tico">${shapeIcon(p.icon)}</span>`;
      }).join('');
      b.innerHTML = `<p>${html}</p>${next ? `<button class="tbtn tnext">Next ${ICO.next}</button>` : ''}`;
      b.style.visibility = 'hidden';
      ui.appendChild(b);
      const where = () => {
        const a = anchor(), W = root.clientWidth, w = b.offsetWidth, h = b.offsetHeight, sf = S.safe();
        const left = Math.max(sf.l, Math.min(W - w - sf.r, align === 'start' ? a.x - 24 : a.x - w / 2));
        const lim = S.limits(left, w);
        const want = dir === 'up' ? a.y - h - 16 : a.y + 16;
        let d = dir, top = want;
        // no room above: go below the machine if that fits
        if (d === 'up' && top < lim.top && a.below != null && a.below + 16 + h <= lim.bottom) { d = 'down'; top = a.below + 16; }
        top = Math.max(lim.top, Math.min(lim.bottom - h, top));
        return { a, w, h, left, top, d, lim, want, loose: d === dir && Math.abs(top - want) > 6 };
      };
      const place = () => {
        const p = where();
        b.style.left = p.left + 'px';
        b.style.top = p.top + 'px';
        b.classList.toggle('up', p.d === 'up');
        b.classList.toggle('down', p.d === 'down');
        b.classList.toggle('loose', p.loose);
        b.style.setProperty('--tail', Math.max(22, Math.min(p.w - 22, p.a.x - p.left)) + 'px');
      };
      // above a machine: nudge the camera down first so the bubble fits above it
      // (room 'up': always above; room true: only when it fits neither above nor below)
      if (room && dir === 'up') {
        const p = where(), need = p.lim.top - p.want, H = root.clientHeight;
        const dy = Math.min(need, H - S.safe().b - p.a.below);
        if (need > 0 && dy > 0 && (room === 'up' || p.d === 'up')) await S.camTo(Object.assign({}, S.cam, { y: S.cam.y - dy / S.toScreen(0, 0).k }), 420);
      }
      place();
      S.placed.add(place);
      b.style.visibility = '';
      if (clear) quiet(S.keepClear(clear, b));
      b.animate([{ opacity: 0, transform: `translateY(${b.classList.contains('up') ? 14 : -14}px) scale(.7)` }, { opacity: 1, transform: 'none' }],
        { duration: reduce ? 1 : 420, easing: SPRING });
      // type the text; a tap on the bubble (or outside it) shows it all at once
      const chars = [...b.querySelectorAll('.ch')];
      let i = 0;
      const all = () => { for (; i < chars.length; i++) chars[i].classList.add('on'); };
      const typing = { active: () => i < chars.length, finish: all };
      S.typing = typing;
      b.addEventListener('pointerdown', all);
      await S.wait(160);
      while (i < chars.length) {
        const k = reduce ? chars.length : i + 2;
        for (; i < Math.min(k, chars.length); i++) chars[i].classList.add('on');
        if (i < chars.length) await S.wait(22);
      }
      if (S.typing === typing) S.typing = null;
      const btn = b.querySelector('.tnext');
      const handle = {
        el: b,
        next: async () => { btn.classList.add('show'); btn.focus({ preventScroll: true }); await S.awaitNext(btn); buzz(8); },
        dim: () => b.classList.add('dim'), // stays readable, but steps back
        close: () => {
          S.placed.delete(place);
          if (S.pendingNext === btn) S.pendingNext = null;
          const o0 = getComputedStyle(b).opacity;
          const out = b.animate([{ opacity: o0, transform: 'none' }, { opacity: 0, transform: 'scale(.85)' }], { duration: reduce ? 1 : 180, easing: 'ease-in', fill: 'forwards' });
          return out.finished.then(() => b.remove(), () => b.remove());
        },
      };
      return handle;
    };
    // move the camera so a machine (with its name) is not hidden by a bubble: below it if the
    // bubble sits higher than the machine, above it otherwise (layout box, not the entrance animation)
    S.keepClear = (n, el) => {
      const box = (m) => { const p = S.toScreen(m.x, m.y), k = p.k; return { x: p.x, k, top: p.y - (m.sh.r + ARC_GAP + 4) * k, bottom: p.y + (m.sh.r + ARC_GAP + 26) * k, half: (m.sh.r + ARC_GAP + 34) * k }; };
      const q = box(n);
      const bt = el.offsetTop - 14, bb = el.offsetTop + el.offsetHeight + 14;
      if (q.x + q.half < el.offsetLeft || q.x - q.half > el.offsetLeft + el.offsetWidth || q.bottom < bt || q.top > bb) return Promise.resolve();
      // move it below or above the bubble, the shorter move first, if every machine on the map
      // stays on screen (top bar, action button); a lone machine moves to the roomier side anyway
      const shown = Object.values(S.node).filter((m) => m.el.getAttribute('opacity') === '1');
      const down = bb - q.top, up = bt - q.bottom; // + moves the machine down
      const fits = (dy) => shown.every((m) => { const b = box(m), lim = S.limits(b.x - b.half, 2 * b.half); return b.top + dy >= lim.top && b.bottom + dy <= lim.bottom; });
      let dy = [down, up].sort((a, b) => Math.abs(a) - Math.abs(b)).find(fits);
      if (dy === undefined && shown.length === 1) { const lim = S.limits(q.x - q.half, 2 * q.half); dy = lim.bottom - bb > bt - lim.top ? down : up; }
      return dy === undefined ? Promise.resolve() : S.camTo(Object.assign({}, S.cam, { y: S.cam.y - dy / q.k }), 520);
    };
    S.atHole = (n) => () => { const h = holeAt(n), p = S.toScreen(h.x, h.y); return { x: p.x, y: p.y - 7 * p.k, below: p.y + 9 * p.k }; };
    S.atNode = (n, pad = 6) => () => { const p = S.toScreen(n.x, n.y); return { x: p.x, y: p.y - (n.sh.r + ARC_GAP + pad) * p.k, below: p.y + (n.sh.r + ARC_GAP + 26) * p.k }; };
    // the phone's notch and rounded corners (viewport-fit=cover)
    const probe = ui.querySelector('.tsafe');
    S.safe = () => { const c = getComputedStyle(probe); return { t: parseFloat(c.paddingTop) || 12, r: parseFloat(c.paddingRight) || 12, b: parseFloat(c.paddingBottom) || 12, l: parseFloat(c.paddingLeft) || 12 }; };
    // the free band for a bubble at [left, left + w]: below the top bar and button, above the action button
    S.limits = (left, w) => {
      const o = root.getBoundingClientRect(), H = root.clientHeight, sf = S.safe();
      let top = sf.t, bottom = H - sf.b;
      for (const el of ui.querySelectorAll('.tut-exit, .tut-vulns, .tut-cu, .tact')) {
        const r = el.getBoundingClientRect();
        if (!r.width || r.left - o.left > left + w + 8 || r.right - o.left < left - 8) continue;
        const t = r.top - o.top;
        if (t + r.height / 2 < H / 2) top = Math.max(top, t + r.height + 10); else bottom = Math.min(bottom, t - 10);
      }
      return { top, bottom };
    };
    S.atEl = (el, side) => () => { const r = el.getBoundingClientRect(), o = root.getBoundingClientRect(); return { x: r.left + r.width / 2 - o.left, y: (side === 'top' ? r.top : r.bottom) - o.top }; };

    /* a big action button at the bottom */
    S.action = async (label, ico) => {
      const btn = document.createElement('button');
      btn.className = 'tact';
      btn.innerHTML = `${ico}<span>${esc(label)}</span>`;
      btn.hit = S.clicked(btn); // a tap while it is still rising counts
      ui.appendChild(btn);
      const rise = btn.animate([{ transform: 'translate(-50%, 140%) scale(.8)', opacity: 0 }, { transform: 'translate(-50%, 0) scale(1)', opacity: 1 }], { duration: reduce ? 1 : 560, easing: SPRING });
      rise.finished.then(() => S.relayout(), () => {});
      await S.wait(380);
      btn.classList.add('ready');
      btn.focus({ preventScroll: true });
      return btn;
    };
    S.collapse = (btn) => {
      btn.classList.remove('ready');
      btn.disabled = true;
      const a = btn.animate([{ transform: 'translate(-50%, 0) scale(1)', opacity: 1 }, { transform: 'translate(-50%, 0) scale(1.15)', opacity: 0.9, offset: 0.35 }, { transform: 'translate(-50%, 30%) scale(.5)', opacity: 0 }],
        { duration: reduce ? 1 : 340, easing: 'ease-in', fill: 'forwards' });
      return a.finished.then(() => btn.remove(), () => btn.remove());
    };
    return S;
  }

  /* ---------- the script ---------- */
  async function script(S) {
    const lap = S.node['lap-01'];
    await S.wait(350);
    await welcome(S);

    // one grey laptop
    await dropIn(S, lap);
    await S.wait(300);
    let b = await S.say(S.atNode(lap), 'up', ['As a computer worm, these are your targets: laptops ', icon('laptop'), ', servers ', icon('server1'), ' and other devices ', icon('router'), ' ', icon('printer'), ' ', icon('phone'), ' ', icon('tv'), ' ', icon('camera'), '.'], { room: 'up' });
    await b.next(); await b.close();

    // the vulnerability bar; Next (or a tap on the bar) moves on
    const bar = await vulnBar(S);
    b = await S.say(S.atEl(bar, 'bottom'), 'down', ['A worm spreads from computer to computer by exploiting ', em('vulnerabilities'), ' that have not been fixed yet.'], { clear: lap });
    bar.classList.add('tap');
    await Promise.race([b.next(), S.clicked(bar)]);
    bar.classList.remove('tap');
    buzz(8);
    b.close();

    // the vulnerability lands on the laptop; the bubble points at it
    quiet(S.camTo(CLOSE_UP, 520));
    await S.wait(160);
    await flyHole(S, bar, lap);
    b = await S.say(S.atHole(lap), 'up', ['You have found a vulnerability and are able to infect your first computer.'], { next: false, align: 'start' });

    // a moment to read, then the focus moves to the button
    await S.wait(1300);
    b.dim();
    const go = await S.action('INFECT', ICO.infect);
    await go.hit;
    buzz(12);
    const r = go.getBoundingClientRect(), o = S.root.getBoundingClientRect();
    const from = { x: r.left + r.width / 2 - o.left, y: r.top + r.height / 2 - o.top };
    b.close(); S.collapse(go);
    // then the machine: infecting always means picking the target on the map
    await pick(S, lap);
    buzz(12);
    await infect(S, lap, from);

    // the network around it, still unknown
    await unknownNeighbours(S);
    await S.wait(800);
    b = await S.say(S.atNode(lap), 'up', ['You infected your first computer! Do ', em('reconnaissance'), ' to find out more about the network.'], { next: false });
    const disc = await S.action('DISCOVER NEW HOSTS', ICO.radar);
    await disc.hit;
    buzz(10);
    b.close(); S.collapse(disc);
    await discover(S, lap);
    const rt = S.node['rt-01'], srv = S.node['srv-01'];

    // which of them have the same hole?
    await S.wait(500);
    const scanB = await S.action('SCAN HOSTS', ICO.scan);
    b = await S.say(S.atEl(scanB, 'top'), 'up', ['Test whether the other devices have the same ', em('vulnerability'), '.'], { next: false });
    await scanB.hit;
    buzz(10);
    b.close(); S.collapse(scanB);
    await scanHosts(S, lap, bar);
    await S.wait(450);

    // what each of them is good for
    S.spot([rt]);
    b = await S.say(S.atNode(rt), 'up', [em('Routers'), ' have little computing power, but they are the foundation of the network. Infecting one gives you control over the traffic that passes through it.'], { room: true });
    await b.next(); await b.close();
    S.spot([srv]);
    b = await S.say(S.atNode(srv), 'up', [em('Servers'), ' have a lot of computing power, but they are heavily monitored.'], { room: true });
    await b.next(); await b.close();
    quiet(S.camTo(FULL, 600));

    // infect the server: the button, then the machine
    S.spot([lap, srv]);
    const go2 = await S.action('INFECT', ICO.infect);
    await go2.hit;
    buzz(12);
    S.collapse(go2);
    await pick(S, srv);
    buzz(12);
    S.spot(null);
    await sendWorm(S, [lap, rt, srv]);
    await hitNode(S, srv);

    // compute: what it is all for
    await S.wait(300);
    const cu = await computeBar(S);
    produce(S, cu, lap, 4, 2600); // as in the game: a server makes twice what a laptop makes
    produce(S, cu, srv, 8, 2600);
    await S.wait(1200);
    b = await S.say(S.atEl(cu.el, 'bottom'), 'down', ['The goal of this game: Steal ', em('compute'), ' resources from the network.'], { clear: lap });
    await b.next(); await b.close();
  }

  /* the welcome card: one short page at a time */
  async function welcome(S) {
    const m = document.createElement('div');
    m.className = 'tut-modal';
    m.innerHTML = `<div class="tcard" role="dialog" aria-modal="true" aria-labelledby="tw-h">
      <h1 id="tw-h">Welcome</h1>
      <div class="tpage"><p></p></div>
      <div class="tfoot"><span class="tdots">${WELCOME.map(() => '<i></i>').join('')}</span><button class="tbtn primary" id="tw-next">Next ${ICO.next}</button></div>
    </div>`;
    S.ui.appendChild(m);
    const card = m.querySelector('.tcard'), page = m.querySelector('.tpage'), btn = m.querySelector('#tw-next'), dots = [...m.querySelectorAll('.tdots i')];
    m.animate([{ opacity: 0 }, { opacity: 1 }], { duration: reduce ? 1 : 320 });
    card.animate([{ opacity: 0, transform: 'translateY(30px) scale(.9)' }, { opacity: 1, transform: 'none' }], { duration: reduce ? 1 : 620, easing: SPRING });
    for (let i = 0; i < WELCOME.length; i++) {
      const p = document.createElement('p');
      p.innerHTML = WELCOME[i].split(' ').map((w, j) => `<span class="tw" style="--i:${j}">${esc(w)}</span>`).join(' ');
      page.replaceChildren(p);
      dots.forEach((d, j) => { d.classList.toggle('on', j <= i); d.classList.toggle('cur', j === i); });
      btn.innerHTML = i === WELCOME.length - 1 ? `Start ${ICO.next}` : `Next ${ICO.next}`;
      btn.focus({ preventScroll: true });
      // the words fade in one after another: a tap outside the card shows them all
      const words = () => (p.getAnimations ? p.getAnimations({ subtree: true }).filter((a) => a.playState !== 'finished') : []);
      S.typing = { active: () => words().length > 0, finish: () => words().forEach((a) => a.finish()) };
      await S.awaitNext(btn);
      S.typing = null;
      buzz(8);
      if (i < WELCOME.length - 1) await p.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(-28px)' }], { duration: reduce ? 1 : 180, easing: 'ease-in', fill: 'forwards' }).finished;
    }
    card.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(1.06)' }], { duration: reduce ? 1 : 260, easing: 'ease-in', fill: 'forwards' });
    await m.animate([{ opacity: 1 }, { opacity: 0 }], { duration: reduce ? 1 : 320, fill: 'forwards' }).finished;
    m.remove();
  }

  /* a machine falls into place */
  async function dropIn(S, n) {
    n.el.setAttribute('opacity', '1');
    S.pose(n, { dy: -46, sx: 0.6, sy: 0.6 });
    await S.tween(620, (t) => S.pose(n, { dy: -46 * (1 - t), sx: 0.6 + 0.4 * t, sy: 0.6 + 0.4 * t }), ease.back);
    S.ring(n.x, n.y, n.sh.r, n.sh.r * 3.2, 'soft', 700, 2);
  }

  /* the vulnerability bar slides in; the laptop shows the hole */
  async function vulnBar(S) {
    const bar = document.createElement('div');
    bar.className = 'tut-vulns';
    bar.innerHTML = `<span class="lbl">Vulnerabilities</span><span class="tv"><i class="tv-pip" style="--c:${HOLE}"></i>Floodgate</span>`;
    S.ui.appendChild(bar);
    await bar.animate([{ transform: 'translate(-50%, -140%)', opacity: 0 }, { transform: 'translate(-50%, 0)', opacity: 1 }], { duration: reduce ? 1 : 560, easing: SPRING }).finished;
    bar.querySelector('.tv-pip').classList.add('ping');
    await S.wait(250);
    return bar;
  }
  // where a machine's hole sits: on its ring, lower right
  function holeAt(n) {
    const R = n.sh.r + ARC_GAP, a = (14 * Math.PI) / 180;
    return { x: n.x + R * Math.cos(a), y: n.y + R * Math.sin(a), dx: R * Math.cos(a), dy: R * Math.sin(a) };
  }
  // the vulnerability flies from the bar to the machine and sticks
  async function flyHole(S, bar, n) {
    const r = bar.querySelector('.tv-pip').getBoundingClientRect(), o = S.root.getBoundingClientRect();
    const p0 = S.toMap(r.left + r.width / 2 - o.left, r.top + r.height / 2 - o.top), p1 = holeAt(n);
    const c = { x: Math.max(p0.x, p1.x) + 70, y: (p0.y + p1.y) / 2 - 40 };
    const dot = svgEl('circle', { class: 'tfly', r: 5, cx: p0.x.toFixed(1), cy: p0.y.toFixed(1) });
    S.fx.appendChild(dot);
    let last = 0;
    await S.tween(640, (t) => {
      const x = (1 - t) * (1 - t) * p0.x + 2 * (1 - t) * t * c.x + t * t * p1.x;
      const y = (1 - t) * (1 - t) * p0.y + 2 * (1 - t) * t * c.y + t * t * p1.y;
      dot.setAttribute('cx', x.toFixed(1)); dot.setAttribute('cy', y.toFixed(1));
      if (t - last > 0.04) { last = t; const tr = svgEl('circle', { class: 'tptrail', cx: x.toFixed(1), cy: y.toFixed(1), r: 3.5 }); S.fx.appendChild(tr); setTimeout(() => tr.remove(), 500); }
    }, ease.inOut);
    dot.remove();
    buzz(10);
    await addHole(S, n);
  }
  // the hole on a machine, with a ping
  async function addHole(S, n) {
    const { dx: px, dy: py } = holeAt(n);
    const g = n.el.querySelector('.cves');
    const pip = svgEl('circle', { class: 'cpip', cx: px.toFixed(1), cy: py.toFixed(1), r: 0, style: `--c:${HOLE}` });
    const ping = svgEl('circle', { class: 'tping', cx: px.toFixed(1), cy: py.toFixed(1), r: 4, style: `--c:${HOLE}` });
    g.append(ping, pip);
    await S.tween(420, (t) => pip.setAttribute('r', (3.6 * t).toFixed(2)), ease.back);
    S.ring(n.x + px, n.y + py, 3, 22, 'hole', 650, 2);
  }

  /* the worm travels from the button to the laptop and takes it over */
  async function infect(S, n, from) {
    const p0 = S.toMap(from.x, from.y), p1 = { x: n.x, y: n.y };
    const c = { x: (p0.x + p1.x) / 2 + 70, y: Math.min(p0.y, p1.y) - 110 };
    const dot = svgEl('circle', { class: 'tpkt', r: 7, cx: p0.x, cy: p0.y });
    S.fx.appendChild(dot);
    let last = 0;
    await S.tween(640, (t) => {
      const x = (1 - t) * (1 - t) * p0.x + 2 * (1 - t) * t * c.x + t * t * p1.x;
      const y = (1 - t) * (1 - t) * p0.y + 2 * (1 - t) * t * c.y + t * t * p1.y;
      dot.setAttribute('cx', x.toFixed(1)); dot.setAttribute('cy', y.toFixed(1));
      if (t - last > 0.04) { last = t; const tr = svgEl('circle', { class: 'ttrail', cx: x.toFixed(1), cy: y.toFixed(1), r: 5 }); S.fx.appendChild(tr); setTimeout(() => tr.remove(), 500); }
    }, ease.in);
    dot.remove();
    await hitNode(S, n);
  }
  // impact: the machine is taken over
  async function hitNode(S, n) {
    buzz(25);
    S.shake();
    S.root.classList.add('hit');
    setTimeout(() => S.root.classList.remove('hit'), 900);
    // the hole is used: holes only show on clean machines
    const holes = [...n.el.querySelectorAll('.cves > *')];
    quiet(S.tween(300, (t) => holes.forEach((h) => h.setAttribute('opacity', (1 - t).toFixed(2))), ease.out).then(() => holes.forEach((h) => h.remove())));
    const bp = S.root.querySelector('.tv-pip.ping');
    if (bp) bp.classList.remove('ping');
    n.el.setAttribute('class', 'nd captured');
    S.ring(n.x, n.y, n.sh.r, n.sh.r * 5, 'blood', 800, 6);
    S.ring(n.x, n.y, n.sh.r, n.sh.r * 3, 'flash', 450, 3);
    S.burst(n.x, n.y, 'blood', 16);
    await S.tween(220, (t) => S.pose(n, { sx: 1 + 0.25 * Math.sin(t * Math.PI), sy: 1 + 0.25 * Math.sin(t * Math.PI) }), ease.out);
    await S.tween(650, (t) => S.fill(n, t), ease.out);
    plus(S, n);
    await S.wait(350);
  }
  function plus(S, n) {
    const g = svgEl('g', { class: 'tplus' });
    g.innerHTML = '<circle r="10"/><path d="M0-5.5v11M-5.5 0h11"/>';
    S.fx.appendChild(g);
    const y0 = n.y - n.sh.r - 16;
    quiet(S.tween(1300, (t) => { g.setAttribute('transform', `translate(${n.x} ${(y0 - 30 * t).toFixed(1)}) scale(${Math.min(1, t * 5).toFixed(2)})`); g.setAttribute('opacity', (t < 0.7 ? 1 : (1 - t) / 0.3).toFixed(2)); }, ease.out)
      .finally(() => g.remove()));
  }

  /* zoom out: three unknown machines are linked to the laptop */
  async function unknownNeighbours(S) {
    const others = NET.slice(1).map((n) => S.node[n.id]);
    const cam = S.camTo(FULL, 1100);
    await S.wait(300);
    const lines = [...S.svg.querySelectorAll('[data-tl]')];
    const draws = lines.map((ln, i) => S.wait(i * 160).then(() => {
      const len = Math.hypot(ln.x2.baseVal.value - ln.x1.baseVal.value, ln.y2.baseVal.value - ln.y1.baseVal.value);
      ln.setAttribute('opacity', '1');
      ln.style.strokeDasharray = `${len} ${len}`;
      return S.tween(520, (t) => { ln.style.strokeDashoffset = (len * (1 - t)).toFixed(1); }, ease.out).then(() => { ln.style.strokeDasharray = ''; ln.style.strokeDashoffset = ''; });
    }));
    const pops = others.map((n, i) => S.wait(260 + i * 180).then(() => {
      n.el.setAttribute('class', 'nd unknown');
      n.el.setAttribute('opacity', '1');
      S.ring(n.x, n.y, 8, 34, 'soft', 600, 2);
      return S.tween(520, (t) => S.pose(n, { sx: t, sy: t }), ease.back);
    }));
    await Promise.all([cam, ...draws, ...pops]);
  }

  /* reconnaissance: a radar pulse; each machine shows what it is as the pulse reaches it */
  async function discover(S, lap) {
    const others = NET.slice(1).map((n) => S.node[n.id]);
    const far = Math.max(...others.map((n) => Math.hypot(n.x - lap.x, n.y - lap.y))) + 60;
    const SWEEP = 2600, r0 = lap.sh.r;
    for (let i = 0; i < 3; i++) quiet(S.wait(i * 420).then(() => S.ring(lap.x, lap.y, r0, far, 'radar', SWEEP, 3, ease.gentle)));
    S.ring(lap.x, lap.y, r0, r0 * 2.2, 'blood', 500, 4);
    await Promise.all(others.map(async (n) => {
      // the moment the first ring reaches the machine
      const x = Math.min(0.999, (Math.hypot(n.x - lap.x, n.y - lap.y) - r0) / (far - r0));
      await S.wait(SWEEP * (1 - Math.sqrt(1 - x)));
      await reveal(S, n);
    }));
    for (const ln of S.svg.querySelectorAll('[data-tl]')) ln.classList.remove('fog');
  }
  async function reveal(S, n) {
    await S.tween(150, (t) => S.pose(n, { sx: 1 - t, sy: 1 + 0.1 * t }), ease.in);
    n.el.setAttribute('class', 'nd clean');
    S.ring(n.x, n.y, n.sh.r, n.sh.r * 2.6, 'flash', 500, 3);
    const label = n.el.querySelector('.nlabel');
    label.animate([{ opacity: 0, transform: 'translateY(-6px)' }, { opacity: 1, transform: 'none' }], { duration: reduce ? 1 : 420, delay: 120, fill: 'backwards', easing: 'ease-out' });
    await S.tween(460, (t) => S.pose(n, { sx: t, sy: 1.1 - 0.1 * t }), ease.back);
  }

  /* a dot travels along links (map points); onPass fires at every machine it passes through */
  function travel(S, pts, ms, cls, trail, onPass) {
    const segs = [];
    let total = 0;
    for (let i = 1; i < pts.length; i++) {
      const l = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
      segs.push({ a: pts[i - 1], b: pts[i], l, s: total });
      total += l;
    }
    const dot = svgEl('circle', { class: cls, r: cls === 'tpkt' ? 7 : 4.5, cx: pts[0].x, cy: pts[0].y });
    S.fx.appendChild(dot);
    let last = 0, passed = 1;
    return S.tween(ms, (t) => {
      const d = t * total, sg = segs.find((s) => d <= s.s + s.l) || segs[segs.length - 1];
      const u = sg.l ? Math.min(1, (d - sg.s) / sg.l) : 1;
      const x = sg.a.x + (sg.b.x - sg.a.x) * u, y = sg.a.y + (sg.b.y - sg.a.y) * u;
      dot.setAttribute('cx', x.toFixed(1)); dot.setAttribute('cy', y.toFixed(1));
      while (passed < pts.length - 1 && d >= segs[passed].s) { if (onPass) onPass(pts[passed]); passed++; }
      if (t - last > 0.035) { last = t; const tr = svgEl('circle', { class: trail, cx: x.toFixed(1), cy: y.toFixed(1), r: cls === 'tpkt' ? 5 : 3 }); S.fx.appendChild(tr); setTimeout(() => tr.remove(), 500); }
    }, ease.inOut).finally(() => dot.remove());
  }
  // a machine the traffic only passes through blinks
  function passBy(S, n) {
    S.ring(n.x, n.y, n.sh.r * 0.8, n.sh.r * 2.2, 'flash', 420, 2);
    quiet(S.tween(260, (t) => { const k = 1 + 0.12 * Math.sin(t * Math.PI); S.pose(n, { sx: k, sy: k }); }, ease.out));
  }

  /* vulnerability scan: a probe to every machine; the router and the server have the hole */
  async function scanHosts(S, lap, bar) {
    const VULNERABLE = ['rt-01', 'srv-01'];
    const routes = [['rt-01'], ['rt-01', 'srv-01'], ['rt-01', 'lap-02']];
    S.ring(lap.x, lap.y, lap.sh.r, lap.sh.r * 2.2, 'blood', 500, 4);
    let found = 0;
    await Promise.all(routes.map((r, i) => S.wait(i * 320).then(async () => {
      const pts = [lap, ...r.map((id) => S.node[id])], n = pts[pts.length - 1];
      await travel(S, pts, 420 + 300 * (pts.length - 1), 'tprobe', 'tptrail');
      if (VULNERABLE.includes(n.id)) {
        if (!found++) bar.querySelector('.tv-pip').classList.add('ping');
        buzz(10);
        await addHole(S, n);
      } else {
        // not vulnerable: the probe bounces off
        S.ring(n.x, n.y, n.sh.r, n.sh.r * 1.9, 'soft', 500, 2);
        await S.tween(420, (t) => S.pose(n, { dx: 5 * Math.sin(t * Math.PI * 4) * (1 - t) }), (t) => t);
      }
    })));
  }

  /* pick a machine on the map: a still ring with a pulse behind the machine; resolves on a tap on it */
  function pick(S, n) {
    n.el.classList.add('aim');
    const r = n.sh.r + 12;
    const pulse = svgEl('circle', { class: 'tpulse', r: n.sh.r.toFixed(1) });
    n.el.insertBefore(pulse, n.el.firstChild);
    const ring = svgEl('circle', { class: 'taim', cx: n.x, cy: n.y, r: r.toFixed(1) });
    S.fx.appendChild(ring);
    ring.animate([{ opacity: 0 }, { opacity: 1 }], { duration: reduce ? 1 : 300, easing: 'ease-out' });
    const lbl = document.createElement('div');
    lbl.className = 'tclick';
    lbl.textContent = 'click me';
    S.ui.appendChild(lbl);
    // above the ring; under the name when it would hit the top bar
    const place = () => {
      const p = S.toScreen(n.x, n.y), above = p.y - (r + 4) * p.k;
      const below = above - 22 < S.limits(p.x - 40, 80).top;
      lbl.classList.toggle('below', below);
      lbl.style.left = p.x + 'px';
      lbl.style.top = (below ? p.y + (n.sh.r + ARC_GAP + 24) * p.k : above) + 'px';
    };
    place();
    S.placed.add(place);
    // "click me" fades in after a few seconds without a tap or click
    let idle = 0;
    const arm = () => { clearTimeout(idle); if (!lbl.classList.contains('hint')) idle = setTimeout(() => lbl.classList.add('hint'), 3000); };
    arm();
    S.root.addEventListener('pointerdown', arm);
    return S.clicked(n.el).finally(() => {
      clearTimeout(idle);
      S.root.removeEventListener('pointerdown', arm);
      n.el.classList.remove('aim');
      pulse.remove();
      ring.remove();
      S.placed.delete(place);
      lbl.remove();
    });
  }

  /* the worm travels from machine to machine along the links */
  async function sendWorm(S, pts) {
    S.ring(pts[0].x, pts[0].y, pts[0].sh.r, pts[0].sh.r * 2.4, 'blood', 450, 4);
    await travel(S, pts, 380 + 340 * (pts.length - 1), 'tpkt', 'ttrail', (n) => passBy(S, n));
  }

  /* the compute bar: top left, like in the game */
  async function computeBar(S) {
    const el = document.createElement('div');
    el.className = 'tut-cu';
    el.innerHTML = `<span class="ico">${ICO.bolt}</span><b>0</b><span class="track"><i></i></span>`;
    S.ui.appendChild(el);
    const num = el.querySelector('b'), fill = el.querySelector('.track i');
    const cu = {
      el, value: 0,
      add(k) {
        cu.value += k;
        num.textContent = cu.value;
        fill.style.width = Math.min(100, (cu.value / CU_GOAL) * 100) + '%';
        if (!reduce) num.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.3)', textShadow: '0 0 14px rgba(76,227,107,.9)' }, { transform: 'scale(1)' }], { duration: 320, easing: 'ease-out' });
      },
    };
    await el.animate([{ transform: 'translateX(-130%)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: reduce ? 1 : 560, easing: SPRING }).finished;
    S.relayout();
    return cu;
  }
  // an infected machine produces compute now and then: a small "+n" rises above it and fades, as in the game
  function produce(S, cu, n, amount, every) {
    (async () => {
      for (;;) {
        await S.wait(every * (0.85 + Math.random() * 0.3), { ambient: true });
        earn(S, cu, n, amount);
      }
    })().catch((e) => { if (e !== CANCEL) throw e; });
  }
  function earn(S, cu, n, amount) {
    const outer = svgEl('g', { class: 'tamb', transform: `translate(${n.x} ${(n.y - n.sh.r - 16).toFixed(1)})` });
    const inner = svgEl('g', { class: 'pop' + (reduce ? ' still' : '') });
    inner.innerHTML = `<g class="pop-earn"><path transform="translate(-14 -7) scale(.6)" d="M13 2L4 14h7l-1 8 9-12h-7z"/><text x="0" y="4">+${amount}</text></g>`;
    outer.appendChild(inner);
    S.fx.appendChild(outer);
    cu.add(amount);
    setTimeout(() => outer.remove(), 2300);
  }

  WG.tutorial = { start };
})();
