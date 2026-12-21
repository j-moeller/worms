/* Haptics: a short buzz on phones for what the player does and what lands. It only listens. */
(function () {
  'use strict';
  const WG = window.WG;
  const MS = {
    'select:landed': (e) => (e.again ? 4 : 8), 'bounce:landed': 8, 'swipe:picked': 4, linked: 8,
    'swipe:target': 6, 'order:given': 10, 'order:stopped': 6,
    entered: 14, exited: 6,
    'fan:opened': 10, 'fan:aim': (e) => (e.what === 'cls' ? 5 : e.what === 'item' ? 4 : 0),
    'opening:dropped': 12, 'opening:landed': 25,
  };

  WG.game.define('haptics', ['bus', 'buzz'], ({ bus, buzz }) => {
    for (const [name, ms] of Object.entries(MS)) bus.on(name, (e) => { const t = typeof ms === 'function' ? ms(e || {}) : ms; if (t) buzz(t); });
    return {};
  });
})();
