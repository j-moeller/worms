/* Animation: what moves on the map over time because the state or the input changed. Every animation is a
 * track (the update method): a small object that keeps its own state and is stepped once a frame, after the
 * state is drawn. A track is declared on its own and plugs in without touching the others:
 *   WG.game.track(name, (ctx) => ({ step(dt), mounted(), resized(), dispose() }))     all but step optional
 *   ctx: { state, bus, map }    what a track may use: read the state, listen and speak on the bus, the map
 * Tracks run in the order they are declared (the order of the files in index.html): press, select, shake,
 * zoom, glow (js/game/tracks/). mounted() runs after a new layout of the map, resized() after a new size. A
 * track that throws is reported (game.report) and the others go on.
 * One-shot effects (rings, sparks, travelling dots, pops) are fx.js. */
(function () {
  'use strict';
  const WG = window.WG, game = WG.game;
  const TRACKS = [];
  game.track = (name, make) => {
    if (TRACKS.some((t) => t.name === name)) throw new Error(`track ${name} is declared twice`);
    TRACKS.push({ name, make });
  };

  game.define('anim', ['state', 'bus', 'map'], ({ state, bus, map }) => {
    const ctx = { state, bus, map };
    const tracks = TRACKS.map(({ name, make }) => ({ name, t: make(ctx) || {} }));
    const each = (hook, ...args) => { for (const { name, t } of tracks) if (t[hook]) { try { t[hook](...args); } catch (e) { game.report(e, `track ${name}`); } } };
    bus.on('map:mounted', () => each('mounted'));
    bus.on('map:resized', () => each('resized'));
    return {
      step(dt) { if (map.graph) each('step', dt); },
      tracks: tracks.map((t) => t.name),
      dispose() { each('dispose'); },
    };
  });
})();
