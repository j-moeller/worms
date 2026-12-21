/* Actions: the commands that change the view and the engine. Each handler checks the command still makes sense,
 * changes the state, and says what happened (an event). Animations, effects, sounds and dialogs listen to those
 * events; nothing here draws, animates or reads the pointer. Attack orders are orders.js.
 *   command                      changes                         event
 *   select { id }                view.selected                   selected { id, again }
 *   poke { id }                  (closes the strip / panel)      poked { id }
 *   closePanels                  view.selected, view.defense
 *   openDefense                  view.defense
 *   toggleStrand { name }        view.strand
 *   enter { id } · exit          the inside mode                 entered { id } · exited { id }
 *   setCompute { id, setting }   the cluster's setting (engine)
 *   link { board, ids }          the cluster (engine)            linked { board, ids }
 *   run { cid, o }               the engine (skills.js)          skill:ran (skills.js)
 *   lieLow { id }                the engine                      lowered { id }
 *   mutate { cid, o }            the mutate mode                 mutate:opened { cid, o }
 *   learn { cid, o, gain }       the mode, the engine            menu:closed, skill:ran
 *   askLeave · leave             the leave mode · the end        leave:asked · menu:closed
 *   closeMenu                    the menu's mode                 menu:closed
 *   begin                        the opening mode (it ends)      begun
 * Handlers check that a command still makes sense for the game (a copy is a copy, one menu at a time), against
 * the engine, not the map (q.hasCopy, not q.isCopy: a copy still on its way is the map's business), and not
 * whether the player may give it now: the modes keep input away (modes.js), and a replayed game gives the
 * same commands without any input. The view also follows the engine: a selected copy that is gone, or a strand
 * whose analysis is over, lets go. */
(function () {
  'use strict';
  const WG = window.WG;

  WG.game.define('actions', ['state', 'bus', 'skills', 'modes'], ({ state, bus, skills, modes }) => {
    const v = state.view, sim = state.sim, q = state.q;
    const closePanels = () => { v.selected = null; v.defense = false; };
    const commands = {
      /* ---------- the view ---------- */
      select({ id }) {
        if (!q.hasCopy(id)) return;
        const again = v.selected === id;
        v.selected = id; v.defense = false;
        bus.emit('selected', { id, again });
      },
      // a machine that is not a copy: nothing opens; like any tap outside the strip, it closes it
      poke({ id }) { closePanels(); bus.emit('poked', { id }); },
      closePanels,
      openDefense() { v.defense = true; v.selected = null; },
      // a strand's countdown tapped: its copies stand out (again: they no longer do)
      toggleStrand({ name }) {
        v.strand = name && v.strand !== name ? name : null;
        if (v.strand) closePanels();
      },
      // into a copy (the map zooms in; the game waits) and back out
      enter({ id }) {
        if (v.inside || !q.hasCopy(id)) return;
        modes.enter('inside', { id });
        bus.emit('entered', { id });
      },
      exit() {
        const m = modes.leave('inside');
        if (m) bus.emit('exited', { id: m.id });
      },

      /* ---------- the game ---------- */
      // the cluster's compute setting (AI-Worm; a classic worm is fixed at High)
      setCompute({ id, setting }) {
        const n = sim.nodes[id], c = state.isAI && n && sim.active(n) && sim.clusterFor(n);
        if (c) sim.setSetting(c.id, setting);
      },
      // copies linked to a board: one cluster
      link({ board, ids }) { if (sim.link(board, ids)) bus.emit('linked', { board, ids }); },
      run({ cid, o }) { skills.run(cid, o); },
      lieLow({ id }) { if (sim.lieLow(sim.nodes[id])) bus.emit('lowered', { id }); },
      // Mutate: the skill tree opens (tree.js); the game waits until it closes
      mutate({ cid, o }) {
        if (!o || o.why || v.menu) return;
        modes.enter('mutate', { cid });
        bus.emit('mutate:opened', { cid, o });
      },
      learn({ cid, o, gain }) {
        commands.closeMenu();
        skills.run(cid, Object.assign({}, o, { gain }));
      },
      askLeave() {
        if (v.menu) return;
        modes.enter('leave');
        bus.emit('leave:asked');
      },
      leave() {
        if (modes.leave('leave')) bus.emit('menu:closed');
        sim.end('left');
      },
      closeMenu() {
        if (!modes.leave('mutate') && !modes.leave('leave')) return;
        bus.emit('menu:closed');
      },
      // the first copy has landed: the game runs
      begin() { if (modes.leave('opening')) bus.emit('begun'); },
    };
    for (const [name, fn] of Object.entries(commands)) bus.handle(name, fn);

    // the view follows the engine
    bus.on('engine:changed', () => {
      if (v.selected && !q.isCopy(v.selected)) v.selected = null;
      if (v.strand && !sim.def.analyses[v.strand]) v.strand = null;
    });
    return {};
  });
})();
