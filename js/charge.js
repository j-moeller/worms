/* The INFECT button (level start and tutorial): a self-contained widget with its own small input, state and
 * drawing, used by js/game/screen.js and js/tutorial.js through WG.charge.drag. */
(function () {
  'use strict';
  const WG = window.WG;
  const { reduceMotion, buzz, swallowClick, pulse } = WG.kit;

  /* ---------- INFECT: hold to fill the button; full, it turns into the glow on the finger ----------
   * Dropped on the target, the glow stays there until the caller lets it sink in or fade; dropped
   * anywhere else, it flies back into the button, which empties again. Keyboard: hold Enter or
   * Space; full, the glow goes to the target by itself. The game's opening and the tutorial use it.
   *   box     positioned element the glow is drawn in
   *   target  () => { x, y, r } of the machine in client px (r: its ring), or null
   *   onGlow  called whenever the glow appears */
  const FILL_MS = 650, UNFILL_MS = 420, SINK_MS = 200, FADE_MS = 260;
  function chargeDrag(btn, { box, target, onGlow }) {
    return new Promise((resolve) => {
      btn.classList.add('charge');
      btn.addEventListener('contextmenu', (e) => e.preventDefault());
      let phase = 'button', fill = 0, held = false, pid = null, kbd = false, raf = 0, last = 0, endT = 0, endMs = 0, ended = null;
      let fx = 0, fy = 0; // the finger, client px
      const o = { x: 0, y: 0, r: 0, a: 0, snap: false, pt: 0, pa: 0 }; // pt, pa: the beat's time and strength
      let glowEl = null, coreEl = null;
      const mid = () => { const r = btn.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
      const drop = () => { if (glowEl) { glowEl.remove(); coreEl.remove(); glowEl = coreEl = null; } };
      const stop = () => { if (raf) cancelAnimationFrame(raf); raf = 0; unlisten(); drop(); };
      const start = () => { if (!raf) { last = 0; raf = requestAnimationFrame(tick); } };
      const glow = {
        sink: () => end('sink', SINK_MS),
        fade: () => end('fade', FADE_MS),
      };
      function end(kind, ms) {
        if (ended) return ended.p;
        let res; ended = { p: new Promise((r) => { res = r; }) };
        ended.res = res; phase = kind; endT = 0; endMs = reduceMotion ? 1 : ms;
        o.r0 = o.r; o.a0 = o.a;
        start();
        return ended.p;
      }
      function full() {
        phase = kbd ? 'auto' : 'drag';
        held = false;
        btn.classList.add('gone');
        const c = mid();
        Object.assign(o, { x: c.x, y: c.y, r: 10, a: 0, snap: false, pt: 0, pa: 0 });
        if (!kbd && reduceMotion) Object.assign(o, { x: fx, y: fy });
        buzz(12);
        if (onGlow) onGlow();
      }
      function landed() { phase = 'hit'; resolve(glow); }
      function tick(t) {
        raf = 0;
        if (!box.isConnected) { stop(); return; } // the screen was left
        const dt = last ? Math.min(50, t - last) : 16; last = t;
        const k = (tau) => (reduceMotion ? 1 : 1 - Math.exp(-dt / tau));
        if (phase === 'button') {
          fill = Math.max(0, Math.min(1, fill + (held ? dt / FILL_MS : -dt / UNFILL_MS)));
          btn.style.setProperty('--fill', fill.toFixed(3));
          if (held && fill >= 1) full();
          else if (!held && fill <= 0) return; // empty again: rest
        }
        const tg = target();
        if (phase === 'drag' || phase === 'auto') {
          const was = o.snap;
          if (phase === 'drag') o.snap = !!tg && Math.hypot(fx - tg.x, fy - tg.y) < tg.r + (was ? 44 : 28);
          else o.snap = !!tg && Math.hypot(o.x - tg.x, o.y - tg.y) < tg.r;
          if (o.snap && !was) buzz(6);
          const to = phase === 'auto' ? tg || mid() : o.snap ? tg : { x: fx, y: fy }, f = k(phase === 'auto' ? 90 : o.snap ? 45 : 12);
          o.x += (to.x - o.x) * f; o.y += (to.y - o.y) * f;
          o.r += ((o.snap ? tg.r + 14 : 22) - o.r) * k(60);
          o.a += (1 - o.a) * k(50);
          if (phase === 'auto' && tg && Math.hypot(o.x - tg.x, o.y - tg.y) < 1.5) landed();
        } else if (phase === 'back') { // into the button, which takes it back
          const c = mid(), f = k(55);
          o.x += (c.x - o.x) * f; o.y += (c.y - o.y) * f;
          o.r += (10 - o.r) * k(60);
          o.snap = false;
          if (Math.hypot(c.x - o.x, c.y - o.y) < 3) {
            phase = 'button'; fill = 1; drop();
            btn.classList.remove('gone');
          }
        } else if (phase === 'hit' && tg) { // it stays on the machine
          const f = k(45);
          o.x += (tg.x - o.x) * f; o.y += (tg.y - o.y) * f;
          o.r += (tg.r + 14 - o.r) * k(60);
        } else if (phase === 'sink' || phase === 'fade') {
          endT = Math.min(1, endT + dt / endMs);
          if (phase === 'sink' && tg) { o.x += (tg.x - o.x) * k(30); o.y += (tg.y - o.y) * k(30); o.r = o.r0 * (1 - endT * endT); }
          else o.a = o.a0 * (1 - endT);
          if (endT >= 1) { stop(); ended.res(); return; }
        }
        // on the finger (or on its way by itself) the glow beats; on the machine, going back or sinking it holds still
        o.pt += dt;
        o.pa += (((phase === 'drag' || phase === 'auto') && !o.snap ? 1 : 0) - o.pa) * k(120);
        if (phase !== 'button') draw();
        raf = requestAnimationFrame(tick);
      }
      function draw() {
        if (!glowEl) {
          glowEl = document.createElement('i'); glowEl.className = 'corb';
          coreEl = document.createElement('i'); coreEl.className = 'corb-core';
          box.append(glowEl, coreEl);
        }
        const b = box.getBoundingClientRect(), x = (o.x - b.left).toFixed(1), y = (o.y - b.top).toFixed(1);
        const beat = pulse(o.pt, o.pa);
        glowEl.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${((Math.max(0, o.r) / 50) * beat.orb).toFixed(3)})`;
        glowEl.style.opacity = (o.a * beat.a).toFixed(2);
        coreEl.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${beat.core.toFixed(3)})`;
        coreEl.style.opacity = (o.snap || phase === 'sink' ? 0 : o.a).toFixed(2);
      }
      // the finger
      const move = (e) => { if (e.pointerId === pid) { fx = e.clientX; fy = e.clientY; } };
      const up = (e) => {
        if (e.pointerId !== pid) return;
        pid = null; held = false;
        unlisten();
        if (phase !== 'drag') return; // let go before it was full: it empties
        swallowClick();
        if (o.snap && e.type === 'pointerup') landed(); else phase = 'back';
        start();
      };
      function unlisten() {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
      }
      btn.addEventListener('pointerdown', (e) => {
        if (phase !== 'button' || pid !== null || kbd || (e.pointerType === 'mouse' && e.button !== 0)) return;
        e.preventDefault();
        pid = e.pointerId; held = true; fx = e.clientX; fy = e.clientY;
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
        window.addEventListener('pointercancel', up);
        start();
      });
      // the keyboard: hold Enter or Space
      const key = (e) => e.key === 'Enter' || e.key === ' ';
      btn.addEventListener('keydown', (e) => {
        if (!key(e)) return;
        e.preventDefault();
        if (e.repeat || phase !== 'button' || pid !== null) return;
        kbd = true; held = true; start();
      });
      const letGo = () => { if (!kbd) return; kbd = false; if (phase === 'button') { held = false; start(); } };
      btn.addEventListener('keyup', (e) => { if (key(e)) { e.preventDefault(); letGo(); } });
      btn.addEventListener('blur', letGo);
    });
  }

  WG.charge = { drag: chargeDrag };
})();
