/* The skill fan, a view (config.hold = 'fan'): a held copy's skills, by class, fanned out around it while the
 * rest of the map darkens. It opens and closes when the controls say so (fan:open, fan:close), follows the
 * finger (gesture:heldMove) and says what the finger points at (fan:aim { cls, item, what }: what is 'cls' or
 * 'item' when that just changed). What a release does is the controls' business. */
import { $, days } from '../kit.ts';
import { h, fill } from '../dom.ts';
import { clsIco, skIcon, boltIco } from '../icons.ts';
import { TUN, SKILLS, SKILL_CLASSES } from '../data.ts';
import type { SkillClass } from '../data.ts';
import type { GestureState, NodeId, Parts } from '../types.ts';
import type { GameState } from './state.ts';
import type { Bus } from './core/bus.ts';
import type { MapView } from './map.ts';
import type { Skills, SkillItem } from './skills.ts';

/** A skill as the fan shows it (skills.items): its option, or why it cannot run here */
export type FanItem = SkillItem;
/** A point of the fan, from the copy (stage pixels) */
export interface Spot { dx: number; dy: number }
/**
 * The open fan: the copy and its skills by class, where it is on the stage (x, y in a stage of W × H), the radii of
 * the classes' ring and the skills' ring, the discs shown (classes, and the skills of the class pointed at), the
 * fan's element, the caption, and what the finger points at.
 */
export interface OpenFan {
  id: NodeId; items: Record<string, FanItem[]>; x: number; y: number; W: number; H: number; r1: number; r2: number;
  cls: Record<string, Spot & { ang: number; el: HTMLElement }>; sk: Record<string, Spot & { it: FanItem; el: HTMLElement }>;
  el: HTMLElement; cap: HTMLElement; aim: { cls: string | null; item: string | null };
}

const CLS_SHORT: Record<string, string> = { attack: 'Attack', stealth: 'Stealth', recon: 'Recon', coord: 'Coordination' };

export class Fan {
  static readonly key = 'fan';
  static readonly needs = ['state', 'bus', 'map', 'skills'] as const;

  readonly state: GameState;
  readonly bus: Bus;
  readonly map: MapView;
  readonly skills: Skills;
  /** the open fan (null: closed) */
  F: OpenFan | null = null;

  constructor({ state, bus, map, skills }: Pick<Parts, 'state' | 'bus' | 'map' | 'skills'>) {
    this.state = state;
    this.bus = bus;
    this.map = map;
    this.skills = skills;
    bus.on('fan:open', ({ id }) => this.open(id));
    bus.on('fan:close', () => this.close());
    bus.on('gesture:heldMove', ({ gs }) => this.follow(gs));
  }

  // a point of the fan, kept on the stage
  pos(deg: number, r: number): Spot {
    const F = this.F!;
    const a = (deg * Math.PI) / 180, M = 30;
    const x = Math.max(M, Math.min(F.W - M, F.x + r * Math.cos(a))), y = Math.max(M, Math.min(F.H - M, F.y + r * Math.sin(a)));
    return { dx: x - F.x, dy: y - F.y };
  }
  disc(cls: string, ico: Node, label: string, p: Spot, from: Spot): HTMLElement {
    const el = h('div', { class: cls, style: `--x:${p.dx.toFixed(1)}px;--y:${p.dy.toFixed(1)}px;--fx:${from.dx.toFixed(1)}px;--fy:${from.dy.toFixed(1)}px` },
      h('span', { class: 'disc' }, ico), label && h('span', { class: 'lbl' }, label));
    this.F!.el.appendChild(el);
    return el;
  }
  drop(el: Element): void { el.classList.remove('in'); el.classList.add('out'); setTimeout(() => el.remove(), 220); }

  open(id: NodeId): void {
    const { map } = this;
    const all = this.skills.items(id), classes = this.skills.CLASSES.filter((cl) => all[cl].length);
    if (!classes.length) return;
    this.close();
    const stage = $('.stage'), W = stage.clientWidth, H = stage.clientHeight;
    const gn = map.byId(id)!, p = map.stagePt(gn.x, gn.y);
    const r1 = map.ringR(gn) * p.k + 46, r2 = r1 + 62;
    // above the copy; below, right or left of it when there is no room up there
    const room: Record<number, number> = { '-90': p.y, 90: H - p.y, 0: W - p.x, 180: p.x }, dirs = [-90, 90, 0, 180];
    const dir = dirs.find((d) => room[d] >= r2 + 30) ?? dirs.slice().sort((x, y) => room[y] - room[x])[0];
    const F: OpenFan = (this.F = { id, items: all, x: p.x, y: p.y, W, H, r1, r2, cls: {}, sk: {}, el: document.createElement('div'), cap: document.createElement('div'), aim: { cls: null, item: null } });
    $('#game').classList.add('holdview');
    F.el.className = 'fan';
    F.el.style.left = p.x.toFixed(1) + 'px'; F.el.style.top = p.y.toFixed(1) + 'px';
    const step = (2 * Math.asin(Math.min(1, 38 / r1)) * 180) / Math.PI; // the discs and their labels side by side
    classes.forEach((cl, i) => {
      const ang = dir + (i - (classes.length - 1) / 2) * step, at = this.pos(ang, r1);
      const el = this.disc(`fi cls${all[cl].some((x) => !x.why) ? ' ready' : ''}`, clsIco(cl), CLS_SHORT[cl], at, { dx: 0, dy: 0 });
      F.cls[cl] = Object.assign(at, { ang, el });
    });
    stage.appendChild(F.el);
    const top = dir === 90 ? p.y - 30 : p.y - r2 - 30; // the caption goes where the fan is not
    F.cap.className = 'fan-cap' + (top < 84 ? ' low' : '');
    F.cap.hidden = true;
    stage.appendChild(F.cap);
    void F.el.offsetWidth;
    for (const c of Object.values(F.cls)) c.el.classList.add('in');
    this.bus.emit('fan:opened', { id });
  }
  showSkills(cl: string): void {
    const F = this.F!;
    const c = F.cls[cl], list = F.items[cl];
    for (const s of Object.values(F.sk)) this.drop(s.el);
    F.sk = {};
    const step = Math.min(40, (2 * Math.asin(Math.min(1, 30 / F.r2)) * 180) / Math.PI); // about a disc and a gap apart
    list.forEach((it, j) => {
      const at = this.pos(c.ang + (j - (list.length - 1) / 2) * step, F.r2);
      F.sk[it.id] = Object.assign(at, { it, el: this.disc(`fi sk${it.why ? ' off' : ''}`, skIcon(it.id), '', at, c) });
    });
    void F.el.offsetWidth;
    for (const s of Object.values(F.sk)) s.el.classList.add('in');
  }
  // the finger moved: the class or skill nearest to it is pointed at
  follow(gs: GestureState): void {
    const { F } = this;
    if (!F || F.id !== gs.id) return;
    const st = $('.stage').getBoundingClientRect(), a = F.aim;
    const x = gs.x - st.left - F.x, y = gs.y - st.top - F.y;
    const near = (all: Record<string, Spot>, r: number) => { let best: string | null = null, bd = r; for (const [k, s] of Object.entries(all)) { const d = Math.hypot(x - s.dx, y - s.dy); if (d < bd) { bd = d; best = k; } } return best; };
    const item = near(F.sk, 30), cl = item ? null : near(F.cls, 34);
    let what: string | null = null;
    if (cl && cl !== a.cls) { a.cls = cl; this.showSkills(cl); what = 'cls'; }
    if (item !== a.item) { a.item = item; if (item) what = what || 'item'; }
    for (const [k, c] of Object.entries(F.cls)) c.el.classList.toggle('hot', k === a.cls);
    for (const [k, s] of Object.entries(F.sk)) s.el.classList.toggle('hot', k === a.item);
    this.caption();
    this.bus.emit('fan:aim', { cls: a.cls, item: a.item, what });
  }
  // the skill pointed at, in words: what it does here, or why it cannot; its cost and the recharge
  caption(): void {
    const F = this.F!;
    const sim = this.state.sim, a = F.aim, s = a.item && F.sk[a.item];
    let title = '', sub: string | null | undefined = null, cost = 0, recharge = '', plus = '';
    if (s) {
      const { id, o, why } = s.it, c = sim.clusterFor(sim.nodes[F.id]);
      const t = id === 'lieLow' ? { title: SKILLS.lieLow.name, sub: why || `${TUN.lieLowDays} d` } : why || !o ? { title: SKILLS[id].name, sub: why } : sim.describe(o);
      title = t.title;
      sub = t.sub;
      plus = id === 'mutate' ? '+' : '';
      if (!why && o && o.cost && c) { cost = o.cost; recharge = days(o.cost, sim.pool(c)); }
    } else if (a.cls) title = SKILL_CLASSES[a.cls as SkillClass].name;
    F.cap.classList.toggle('off', !!(s && s.it.why));
    const key = JSON.stringify([title, sub, cost, recharge, plus]);
    if (F.cap.dataset.k !== key) {
      F.cap.dataset.k = key;
      fill(F.cap, title && h('b', null, title), sub && h('small', null, sub),
        cost > 0 && h('span', { class: 'fc-cost' }, boltIco(), `${cost}${plus} `, h('small', null, `recharge ${recharge}${plus}`)));
    }
    F.cap.hidden = !title;
  }
  close(): void {
    const gm = $('#game');
    if (gm) gm.classList.remove('holdview');
    if (!this.F) return;
    const el = this.F.el;
    for (const x of el.querySelectorAll('.fi:not(.out)')) this.drop(x);
    setTimeout(() => el.remove(), 240);
    this.F.cap.remove();
    this.F = null;
  }

  dispose(): void { this.close(); }
}
