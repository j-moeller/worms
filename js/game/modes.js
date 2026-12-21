/* Modes: what the game screen is in, as a stack (state.modes). Play is always at the bottom; the opening, a
 * teaching card, a menu, the inside of a machine and the zoom go on top while they last, and come off again.
 * Each mode is a row of settings (a type object); state.js reads them for everyone:
 *   clock      the engine runs                          on unless a mode on the stack turns it off
 *   gestures   the map takes holds, swipes and taps     (the same)
 *   cards      a teaching card may show                 (the same)
 *   escape     the command Escape posts                 the topmost mode that names one decides; a mode with
 *                                                       null turns Escape off while it is on the stack
 *   clicks     what may be clicked in the game screen   every mode that names a selector must let the click by
 * To add a mode (or change one), add its row here and enter/leave it where it starts and ends.
 * This part is the one writer of state.modes. It is told:
 *   enter(name, data) · leave(name)          by the parts that start and end a mode (actions, dialogs, replay)
 *   zoom:start · zoom:end                    the map zooms into a machine and back (anim)
 * and says mode:entered { name, … } · mode:left { name, … }. A mode is on the stack at most once; an entry
 * is frozen (its data is what it was entered with). */
(function () {
  'use strict';
  const WG = window.WG;

  WG.game.MODES = {
    play: { clock: true, gestures: true, cards: true, escape: 'closePanels' },
    opening: { clock: false, gestures: false, cards: false, escape: null, clicks: '#leave, #infect' }, // INFECT, until the first copy lands
    replay: { gestures: false, cards: false, escape: null, clicks: '#leave' }, // a recorded game plays itself
    teach: { clock: false, gestures: false, cards: false, escape: null }, // the card takes its own keys
    mutate: { clock: false, gestures: false, cards: false, escape: 'closeMenu' },
    leave: { clock: false, gestures: false, cards: false, escape: null }, // the drawer takes its own keys
    inside: { clock: false, gestures: false, cards: false, escape: 'exit', clicks: '#inside, #leave' },
    zoom: { clock: false, gestures: false, cards: false }, // in, out, and all the time inside
  };
  // read only: a mode's settings are changed here, in the table, not by a part at run time
  for (const m of Object.values(WG.game.MODES)) Object.freeze(m);
  Object.freeze(WG.game.MODES);

  WG.game.define('modes', ['state', 'bus'], ({ state, bus }) => {
    const stack = state.modes, MODES = WG.game.MODES;
    function enter(name, data) {
      if (!MODES[name]) throw new Error(`no mode named ${name}`);
      if (state.findMode(name)) return null;
      const m = Object.freeze(Object.assign({}, data, { name }));
      stack.push(m);
      bus.emit('mode:entered', m);
      return m;
    }
    // the mode comes off the stack, wherever it is (Escape may end the inside while the zoom is above it)
    function leave(name) {
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i].name !== name) continue;
        const [m] = stack.splice(i, 1);
        bus.emit('mode:left', m);
        return m;
      }
      return null;
    }
    bus.on('zoom:start', ({ id }) => enter('zoom', { id }));
    bus.on('zoom:end', () => { clearTimeout(watch); leave('zoom'); });
    // The zoom mode ends with the zoom track's zoom:end. Should that never come (the track broke), the game must
    // not wait for good: once the inside is over, the zoom mode has 2 s (of a visible tab) to go, then it is
    // taken off and the fault reported.
    let watch = 0;
    function guard() {
      clearTimeout(watch);
      watch = setTimeout(() => {
        if (!state.findMode('zoom') || state.findMode('inside')) return;
        if (document.hidden) { guard(); return; } // no frames, no animation: wait for the tab
        leave('zoom');
        WG.game.report(new Error('the zoom did not end'), 'modes');
      }, 2000);
    }
    bus.on('mode:left', ({ name }) => { if (name === 'inside' && state.findMode('zoom')) guard(); });
    return { enter, leave, dispose() { clearTimeout(watch); } };
  });
})();
