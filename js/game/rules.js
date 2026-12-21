/* Rules for the gestures: which machines take a hold or a swipe, how long a hold charges, and when the map takes
 * no gesture at all (a mode on the stack turns gestures off: the opening, a dialog, inside a machine, the zoom).
 * The gesture machine asks; the game's state and the setting (config.hold) answer. */
(function () {
  'use strict';
  const WG = window.WG;
  const HOLD_MS = { zoom: 700, fan: 360 }; // how long a hold charges after it starts

  WG.game.define('rules', ['state', 'config', 'skills'], ({ state, config, skills }) => {
    const fan = () => config.hold === 'fan';
    return {
      blocked: () => !state.allows('gestures'),
      canHold: (id) => state.q.isCopy(id) && (fan() ? state.isAI && skills.has(id) : true),
      canSwipe: (id) => state.isAI && state.q.isCopy(id),
      holdTime: () => HOLD_MS[config.hold] || 600,
    };
  });
})();
