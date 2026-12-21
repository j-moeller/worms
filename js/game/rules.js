/* Rules for the gestures: which machines take a hold or a swipe, how long a hold charges, and when the map takes
 * no gesture at all (the opening, inside a machine, while the map zooms). The gesture machine asks; the game's
 * state and the setting (config.hold) answer. The zoom is known from its events. */
(function () {
  'use strict';
  const WG = window.WG;
  const HOLD_MS = { zoom: 700, fan: 360 }; // how long a hold charges after it starts

  WG.game.define('rules', ['state', 'bus', 'config', 'skills'], ({ state, bus, config, skills }) => {
    let zooming = false;
    bus.on('zoom:start', () => { zooming = true; });
    bus.on('zoom:end', () => { zooming = false; });
    const fan = () => config.hold === 'fan';
    return {
      blocked: () => !!state.view.opening || !!state.view.inside || zooming,
      canHold: (id) => state.q.isCopy(id) && (fan() ? state.isAI && skills.has(id) : true),
      canSwipe: (id) => state.isAI && state.q.isCopy(id),
      holdTime: () => HOLD_MS[config.hold] || 600,
    };
  });
})();
