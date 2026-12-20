/* Controls: what each gesture does in the game. The gesture machine reports what the finger does; the rules
 * here ask the state what that means and call the actions. To try another control, change a binding:
 *   controls.hold = 'zoom'   hold a copy: it glows and shakes, then the map zooms into it (the inside view)
 *   controls.hold = 'fan'    hold a copy (AI-Worm): the skill classes fan out around it; swipe onto a skill
 * Taps and swipes:
 *   tap a copy               it is selected (its strip shows); any other machine only bounces
 *   swipe a copy → machine   AI-Worm: a machine its cluster can attack → an attack order
 *   swipe a copy → copy      AI-Worm: from then on every copy passed is picked; letting go links them to the
 *                            first copy, which becomes their message board (one cluster) */
(function () {
  'use strict';
  const WG = window.WG, game = WG.game;
  const { buzz } = WG.kit;
  let G = null;
  game.onSession((s) => { G = s; });

  const controls = (game.controls = { hold: 'zoom' });
  const HOLD_MS = { zoom: 700, fan: 360 }; // how long a hold charges after it starts

  const fan = () => controls.hold === 'fan';
  const rules = {
    blocked: () => !G || !!G.view.opening || !!G.view.inside || game.anim.zooming(),
    canHold: (id) => game.q.isCopy(id) && (fan() ? G.isAI && game.fan.has(id) : true),
    canSwipe: (id) => G.isAI && game.q.isCopy(id),
    holdTime: () => HOLD_MS[controls.hold] || 600,
  };

  const on = {
    tap: (gs) => game.act.tapNode(gs.id),
    hold: (gs) => { if (fan()) game.fan.open(gs); else game.act.enter(gs.id); },
    heldMove: (gs) => { if (fan()) game.fan.aim(gs); },
    heldEnd: (gs) => { if (fan()) game.fan.release(gs, true); },
    heldCancel: (gs) => { if (fan()) game.fan.release(gs, false); },
    // a swipe starts as an attack; over another copy it turns into picking copies to link
    swipeStart: (gs) => { gs.intent = { kind: 'attack', target: null }; },
    swipeEnter: (gs, id) => {
      const q = game.q, a = G.sim.nodes[gs.id], n = G.sim.nodes[id], it = gs.intent;
      if (it.kind === 'link') { // picking copies: other machines no longer count
        if (q.isCopy(id) && !it.picked.includes(id) && q.joinable(a, n)) { it.picked.push(id); game.act.highlight(id); }
        return;
      }
      if (q.isCopy(id)) {
        it.target = null;
        if (q.joinable(a, n)) { gs.intent = { kind: 'link', picked: [id] }; game.act.highlight(id); }
        return;
      }
      const t = q.attackable(a, n) ? id : null;
      if (t !== it.target) { it.target = t; if (t) buzz(6); }
    },
    swipeLeave: (gs, id) => { if (gs.intent.kind === 'attack' && gs.intent.target === id) gs.intent.target = null; },
    swipeEnd: (gs) => {
      const it = gs.intent;
      if (it.kind === 'link') game.act.link(gs.id, it.picked);
      else if (it.target) game.act.order(gs.id, it.target);
    },
  };

  game.gesture.bind(rules, (type, gs, extra) => { const f = on[type]; if (f) f(gs, extra); });
  controls.rules = rules;
})();
