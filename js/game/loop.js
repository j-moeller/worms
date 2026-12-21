/* The frame: one place that says in which order the parts run. Each frame:
 *   1. commands posted since the last frame (input, buttons, a replay) run (clock.settle)
 *   2. while the modes let the clock run and the tab is shown, game time passes: as many engine ticks as the
 *      frame's time holds (clock.tick: commands due, engine step, orders); the board traffic moves with it
 *   3. the gesture's clock (a hold charges); the engine is watched (engine:changed); a teaching card may show
 *   4. commands posted during this frame run
 *   5. the state is drawn, then the animations step
 * Each part runs guarded: an error is reported (game.report) and the frame goes on. When the level is over it
 * says level:over { sim } and stops. */
(function () {
  'use strict';
  const WG = window.WG, T = WG.TUN, game = WG.game;

  game.define('loop', ['state', 'bus', 'clock', 'gesture', 'traffic', 'watch', 'dialogs', 'render', 'anim'],
    ({ state, bus, clock, gesture, traffic, watch, dialogs, render, anim }) => {
      let raf = 0, last = 0, acc = 0, running = false;
      const run = {
        settle: game.guard('clock', clock.settle),
        tick: game.guard('clock', clock.tick),
        traffic: game.guard('traffic', traffic.tick),
        gesture: game.guard('gesture', gesture.tick),
        watch: game.guard('watch', watch.step),
        dialogs: game.guard('dialogs', dialogs.step),
        render: game.guard('render', render.draw),
        anim: game.guard('anim', anim.step),
      };

      function frame(t) {
        if (!running) return;
        const sim = state.sim, dt = Math.min(250, t - last);
        last = t;
        run.settle();
        if (state.allows('clock') && !document.hidden) {
          acc += dt * state.speed;
          while (acc >= T.tickMs && !sim.outcome) {
            acc -= T.tickMs;
            if (!run.tick()) { acc = Math.min(acc, T.tickMs); break; } // a command stopped the clock (or the game)
          }
          run.traffic(dt / 1000);
        }
        run.gesture(dt);
        run.watch();
        run.dialogs();
        run.settle();
        run.render();
        run.anim(dt);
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
