/* User input: what the hardware says, in the map's terms, and nothing else. A pointer that goes down on a
 * machine is followed until it lifts; each event becomes
 *   { type: 'down' | 'move' | 'up' | 'cancel', pid, x, y, node }   (x, y: client pixels; node: the machine
 *                                                                   under it: the one hit on down, the nearest
 *                                                                   within reach after that)
 * and a direct activation (Enter or Space on a machine or a prompt bubble, a click on a bubble) becomes
 *   { type: 'activate', node }.
 * All of it goes to one sink (the gesture machine, as screen.js wires it). The browser's own long-press menu
 * stays out of the way. */
(function () {
  'use strict';
  const WG = window.WG;

  WG.game.define('input', ['map'], ({ map }) => ({ attach: (wrap, sink) => attach(map, wrap, sink) }));

  function attach(map, wrap, sink) {
    let pid = null;
    const at = (type, e) => ({ type, pid: e.pointerId, x: e.clientX, y: e.clientY, node: map.nodeAt(e.clientX, e.clientY) });
    const down = (e) => {
      if (pid !== null || (e.pointerType === 'mouse' && e.button !== 0)) return;
      const g = e.target.closest('[data-node]');
      if (!g) return;
      pid = e.pointerId;
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', cancel);
      sink({ type: 'down', pid, x: e.clientX, y: e.clientY, node: g.dataset.node });
    };
    const move = (e) => { if (e.pointerId === pid) sink(at('move', e)); };
    const lift = (type) => (e) => {
      if (e.pointerId !== pid) return;
      pid = null;
      stop();
      sink(at(type, e));
    };
    const up = lift('up'), cancel = lift('cancel');
    const stop = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
    };
    const key = (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const t = e.target.closest('[data-bubble], [data-node]');
      if (!t) return;
      e.preventDefault();
      sink({ type: 'activate', node: t.dataset.bubble || t.dataset.node });
    };
    const click = (e) => { const b = e.target.closest('[data-bubble]'); if (b) sink({ type: 'activate', node: b.dataset.bubble }); };
    const menu = (e) => { if (e.target.closest('[data-node]')) e.preventDefault(); }; // a long press is a hold here
    wrap.addEventListener('pointerdown', down);
    wrap.addEventListener('keydown', key);
    wrap.addEventListener('click', click);
    wrap.addEventListener('contextmenu', menu);
    return () => {
      stop();
      wrap.removeEventListener('pointerdown', down);
      wrap.removeEventListener('keydown', key);
      wrap.removeEventListener('click', click);
      wrap.removeEventListener('contextmenu', menu);
    };
  }
})();
