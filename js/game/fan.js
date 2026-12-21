/* The skill fan, a view (config.hold = 'fan'): a held copy's skills, by class, fanned out around it while the
 * rest of the map darkens. It opens and closes when the controls say so (fan:open, fan:close), follows the
 * finger (gesture:heldMove) and says what the finger points at (fan:aim { cls, item, what }: what is 'cls' or
 * 'item' when that just changed). What a release does is the controls' business. */
(function () {
  'use strict';
  const WG = window.WG, T = WG.TUN;
  const { $, esc, clsIco, skIco, boltIco, days } = WG.kit;
  const CLS_SHORT = { attack: 'Attack', stealth: 'Stealth', recon: 'Recon', coord: 'Coordination' };

  WG.game.define('fan', ['state', 'bus', 'map', 'skills'], ({ state, bus, map, skills }) => {
    let F = null; // the open fan: { id, items, x, y, W, H, r1, r2, cls, sk, el, cap, aim: { cls, item } }

    // a point of the fan, kept on the stage
    function pos(deg, r) {
      const a = (deg * Math.PI) / 180, M = 30;
      const x = Math.max(M, Math.min(F.W - M, F.x + r * Math.cos(a))), y = Math.max(M, Math.min(F.H - M, F.y + r * Math.sin(a)));
      return { dx: x - F.x, dy: y - F.y };
    }
    function disc(cls, ico, label, p, from) {
      const el = document.createElement('div');
      el.className = cls;
      el.style.cssText = `--x:${p.dx.toFixed(1)}px;--y:${p.dy.toFixed(1)}px;--fx:${from.dx.toFixed(1)}px;--fy:${from.dy.toFixed(1)}px`;
      el.innerHTML = `<span class="disc">${ico}</span>${label ? `<span class="lbl">${esc(label)}</span>` : ''}`;
      F.el.appendChild(el);
      return el;
    }
    function drop(el) { el.classList.remove('in'); el.classList.add('out'); setTimeout(() => el.remove(), 220); }

    function open(id) {
      const all = skills.items(id), classes = skills.CLASSES.filter((cl) => all[cl].length);
      if (!classes.length) return;
      close();
      const stage = $('.stage'), W = stage.clientWidth, H = stage.clientHeight;
      const gn = map.byId(id), p = map.stagePt(gn.x, gn.y);
      const r1 = map.ringR(gn) * p.k + 46, r2 = r1 + 62;
      // above the copy; below, right or left of it when there is no room up there
      const room = { '-90': p.y, 90: H - p.y, 0: W - p.x, 180: p.x }, dirs = [-90, 90, 0, 180];
      const dir = dirs.find((d) => room[d] >= r2 + 30) ?? dirs.slice().sort((x, y) => room[y] - room[x])[0];
      F = { id, items: all, x: p.x, y: p.y, W, H, r1, r2, cls: {}, sk: {}, el: document.createElement('div'), cap: document.createElement('div'), aim: { cls: null, item: null } };
      $('#game').classList.add('holdview');
      F.el.className = 'fan';
      F.el.style.left = p.x.toFixed(1) + 'px'; F.el.style.top = p.y.toFixed(1) + 'px';
      const step = (2 * Math.asin(Math.min(1, 38 / r1)) * 180) / Math.PI; // the discs and their labels side by side
      classes.forEach((cl, i) => {
        const ang = dir + (i - (classes.length - 1) / 2) * step, at = pos(ang, r1);
        const el = disc(`fi cls${all[cl].some((x) => !x.why) ? ' ready' : ''}`, clsIco(cl), CLS_SHORT[cl], at, { dx: 0, dy: 0 });
        F.cls[cl] = Object.assign(at, { ang, el });
      });
      stage.appendChild(F.el);
      const top = dir === 90 ? p.y - 30 : p.y - r2 - 30; // the caption goes where the fan is not
      F.cap.className = 'fan-cap' + (top < 84 ? ' low' : '');
      F.cap.hidden = true;
      stage.appendChild(F.cap);
      void F.el.offsetWidth;
      for (const c of Object.values(F.cls)) c.el.classList.add('in');
      bus.emit('fan:opened', { id });
    }
    function showSkills(cl) {
      const c = F.cls[cl], list = F.items[cl];
      for (const s of Object.values(F.sk)) drop(s.el);
      F.sk = {};
      const step = Math.min(40, (2 * Math.asin(Math.min(1, 30 / F.r2)) * 180) / Math.PI); // about a disc and a gap apart
      list.forEach((it, j) => {
        const at = pos(c.ang + (j - (list.length - 1) / 2) * step, F.r2);
        F.sk[it.id] = Object.assign(at, { it, el: disc(`fi sk${it.why ? ' off' : ''}`, skIco(it.id), '', at, c) });
      });
      void F.el.offsetWidth;
      for (const s of Object.values(F.sk)) s.el.classList.add('in');
    }
    // the finger moved: the class or skill nearest to it is pointed at
    function follow(gs) {
      if (!F || F.id !== gs.id) return;
      const st = $('.stage').getBoundingClientRect(), a = F.aim;
      const x = gs.x - st.left - F.x, y = gs.y - st.top - F.y;
      const near = (all, r) => { let best = null, bd = r; for (const [k, s] of Object.entries(all)) { const d = Math.hypot(x - s.dx, y - s.dy); if (d < bd) { bd = d; best = k; } } return best; };
      const item = near(F.sk, 30), cl = item ? null : near(F.cls, 34);
      let what = null;
      if (cl && cl !== a.cls) { a.cls = cl; showSkills(cl); what = 'cls'; }
      if (item !== a.item) { a.item = item; if (item) what = what || 'item'; }
      for (const [k, c] of Object.entries(F.cls)) c.el.classList.toggle('hot', k === a.cls);
      for (const [k, s] of Object.entries(F.sk)) s.el.classList.toggle('hot', k === a.item);
      caption();
      bus.emit('fan:aim', { cls: a.cls, item: a.item, what });
    }
    // the skill pointed at, in words: what it does here, or why it cannot; its cost and the recharge
    function caption() {
      const sim = state.sim, a = F.aim, s = a.item && F.sk[a.item];
      let html = '';
      if (s) {
        const { id, o, why } = s.it, c = sim.clusterFor(sim.nodes[F.id]);
        const t = id === 'lieLow' ? { title: WG.SKILLS.lieLow.name, sub: why || `${T.lieLowDays} d` } : why || !o ? { title: WG.SKILLS[id].name, sub: why } : sim.describe(o);
        const plus = id === 'mutate' ? '+' : '';
        const cost = !why && o && o.cost && c ? `<span class="fc-cost">${boltIco()}${o.cost}${plus} <small>recharge ${esc(days(o.cost, sim.pool(c)))}${plus}</small></span>` : '';
        html = `<b>${esc(t.title)}</b>${t.sub ? `<small>${esc(t.sub)}</small>` : ''}${cost}`;
      } else if (a.cls) html = `<b>${esc(WG.SKILL_CLASSES[a.cls].name)}</b>`;
      F.cap.classList.toggle('off', !!(s && s.it.why));
      if (F.cap.dataset.k !== html) { F.cap.dataset.k = html; F.cap.innerHTML = html; }
      F.cap.hidden = !html;
    }
    function close() {
      const gm = $('#game');
      if (gm) gm.classList.remove('holdview');
      if (!F) return;
      const el = F.el;
      for (const x of el.querySelectorAll('.fi:not(.out)')) drop(x);
      setTimeout(() => el.remove(), 240);
      F.cap.remove();
      F = null;
    }

    bus.on('fan:open', ({ id }) => open(id));
    bus.on('fan:close', close);
    bus.on('gesture:heldMove', ({ gs }) => follow(gs));
    return { dispose: close };
  });
})();
