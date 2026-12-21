/* User input: what the hardware says, in the map's terms, and nothing else. A pointer that goes down on a
 * machine is followed until it lifts; each event becomes
 *   { type: 'down' | 'move' | 'up' | 'cancel', pid, x, y, node }   (x, y: client pixels; node: the machine
 *                                                                   under it: the one hit on down, the nearest
 *                                                                   within reach after that)
 * and a direct activation (Enter or Space on a machine or a prompt bubble, a click on a bubble) becomes
 *   { type: 'activate', node }.
 * All of it goes to one sink (the gesture machine, as screen.ts wires it). The browser's own long-press menu
 * stays out of the way. */
import type { NodeId, Parts } from '../types.ts';
import type { MapView } from './map.ts';

/** An input event, in the map's terms. */
export type InputSignal =
  | { type: 'down'; pid: number; x: number; y: number; node: NodeId }
  | { type: 'move' | 'up' | 'cancel'; pid: number; x: number; y: number; node: NodeId | null }
  | { type: 'activate'; node: NodeId };
export type InputSink = (ev: InputSignal) => void;

export class Input {
  static readonly key = 'input';
  static readonly needs = ['map'] as const;

  readonly map: MapView;

  constructor({ map }: Pick<Parts, 'map'>) {
    this.map = map;
  }

  /** follows the pointer, the keys and the clicks on wrap into sink; returns the way to stop */
  attach(wrap: HTMLElement, sink: InputSink): () => void {
    const a = new Attachment(this.map, wrap, sink);
    return () => a.detach();
  }
}

/** the element a DOM event happened on */
const targetOf = (e: Event) => e.target as Element;
/** the closest element (the target or above) with data attributes */
const closest = (e: Event, sel: string) => targetOf(e).closest<HTMLElement | SVGElement>(sel);

/* One attachment: its listeners on wrap (and, while a pointer is followed, on the window). */
class Attachment {
  readonly map: MapView;
  readonly wrap: HTMLElement;
  readonly sink: InputSink;
  /** the pointer followed until it lifts */
  pid: number | null;
  readonly down: (e: PointerEvent) => void;
  readonly move: (e: PointerEvent) => void;
  readonly up: (e: PointerEvent) => void;
  readonly cancel: (e: PointerEvent) => void;
  readonly key: (e: KeyboardEvent) => void;
  readonly click: (e: MouseEvent) => void;
  readonly menu: (e: MouseEvent) => void;

  constructor(map: MapView, wrap: HTMLElement, sink: InputSink) {
    this.map = map;
    this.wrap = wrap;
    this.sink = sink;
    this.pid = null;
    // the listeners
    this.down = (e) => this.press(e);
    this.move = (e) => { if (e.pointerId === this.pid) sink(this.at('move', e)); };
    this.up = (e) => this.lift('up', e);
    this.cancel = (e) => this.lift('cancel', e);
    this.key = (e) => this.activate(e);
    this.click = (e) => { const b = closest(e, '[data-bubble]'); if (b) sink({ type: 'activate', node: b.dataset.bubble! }); };
    this.menu = (e) => { if (targetOf(e).closest('[data-node]')) e.preventDefault(); }; // a long press is a hold here
    wrap.addEventListener('pointerdown', this.down);
    wrap.addEventListener('keydown', this.key);
    wrap.addEventListener('click', this.click);
    wrap.addEventListener('contextmenu', this.menu);
  }

  at(type: 'move' | 'up' | 'cancel', e: PointerEvent): InputSignal { return { type, pid: e.pointerId, x: e.clientX, y: e.clientY, node: this.map.nodeAt(e.clientX, e.clientY) }; }

  press(e: PointerEvent): void {
    if (this.pid !== null || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const g = closest(e, '[data-node]');
    if (!g) return;
    this.pid = e.pointerId;
    window.addEventListener('pointermove', this.move);
    window.addEventListener('pointerup', this.up);
    window.addEventListener('pointercancel', this.cancel);
    this.sink({ type: 'down', pid: this.pid, x: e.clientX, y: e.clientY, node: g.dataset.node! });
  }

  lift(type: 'up' | 'cancel', e: PointerEvent): void {
    if (e.pointerId !== this.pid) return;
    this.pid = null;
    this.stop();
    this.sink(this.at(type, e));
  }

  stop(): void {
    window.removeEventListener('pointermove', this.move);
    window.removeEventListener('pointerup', this.up);
    window.removeEventListener('pointercancel', this.cancel);
  }

  activate(e: KeyboardEvent): void {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const t = closest(e, '[data-bubble], [data-node]');
    if (!t) return;
    e.preventDefault();
    this.sink({ type: 'activate', node: (t.dataset.bubble || t.dataset.node)! });
  }

  detach(): void {
    this.stop();
    this.wrap.removeEventListener('pointerdown', this.down);
    this.wrap.removeEventListener('keydown', this.key);
    this.wrap.removeEventListener('click', this.click);
    this.wrap.removeEventListener('contextmenu', this.menu);
  }
}
