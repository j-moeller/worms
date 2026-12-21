/* The opening, as in the tutorial: hold INFECT, drag its glow onto the first machine. The engine has placed
 * patient zero already; until the glow lands the map shows it clean and the game waits. It says what happens
 * (opening:aim when the glow is out, opening:dropped, opening:landed) and posts 'begin' when the game may run.
 * The INFECT widget itself is charge.js. */
(function () {
  'use strict';
  const WG = window.WG;
  const { $, reduceMotion, I, SPRING, later } = WG.kit;

  WG.game.define('opening', ['state', 'bus', 'map', 'charge'], ({ state, bus, map, charge }) => {
    let alive = true;
    async function start() {
      const id = state.view.opening && state.view.opening.id;
      if (!id) return;
      await later(450);
      if (!alive) return;
      // the button rises from the bottom, empty
      const btn = document.createElement('button');
      btn.className = 'tact';
      btn.id = 'infect';
      btn.innerHTML = `${I.infect}<span>INFECT</span>`;
      $('.stage').appendChild(btn);
      btn.animate([{ transform: 'translate(-50%, 140%) scale(.8)', opacity: 0 }, { transform: 'translate(-50%, 0) scale(1)', opacity: 1 }], { duration: reduceMotion ? 1 : 560, easing: SPRING });
      setTimeout(() => btn.classList.add('ready'), reduceMotion ? 0 : 380);
      // held until full, it becomes the glow; dropped on the first machine, the worm is in
      let aimed = false;
      const glow = await charge.drag(btn, {
        box: $('.stage'),
        target: () => {
          const gn = alive && map.byId(id), st = $('.stage');
          if (!gn || !st) return null;
          const p = map.stagePt(gn.x, gn.y), r = st.getBoundingClientRect();
          return { x: r.left + p.x, y: r.top + p.y, r: (WG.shapeOf(gn.icon).r + 12) * p.k };
        },
        onGlow: () => { if (!aimed && alive) { aimed = true; bus.emit('opening:aim', { id }); } },
      });
      if (!alive) return;
      btn.remove();
      bus.emit('opening:dropped', { id });
      await glow.sink();
      if (!alive) return;
      bus.emit('opening:landed', { id });
      await later(600);
      if (alive) bus.post('begin');
    }
    // a replay: the first copy is in already (the recording begins the game); only its landing is shown
    function skip() {
      const id = state.view.opening && state.view.opening.id;
      if (id) bus.emit('opening:landed', { id });
    }
    return { start, skip, dispose() { alive = false; } };
  });
})();
