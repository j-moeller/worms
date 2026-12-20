/* User input state: what the finger is doing, built from the input events and the clock. Timers are stepped
 * with the frame (tick), so a hold charges in step with what is drawn. One gesture at a time, in G.input:
 *   press   down on a machine, not moved yet
 *   hold    still down on a machine that takes a hold: it charges, p from 0 to 1
 *   held    charged; the finger may still move (a fan follows it) until it lifts
 *   swipe   moved off a machine that swipes: path (the machines passed, in order, the first one included),
 *           over (the machine under the finger now, not the first one)
 *   drift   moved off a machine that does not swipe: nothing happens until it lifts
 * It knows nothing of the game. The rules (controls.js) say which machines hold or swipe and how long a hold
 * takes, and hear every step as an intent:
 *   tap · holdStart · holdCancel · hold · heldMove · heldEnd · heldCancel ·
 *   swipeStart · swipeEnter · swipeLeave · swipeEnd · swipeCancel
 * The controls may note what a gesture means on it (gs.intent): it is part of the input state. */
(function () {
  'use strict';
  const WG = window.WG, game = WG.game;
  let G = null;
  game.onSession((s) => { G = s; });

  const SLOP = 10, HOLD_DELAY = 160; // px before a press becomes a swipe; ms before a still press starts to charge
  let rules = { blocked: () => true, canHold: () => false, canSwipe: () => false, holdTime: () => 600 };
  let emit = () => {};
  function bind(r, e) { rules = r; emit = e; }

  function feed(ev) {
    if (!G) return;
    const gs = G.input;
    if (ev.type === 'activate') { if (!gs && !rules.blocked()) emit('tap', { id: ev.node }); return; }
    if (ev.type === 'down') {
      if (gs || rules.blocked()) return;
      G.input = { phase: 'press', id: ev.node, pid: ev.pid, sx: ev.x, sy: ev.y, x: ev.x, y: ev.y, t: 0, p: 0, path: null, over: null, intent: null };
      return;
    }
    if (!gs || ev.pid !== gs.pid) return;
    if (ev.type === 'move') {
      gs.x = ev.x; gs.y = ev.y;
      if ((gs.phase === 'press' || gs.phase === 'hold') && Math.hypot(gs.x - gs.sx, gs.y - gs.sy) >= SLOP) {
        if (gs.phase === 'hold') emit('holdCancel', gs);
        if (rules.canSwipe(gs.id)) { gs.phase = 'swipe'; gs.path = [gs.id]; emit('swipeStart', gs); } else gs.phase = 'drift';
      }
      if (gs.phase === 'swipe') overAt(gs, ev.node);
      else if (gs.phase === 'held') emit('heldMove', gs);
      return;
    }
    // it lifts (up) or the system takes it away (cancel)
    G.input = null;
    const ok = ev.type === 'up';
    if (gs.phase === 'press') { if (ok) emit('tap', gs); return; }
    if (gs.phase === 'hold') { emit('holdCancel', gs); if (ok) emit('tap', gs); return; } // let go before it charged: a tap
    WG.kit.swallowClick(); // the click that follows a hold or a swipe is not a tap
    if (gs.phase === 'held') emit(ok ? 'heldEnd' : 'heldCancel', gs);
    else if (gs.phase === 'swipe') emit(ok ? 'swipeEnd' : 'swipeCancel', gs);
  }
  function overAt(gs, id) {
    const over = id && id !== gs.id ? id : null;
    if (over === gs.over) return;
    const was = gs.over;
    gs.over = over;
    if (was) emit('swipeLeave', gs, was);
    if (over) { if (!gs.path.includes(over)) gs.path.push(over); emit('swipeEnter', gs, over); }
  }
  // the clock: a still press starts to charge, and a charging hold completes
  function tick(dt) {
    const gs = G && G.input;
    if (!gs) return;
    gs.t += dt;
    if (gs.phase === 'press' && gs.t >= HOLD_DELAY && rules.canHold(gs.id)) { gs.phase = 'hold'; gs.p = 0; emit('holdStart', gs); }
    if (gs.phase === 'hold') {
      gs.p = Math.min(1, (gs.t - HOLD_DELAY) / rules.holdTime(gs.id));
      if (gs.p >= 1) { gs.phase = 'held'; emit('hold', gs); }
    }
  }
  // the gesture is dropped (Escape, a new layout); the finger's lift is then ignored
  function cancel() { const gs = G && G.input; if (gs) feed({ type: 'cancel', pid: gs.pid }); }

  game.gesture = { bind, feed, tick, cancel, SLOP, HOLD_DELAY };
})();
