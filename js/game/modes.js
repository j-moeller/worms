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
 * and says mode:entered { name, … } · mode:left { name, … }. A mode is on the stack at most once. */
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
    inside: { clock: false, gestures: false, cards: false, escape: 'exit' },
    zoom: { clock: false, gestures: false, cards: false }, // in, out, and all the time inside
  };

  WG.game.define('modes', ['state', 'bus'], ({ state, bus }) => {
    const stack = state.modes, MODES = WG.game.MODES;
    function enter(name, data) {
      if (!MODES[name]) throw new Error(`no mode named ${name}`);
      if (state.findMode(name)) return null;
      const m = Object.assign({}, data, { name });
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
    bus.on('zoom:end', () => leave('zoom'));
    return { enter, leave };
  });
})();
