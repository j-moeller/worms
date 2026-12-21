/* Board traffic: packets between copies that share compute. Every copy in a board network talks to its board,
 * boards talk to each other; the more compute a copy (or a network) brings in, the busier its line. Once the
 * firewall is strict, traffic that would cross segments stops at the router with a blue flash. Lines in use are
 * tinted (lit(a, b); also the only cue when motion is reduced). Stepped with the frame while the game runs. A new
 * layout drops the packets on the old one. */
import { $, reduceMotion } from '../kit.ts';
import { SVGNS } from '../dom.ts';
import { shapeOf } from '../graph.ts';
import type { NodeId, Parts } from '../types.ts';
import type { GameState } from './state.ts';
import type { MapView } from './map.ts';

/** A line in use (sim.commLinks()): a copy to its board, or board to board; cu: the compute behind it; blocked:
 * the firewall stops it */
export interface CommLink { a: NodeId; b: NodeId; cu: number; board?: boolean; blocked?: boolean }
/** A packet on its way: its dot, the points it passes, the distance to each of them, how far it has come */
export interface Packet { el: SVGCircleElement; pts: number[][]; cum: number[]; d: number; blocked: boolean }

export class Traffic {
  static readonly key = 'traffic';
  static readonly needs = ['state', 'bus', 'map'] as const;
  static readonly PACKET_SPEED = 150; // graph units per second
  static readonly MAX_PACKETS = 160;

  readonly state: GameState;
  readonly map: MapView;
  packets: Packet[] = [];
  /** the links in use, as 'a|b' (a < b) */
  edges: Set<string> = new Set();
  /** per line, the packets it owes (one is sent each time this passes 1) */
  acc: Record<string, number> = {};

  constructor({ state, bus, map }: Pick<Parts, 'state' | 'bus' | 'map'>) {
    this.state = state;
    this.map = map;
    bus.on('map:mounted', () => { this.packets = []; });
  }

  spawnPacket(l: CommLink): void {
    const { map } = this;
    if (this.packets.length >= Traffic.MAX_PACKETS) return;
    const flip = !l.blocked && Math.random() < 0.5;
    const ids = map.path(flip ? l.b : l.a, flip ? l.a : l.b);
    if (!ids || ids.length < 2) return;
    let pts = ids.map((id) => [map.graph!.byId[id].x, map.graph!.byId[id].y]);
    if (l.blocked) { // stops at the first router on the way: that is where the firewall sits
      let k = ids.findIndex((id, i) => i > 0 && map.graph!.byId[id].isRouter);
      if (k < 0) k = Math.max(1, Math.floor(ids.length / 2));
      pts = pts.slice(0, k + 1);
      const [x1, y1] = pts[k - 1], [x2, y2] = pts[k], len = Math.hypot(x2 - x1, y2 - y1), cut = Math.min(len * 0.5, shapeOf(map.graph!.byId[ids[k]].icon).r + 8);
      pts[k] = [x2 - ((x2 - x1) * cut) / len, y2 - ((y2 - y1) * cut) / len];
    }
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const el = document.createElementNS(SVGNS, 'circle');
    el.setAttribute('class', 'pkt' + (l.blocked ? ' blk' : l.board ? ' brd' : ''));
    el.setAttribute('r', String(l.board ? 3.8 : 3));
    el.setAttribute('cx', String(pts[0][0])); el.setAttribute('cy', String(pts[0][1]));
    $('#comm').appendChild(el);
    this.packets.push({ el, pts, cum, d: 0, blocked: !!l.blocked });
  }

  /** a frame: dt in seconds */
  tick(dt: number): void {
    const { state, map, acc } = this;
    const layer = $('#comm');
    if (!layer || !state.isAI || !map.graph) return;
    const links: CommLink[] = state.sim.commLinks();
    // lines in use: tinted in the compute colour (also the only cue when motion is reduced)
    this.edges = new Set();
    for (const l of links) {
      if (l.blocked) continue;
      const ids = map.path(l.a, l.b) || [];
      for (let i = 1; i < ids.length; i++) this.edges.add(ids[i - 1] < ids[i] ? ids[i - 1] + '|' + ids[i] : ids[i] + '|' + ids[i - 1]);
    }
    if (!reduceMotion) {
      const live = new Set<string>();
      for (const l of links) {
        const key = l.a + '>' + l.b + (l.blocked ? '!' : '');
        live.add(key);
        // packets per second: grows with the compute behind the line
        const rate = l.blocked ? 0.25 + 0.03 * l.cu : Math.min(3.5, 0.15 + (l.board ? 0.03 : 0.09) * l.cu);
        acc[key] = (acc[key] === undefined ? Math.random() : acc[key]) + dt * rate;
        while (acc[key] >= 1) { acc[key] -= 1; this.spawnPacket(l); }
      }
      for (const k of Object.keys(acc)) if (!live.has(k)) delete acc[k];
    }
    this.packets = this.packets.filter((p) => {
      p.d += Traffic.PACKET_SPEED * dt;
      const total = p.cum[p.cum.length - 1];
      if (p.d >= total) {
        if (p.blocked) this.blockFlash(p.pts[p.pts.length - 1]);
        p.el.remove();
        return false;
      }
      let i = 1;
      while (p.cum[i] < p.d) i++;
      const f = (p.d - p.cum[i - 1]) / (p.cum[i] - p.cum[i - 1] || 1);
      p.el.setAttribute('cx', (p.pts[i - 1][0] + (p.pts[i][0] - p.pts[i - 1][0]) * f).toFixed(1));
      p.el.setAttribute('cy', (p.pts[i - 1][1] + (p.pts[i][1] - p.pts[i - 1][1]) * f).toFixed(1));
      return true;
    });
  }

  /** [x, y]: where the packet stopped */
  blockFlash([x, y]: number[]): void {
    const el = document.createElementNS(SVGNS, 'circle');
    el.setAttribute('class', 'blockflash');
    el.setAttribute('cx', x.toFixed(1)); el.setAttribute('cy', y.toFixed(1)); el.setAttribute('r', '4');
    $('#comm').appendChild(el);
    setTimeout(() => el.remove(), 600);
  }

  // is the link between two neighbouring machines in use?
  lit(a: NodeId, b: NodeId): boolean { return this.edges.has(a < b ? a + '|' + b : b + '|' + a); }
}
