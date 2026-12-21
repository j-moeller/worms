/* Controls: what each gesture means in the game. They listen to the gesture's events, note what a gesture means
 * on it (gs.intent), post commands for the actions, and say what the player is pointing at (events) for those
 * who give feedback. To try another control, change a binding (WG.game.config.hold):
 *   'zoom'                   hold a copy: it glows and shakes, then the map zooms into it (the inside view)
 *   'fan'                    hold a copy (AI-Worm): the skill classes fan out around it; point at a skill
 * Taps and swipes:
 *   tap a copy               it is selected (its strip shows); any other machine only bounces
 *   swipe a copy → machine   AI-Worm: a machine its cluster can attack → an attack order
 *   swipe a copy → copy      AI-Worm: from then on every copy passed is picked; letting go links them to the
 *                            first copy, which becomes their message board (one cluster)
 * Escape closes, in this order: the Mutate tree, a gesture, the inside of a machine, the strip or the panel.
 * Commands: select · poke · enter · exit · order · link · run · lieLow · mutate · closeMenu · closePanels
 * Events:   swipe:target · swipe:picked · fan:open · fan:close (the fan answers with fan:aim) */
(function () {
  'use strict';
  const WG = window.WG;

  WG.game.define('controls', ['state', 'bus', 'config', 'gesture', 'skills'], ({ state, bus, config, gesture, skills }) => {
    const q = state.q, sim = state.sim;
    const fan = () => config.hold === 'fan';
    const on = {
      tap: ({ id }) => bus.post(q.isCopy(id) ? 'select' : 'poke', { id }),
      hold: ({ gs }) => {
        if (!fan()) { bus.post('enter', { id: gs.id }); return; }
        gs.intent = { kind: 'skill', cls: null, item: null };
        bus.emit('fan:open', { id: gs.id });
      },
      heldEnd: ({ gs }) => release(gs, true),
      heldCancel: ({ gs }) => release(gs, false),
      // a swipe starts as an attack; over another copy it turns into picking copies to link
      swipeStart: ({ gs }) => { gs.intent = { kind: 'attack', target: null }; },
      swipeEnter: ({ gs, id }) => {
        const a = sim.nodes[gs.id], n = sim.nodes[id], it = gs.intent;
        if (it.kind === 'link') { // picking copies: other machines no longer count
          if (q.isCopy(id) && !it.picked.includes(id) && q.joinable(a, n)) { it.picked.push(id); bus.emit('swipe:picked', { id }); }
          return;
        }
        if (q.isCopy(id)) {
          it.target = null;
          if (q.joinable(a, n)) { gs.intent = { kind: 'link', picked: [id] }; bus.emit('swipe:picked', { id }); }
          return;
        }
        const t = q.attackable(a, n) ? id : null;
        if (t !== it.target) { it.target = t; if (t) bus.emit('swipe:target', { id: t }); }
      },
      swipeLeave: ({ gs, id }) => { if (gs.intent.kind === 'attack' && gs.intent.target === id) gs.intent.target = null; },
      swipeEnd: ({ gs }) => {
        const it = gs.intent;
        if (it.kind === 'link') bus.post('link', { board: gs.id, ids: it.picked });
        else if (it.target) bus.post('order', { src: gs.id, target: it.target });
      },
    };
    for (const [type, fn] of Object.entries(on)) bus.on('gesture:' + type, fn);

    // the fan says what the finger points at
    bus.on('fan:aim', ({ cls, item }) => {
      const it = state.input && state.input.intent;
      if (it && it.kind === 'skill') { it.cls = cls; it.item = item; }
    });
    // the finger lifts from the fan: the skill pointed at runs, if it still can; the fan closes either way
    function release(gs, commit) {
      const it = gs.intent;
      if (!it || it.kind !== 'skill') return;
      bus.emit('fan:close', { id: gs.id });
      if (!commit || !it.item) return;
      if (it.item === 'lieLow') { bus.post('lieLow', { id: gs.id }); return; }
      const now = skills.item(gs.id, it.item); // the cluster may have moved on meanwhile
      if (!now || now.why || !now.o) return;
      const c = sim.clusterFor(sim.nodes[gs.id]);
      bus.post(it.item === 'mutate' ? 'mutate' : 'run', { cid: c.id, o: now.o });
    }

    function escape() {
      const v = state.view;
      if (v.teach || v.menu === 'leave') return; // those dialogs take their own keys
      if (v.menu === 'mutate') bus.post('closeMenu');
      else if (state.input) gesture.cancel();
      else if (v.inside) bus.post('exit');
      else bus.post('closePanels');
    }

    return { escape };
  });
})();
