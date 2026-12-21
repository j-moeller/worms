/* User input state: what the finger is doing, built from the input events and the clock. Timers are stepped
 * with the frame (tick), so a hold charges in step with what is drawn. One gesture at a time, in state.input:
 *   press   down on a machine, not moved yet
 *   hold    still down on a machine that takes a hold: it charges, p from 0 to 1
 *   held    charged; the finger may still move (a fan follows it) until it lifts
 *   swipe   moved off a machine that swipes: path (the machines passed, in order, the first one included),
 *           over (the machine under the finger now, not the first one)
 *   drift   moved off a machine that does not swipe: nothing happens until it lifts
 * It knows nothing of the game: the rules (rules.js) say which machines hold or swipe and how long a hold
 * takes. Every step is an event on the bus, { gs, id }:
 *   gesture:tap · holdStart · holdCancel · hold · heldMove · heldEnd · heldCancel ·
 *   swipeStart · swipeEnter · swipeLeave · swipeEnd · swipeCancel
 * The controls note what a gesture means on it (gs.intent). A new layout drops the gesture, and so does a mode
 * that takes the map's gestures away (a dialog, the zoom): no gesture outlives the mode it started in. */
(function () {
  'use strict';
  const WG = window.WG;
  const SLOP = 10, HOLD_DELAY = 160; // px before a press becomes a swipe; ms before a still press starts to charge

  WG.game.define('gesture', ['state', 'bus', 'rules'], ({ state, bus, rules }) => {
    const say = (type, gs, id) => bus.emit('gesture:' + type, { gs, id: id === undefined ? gs.id : id });
    let lost = null; // the pointer of a gesture that was taken away while the finger was still down

    function feed(ev) {
      const gs = state.input;
      if (ev.type === 'activate') { if (!gs && !rules.blocked()) say('tap', { id: ev.node }); return; }
      if (ev.type === 'down') {
        if (gs || rules.blocked()) return;
        state.input = { phase: 'press', id: ev.node, pid: ev.pid, sx: ev.x, sy: ev.y, x: ev.x, y: ev.y, t: 0, p: 0, path: null, over: null, intent: null };
        return;
      }
      if (lost !== null && ev.pid === lost && (ev.type === 'up' || ev.type === 'cancel')) {
        lost = null;
        if (ev.type === 'up') WG.kit.swallowClick(); // the lift of a gesture taken away is no tap
        return;
      }
      if (!gs || ev.pid !== gs.pid) return;
      if (ev.type === 'move') {
        gs.x = ev.x; gs.y = ev.y;
        if ((gs.phase === 'press' || gs.phase === 'hold') && Math.hypot(gs.x - gs.sx, gs.y - gs.sy) >= SLOP) {
          if (gs.phase === 'hold') say('holdCancel', gs);
          if (rules.canSwipe(gs.id)) { gs.phase = 'swipe'; gs.path = [gs.id]; say('swipeStart', gs); } else gs.phase = 'drift';
        }
        if (gs.phase === 'swipe') overAt(gs, ev.node);
        else if (gs.phase === 'held') say('heldMove', gs);
        return;
      }
      // it lifts (up) or the system takes it away (cancel)
      if (ev.type === 'up' && gs.phase !== 'press' && gs.phase !== 'hold') WG.kit.swallowClick(); // the click after a hold or a swipe is no tap
      end(gs, ev.type === 'up');
    }
    function end(gs, ok) {
      state.input = null;
      if (gs.phase === 'press') { if (ok) say('tap', gs); return; }
      if (gs.phase === 'hold') { say('holdCancel', gs); if (ok) say('tap', gs); return; } // let go before it charged: a tap
      if (gs.phase === 'held') say(ok ? 'heldEnd' : 'heldCancel', gs);
      else if (gs.phase === 'swipe') say(ok ? 'swipeEnd' : 'swipeCancel', gs);
    }
    function overAt(gs, id) {
      const over = id && id !== gs.id ? id : null;
      if (over === gs.over) return;
      const was = gs.over;
      gs.over = over;
      if (was) say('swipeLeave', gs, was);
      if (over) { if (!gs.path.includes(over)) gs.path.push(over); say('swipeEnter', gs, over); }
    }
    // the clock: a still press starts to charge, and a charging hold completes
    function tick(dt) {
      const gs = state.input;
      if (!gs) return;
      gs.t += dt;
      if (gs.phase === 'press' && gs.t >= HOLD_DELAY && rules.canHold(gs.id)) { gs.phase = 'hold'; gs.p = 0; say('holdStart', gs); }
      if (gs.phase === 'hold') {
        gs.p = Math.min(1, (gs.t - HOLD_DELAY) / rules.holdTime(gs.id));
        if (gs.p >= 1) { gs.phase = 'held'; say('hold', gs); }
      }
    }
    // the gesture is dropped (Escape, a new layout, a mode without gestures); the finger's lift, and the click
    // that follows it, are then ignored
    function cancel() {
      const gs = state.input;
      if (!gs) return;
      lost = gs.pid;
      end(gs, false);
    }
    bus.on('map:mounted', cancel);
    bus.on('mode:entered', () => { if (rules.blocked()) cancel(); });

    return { feed, tick, cancel };
  });
})();
