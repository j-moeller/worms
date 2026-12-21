/* The frame: one place that says in which order the parts run. Each frame:
 *   1. commands posted since the last frame (input, buttons) run
 *   2. the engine ticks, unless the game waits (opening, dialogs, inside a machine, the zoom there and back,
 *      a hidden tab); the board traffic and the attack orders move with it
 *   3. the gesture's clock (a hold charges); the engine is watched (engine:changed); a teaching card may show
 *   4. commands posted during this frame run
 *   5. the state is drawn, then the animations step
 * When the level is over it says level:over { sim } and stops. */
(function () {
  'use strict';
  const WG = window.WG, T = WG.TUN;

  WG.game.define('loop', ['state', 'bus', 'gesture', 'traffic', 'orders', 'watch', 'dialogs', 'render', 'anim'],
    ({ state, bus, gesture, traffic, orders, watch, dialogs, render, anim }) => {
      let raf = 0, last = 0, acc = 0, zooming = false, running = false;
      bus.on('zoom:start', () => { zooming = true; });
      bus.on('zoom:end', () => { zooming = false; });

      function frame(t) {
        if (!running) return;
        const sim = state.sim, dt = Math.min(250, t - last);
        last = t;
        bus.flush();
        if (!state.waits() && !zooming && !document.hidden) {
          acc += dt * state.speed;
          while (acc >= T.tickMs && !sim.outcome) { acc -= T.tickMs; sim.step(); }
          traffic.tick(dt / 1000);
          orders.tick();
        }
        gesture.tick(dt);
        watch.step();
        dialogs.step();
        bus.flush();
        render.draw();
        anim.step(dt);
        if (sim.outcome) { running = false; bus.emit('level:over', { sim }); return; }
        raf = requestAnimationFrame(frame);
      }
      function start() { if (running) return; running = true; last = performance.now(); raf = requestAnimationFrame(frame); }
      function stop() { running = false; cancelAnimationFrame(raf); }
      // no catch-up burst after the tab was hidden
      function resync() { last = performance.now(); }
      return { start, stop, resync, dispose: stop };
    });
})();
