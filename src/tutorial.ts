/* Tutorial: a staged first level that introduces the game one step at a time.
 * No simulation runs here: every step is scripted and waits for the player.
 * Tutorial shows the screen; a TutorialStage is one run of it: the stage (timing, camera, coordinates, effects,
 * bubbles and buttons) and the script played on it. Uses graph.ts (machine shapes), the INFECT widget (charge,
 * from charge.ts) and the Ui (screens, ui.show). */
import { shapeOf, type Shape } from './graph.ts';
import { esc, svgEl, setA, pulse, swallowClick, buzz, reduceMotion, SPRING, easeOut, easeIn, easeGentle, easeInOut, easeBack, type Ease } from './kit.ts';
import type { Charge, Provided } from './types.ts';

interface NetNode { id: string; icon: string; x: number; y: number }
/** a machine on the stage, with its element and shape */
type TutNode = NetNode & { el: SVGGElement; sh: Shape };
/** the camera: the svg viewBox */
interface Cam { x: number; y: number; w: number; h: number }
/** where a bubble points, px in the tutorial's box (below: under the machine) */
interface Anchor { x: number; y: number; below?: number }
type BubbleText = (string | { em?: string; icon?: string })[];
/** text that shows itself; finish shows it all */
interface Typing { active: () => boolean; finish: () => void }
/** the INFECT glow, dropped on its machine */
type Glow = Awaited<ReturnType<Charge['drag']>>;
/** hit: set as it is made (action); drop: set by action's setup, where the button is aimed (aimAt) */
type ActionButton = HTMLButtonElement & { hit: Promise<void>; drop?: Promise<Glow> };
/** a swipe's glow, on its target once the swipe is done: fade() takes it away */
interface SwipeGlow { fade(): Promise<void> }
/** the way a swipe goes (TutorialStage.guide): show(false) hides it while the player swipes */
interface Guide { show(on: boolean): void; remove(): void }
/** a wait a tap outside the bubble can cut short */
interface Waiting { r: () => void; timer?: number }
/** a tween a tap outside the bubble can make jump to its end */
interface Running { done: boolean; end?: () => void }

const HOLE = 'var(--hole0, #FF9F45)'; // the first hole colour on the map (a style can swap it)
const ARC_GAP = 7;
// the network: the first laptop, then what reconnaissance finds
const NET: NetNode[] = [
  { id: 'lap-01', icon: 'laptop', x: 300, y: 300 },
  { id: 'rt-01', icon: 'router', x: 525, y: 272 },
  { id: 'srv-01', icon: 'server1', x: 735, y: 168 },
  { id: 'lap-02', icon: 'laptop', x: 728, y: 392 },
];
const LINKS = [['lap-01', 'rt-01'], ['rt-01', 'srv-01'], ['rt-01', 'lap-02']];
const FULL: Cam = { x: 0, y: 0, w: 1000, h: 560 };
const CLOSE_UP: Cam = { x: 300 - 360, y: 300 - 201.6, w: 720, h: 403.2 }; // the first laptop, zoomed in

const WELCOME = [
  'Security means knowing what an attacker is capable of. You can only defend against what you understand.',
  'Here you learn about network security: what a company network is made of, and how an attack moves through it.',
  'To do that, you will play computer worms. And something new: how AI can become a new kind of threat.',
  'But first, let’s start off easy.',
];

const ICO = {
  exit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 4H5v16h5M14 8l4 4-4 4M18 12H9"/></svg>',
  next: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  infect: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="3.2" fill="currentColor"/><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4M5.3 5.3l2.8 2.8M15.9 15.9l2.8 2.8M18.7 5.3l-2.8 2.8M8.1 15.9l-2.8 2.8"/></svg>',
  radar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><path d="M12 12l6.4-6.4"/></svg>',
  scan: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M20 20l-4.8-4.8"/><circle cx="10.5" cy="10.5" r="2.2" fill="currentColor"/></svg>',
  bolt: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M13 2L4 14h7l-1 8 9-12h-7z"/></svg>',
};

// what ends a run: once the player has left, whatever the script waits on next throws it
const CANCEL = Symbol('cancel');
const quiet = (p: Promise<unknown>) => p.catch((e: unknown) => { if (e !== CANCEL) throw e; }); // effects may outlive the screen

function shapeIcon(icon: string) {
  const sh = shapeOf(icon), r = sh.r + 1;
  return `<svg class="shape-ico" viewBox="${-r} ${-r} ${2 * r} ${2 * r}" aria-hidden="true"><g transform="scale(${sh.scale})"><path class="b" d="${sh.sil}"/><path class="o" d="${sh.line}"/><path class="dt" d="${sh.detail}"/></g></svg>`;
}
// bubble text: plain strings, {em: '…'} for a highlighted word, {icon: key} for a machine icon
const em = (t: string) => ({ em: t });
const icon = (k: string) => ({ icon: k });

function nodeSvg(n: NetNode) {
  const sh = shapeOf(n.icon), R = sh.r + ARC_GAP;
  return `<g class="nd clean" data-tn="${n.id}" transform="translate(${n.x} ${n.y})" opacity="0">
      <g class="tin">
        <circle class="fog-ring" r="15"/><text class="unknown-mark" y="5">?</text>
        <g class="icon" transform="scale(${sh.scale})">
          <path class="body" d="${sh.sil}"/>
          <rect class="fill" clip-path="url(#tclip-${n.icon})" x="${-sh.ext}" y="${sh.bottom}" width="${2 * sh.ext}" height="0"/>
          <path class="outline" d="${sh.line}"/>
          <path class="detail" d="${sh.detail}"/>
        </g>
        <g class="cves"></g>
      </g>
      <text class="nlabel" y="${(R + 18).toFixed(1)}" text-anchor="middle">${esc(n.id)}</text>
      <circle class="hit" r="${(R + 6).toFixed(1)}"/>
    </g>`;
}

// where a machine's hole sits: on its ring, lower right
function holeAt(n: TutNode) {
  const R = n.sh.r + ARC_GAP, a = (14 * Math.PI) / 180;
  return { x: n.x + R * Math.cos(a), y: n.y + R * Math.sin(a), dx: R * Math.cos(a), dy: R * Math.sin(a) };
}

export class Tutorial {
  readonly ui: Provided['ui'];
  readonly charge: Charge;

  constructor({ ui, charge }: Pick<Provided, 'ui' | 'charge'>) {
    this.ui = ui;
    this.charge = charge;
  }

  /**
   * Shows the tutorial and plays it from the first step. The run ends when its screen goes (the exit button opens
   * the start screen; any other screen shown does the same): what is still playing stops at its next step.
   */
  start() {
    const icons = [...new Set(NET.map((n) => n.icon))];
    this.ui.show(`
      <div class="tut" id="tut">
        <svg class="tut-map" id="tut-map" viewBox="${FULL.x} ${FULL.y} ${FULL.w} ${FULL.h}" preserveAspectRatio="xMidYMid meet" aria-label="Network">
          <defs>${icons.map((k) => `<clipPath id="tclip-${k}"><path d="${shapeOf(k).sil}"/></clipPath>`).join('')}<radialGradient id="tglowG"><stop offset="0" style="stop-color:var(--cap-light);stop-opacity:.9"/><stop offset=".5" style="stop-color:var(--cap);stop-opacity:.42"/><stop offset="1" style="stop-color:var(--cap);stop-opacity:0"/></radialGradient></defs>
          <g class="edges">${LINKS.map(([a, b]) => { const p = NET.find((n) => n.id === a)!, q = NET.find((n) => n.id === b)!; return `<line class="edge fog" data-tl="${a}|${b}" x1="${p.x}" y1="${p.y}" x2="${q.x}" y2="${q.y}" opacity="0"/>`; }).join('')}</g>
          <g class="tgest"></g>
          <g class="nodes">${NET.map(nodeSvg).join('')}</g>
          <g class="tfx"></g>
        </svg>
        <div class="tut-ui" id="tut-ui">
          <button class="icon-btn tut-exit" id="tut-exit" aria-label="Leave tutorial">${ICO.exit}</button>
          <i class="tsafe" aria-hidden="true"></i>
        </div>
      </div>`, () => {
      const stage = new TutorialStage({ charge: this.charge });
      const onResize = () => stage.relayout();
      window.addEventListener('resize', onResize);
      document.getElementById('tut-exit')!.onclick = () => this.ui.startScreen();
      void stage.script().catch((e: unknown) => { if (e !== CANCEL) throw e; });
      return () => { stage.alive = false; window.removeEventListener('resize', onResize); };
    });
  }
}

/* everything a step needs: timing, camera, coordinates, effects, bubbles and buttons; then the script, played on it.
 * One stage per run, made once the tutorial's screen is in place. When the screen goes, alive turns false: the
 * next wait or tween throws CANCEL, which ends the run. */
class TutorialStage {
  readonly charge: Charge;
  alive: boolean;
  readonly root: HTMLElement;
  readonly svg: SVGSVGElement;
  /** the layer over the map: bubbles, buttons and bars */
  readonly ui: HTMLElement;
  /** the effects on the map */
  readonly fx: SVGGElement;
  /** a swipe's glow and guide line, under the machines (as the game's gesture layer) */
  readonly gest: SVGGElement;
  cam: Cam;
  /** what places itself again after a new layout (the bubbles) */
  readonly placed: Set<() => void>;
  /** the machines, by id */
  readonly node: Record<string, TutNode>;
  readonly waits: Set<Waiting>;
  readonly tweens: Set<Running>;
  /** the text still typing (a bubble, the welcome card) */
  typing: Typing | null;
  /** the Next button a tap outside the bubble presses */
  pendingNext: HTMLElement | null;
  readonly probe: Element;

  constructor({ charge }: Pick<Provided, 'charge'>) {
    this.charge = charge;
    this.alive = true;
    this.root = document.getElementById('tut')!;
    this.svg = document.getElementById('tut-map') as Element as SVGSVGElement;
    this.ui = document.getElementById('tut-ui')!;
    this.fx = this.svg.querySelector<SVGGElement>('.tfx')!;
    this.gest = this.svg.querySelector<SVGGElement>('.tgest')!;
    this.cam = Object.assign({}, CLOSE_UP);
    this.placed = new Set();
    this.node = {};
    for (const n of NET) this.node[n.id] = Object.assign({ el: this.svg.querySelector<SVGGElement>(`[data-tn="${n.id}"]`)!, sh: shapeOf(n.icon) }, n);

    // waits and tweens a tap outside the bubble can cut short (ambient ones, like compute, keep going)
    this.waits = new Set();
    this.tweens = new Set();

    this.typing = null;
    this.pendingNext = null;
    this.root.addEventListener('click', (e) => {
      // the bubble, the welcome card, buttons and the machine to pick keep their own meaning
      if (!this.alive || (e.target as Element).closest('.tbub, .tcard, button, .nd.aim, .tut-vulns.tap')) return;
      this.skip();
    });

    // the phone's notch and rounded corners (viewport-fit=cover)
    this.probe = this.ui.querySelector('.tsafe')!;
    this.setCam(this.cam);
  }

  /* ---------- timing ---------- */

  // after every wait: the player may have left meanwhile
  // eslint-disable-next-line @typescript-eslint/only-throw-error -- CANCEL is a sentinel, not an error: it ends the run
  check() { if (!this.alive) throw CANCEL; }
  /** resolves after ms; a tap outside the bubble cuts it short (an ambient one keeps going) */
  wait(ms: number, { ambient = false }: { ambient?: boolean } = {}): Promise<void> {
    return new Promise<void>((r) => {
      const w: Waiting = { r };
      w.timer = setTimeout(() => { this.waits.delete(w); r(); }, reduceMotion ? Math.min(ms, 40) : ms);
      if (!ambient) this.waits.add(w);
    }).then(() => this.check());
  }
  /** fn(eased progress 0..1) every frame for ms; a tap outside the bubble makes it jump to its end (not an ambient one) */
  tween(ms: number, fn: (t: number) => void, e: Ease = easeOut, { ambient = false }: { ambient?: boolean } = {}): Promise<void> {
    return new Promise<void>((res) => {
      if (reduceMotion || ms <= 0) { fn(1); res(); return; }
      const tw: Running = { done: false };
      const stop = () => { tw.done = true; this.tweens.delete(tw); res(); };
      tw.end = () => { if (!tw.done) { fn(e(1)); stop(); } };
      if (!ambient) this.tweens.add(tw);
      const t0 = performance.now();
      const tick = (now: number) => {
        if (tw.done) return;
        if (!this.alive) { stop(); return; }
        const t = Math.max(0, Math.min(1, (now - t0) / ms)); // a frame can start just before t0
        fn(e(t));
        if (t < 1) requestAnimationFrame(tick); else stop();
      };
      requestAnimationFrame(tick);
    }).then(() => this.check());
  }
  clicked(el: Element): Promise<void> { return new Promise<void>((res) => { el.addEventListener('click', () => res(), { once: true }); }).then(() => this.check()); }
  // a Next button a tap outside the bubble presses
  awaitNext(btn: HTMLElement) { this.pendingNext = btn; return this.clicked(btn).finally(() => { if (this.pendingNext === btn) this.pendingNext = null; }); }

  /* a tap outside the bubble: text still typing → show it all; text done → Next;
   * otherwise the waiting animation starts now and running ones jump to their end */
  skip() {
    if (this.typing && this.typing.active()) { this.typing.finish(); return; }
    if (this.pendingNext && this.pendingNext.isConnected) { this.pendingNext.click(); return; }
    for (const tw of [...this.tweens]) tw.end!();
    if (this.root.getAnimations) {
      for (const a of this.root.getAnimations({ subtree: true })) {
        const effect = a.effect as KeyframeEffect;
        if (a.playState === 'finished' || !isFinite(effect.getComputedTiming().endTime as number)) continue;
        if (effect.target && effect.target.closest('.tamb')) continue; // compute keeps its own pace
        try { a.finish(); } catch (e) { /* not finishable */ }
      }
    }
    for (const w of [...this.waits]) { clearTimeout(w.timer); this.waits.delete(w); w.r(); }
  }

  /* ---------- camera and coordinates ---------- */

  // camera: the svg viewBox
  setCam(c: Cam) { this.cam = c; this.svg.setAttribute('viewBox', `${c.x.toFixed(2)} ${c.y.toFixed(2)} ${c.w.toFixed(2)} ${c.h.toFixed(2)}`); this.relayout(); }
  camTo(to: Cam, ms: number) { const from = Object.assign({}, this.cam); return this.tween(ms, (t) => this.setCam({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t, w: from.w + (to.w - from.w) * t, h: from.h + (to.h - from.h) * t }), easeInOut); }

  // map ↔ screen (relative to the tutorial's own box)
  toScreen(x: number, y: number) {
    const m = this.svg.getScreenCTM()!, r = this.root.getBoundingClientRect();
    return { x: m.a * x + m.c * y + m.e - r.left, y: m.b * x + m.d * y + m.f - r.top, k: m.a };
  }
  toMap(sx: number, sy: number) {
    const m = this.svg.getScreenCTM()!.inverse(), r = this.root.getBoundingClientRect();
    const cx = sx + r.left, cy = sy + r.top;
    return { x: m.a * cx + m.c * cy + m.e, y: m.b * cx + m.d * cy + m.f };
  }
  relayout() { for (const p of this.placed) p(); }

  // a node's inner group: offset and scale for drops, pops and flips
  pose(n: TutNode, { dx = 0, dy = 0, sx = 1, sy = 1 }: { dx?: number; dy?: number; sx?: number; sy?: number } = {}) { n.el.querySelector('.tin')!.setAttribute('transform', `translate(${dx.toFixed(2)} ${dy.toFixed(2)}) scale(${sx.toFixed(3)} ${sy.toFixed(3)})`); }
  // spotlight: the given machines stay bright, the rest of the map dims (null: all bright)
  spot(nodes: TutNode[] | null) {
    this.svg.classList.toggle('spot', !!nodes);
    for (const id in this.node) this.node[id].el.classList.toggle('focus', !!nodes && nodes.includes(this.node[id]));
  }
  fill(n: TutNode, f: number) {
    const rect = n.el.querySelector('.fill')!, sh = n.sh;
    const h = (sh.bottom - sh.top + 2) * f;
    rect.setAttribute('y', (sh.bottom + 1 - h).toFixed(1));
    rect.setAttribute('height', h.toFixed(1));
  }

  /* ---------- effects on the map ---------- */

  ring(x: number, y: number, r0: number, r1: number, cls: string, ms: number, w = 3, e: Ease = easeOut) {
    const c = svgEl('circle', { cx: x, cy: y, r: r0, class: 'tring ' + cls, 'stroke-width': w });
    this.fx.appendChild(c);
    return quiet(this.tween(ms, (t) => { c.setAttribute('r', (r0 + (r1 - r0) * t).toFixed(1)); c.setAttribute('stroke-width', (w * (1 - t) + 0.2).toFixed(2)); c.setAttribute('opacity', (1 - t).toFixed(3)); }, e)
      .finally(() => c.remove()));
  }
  burst(x: number, y: number, cls: string, count = 14) {
    const all: Promise<unknown>[] = [];
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.4, d = 40 + Math.random() * 46, r = 2 + Math.random() * 2.6;
      const p = svgEl('circle', { cx: x, cy: y, r, class: 'tspark ' + cls });
      this.fx.appendChild(p);
      all.push(quiet(this.tween(520 + Math.random() * 260, (t) => { p.setAttribute('cx', (x + Math.cos(a) * d * t).toFixed(1)); p.setAttribute('cy', (y + Math.sin(a) * d * t + 14 * t * t).toFixed(1)); p.setAttribute('opacity', (1 - t).toFixed(3)); }, easeOut).finally(() => p.remove())));
    }
    return Promise.all(all);
  }
  shake() { this.root.classList.remove('shake'); void this.root.offsetWidth; this.root.classList.add('shake'); }

  /* ---------- bubbles ---------- */

  /* speech bubble: anchored to a map point or an element; the text types itself */
  async say(anchor: () => Anchor, dir: 'up' | 'down', parts: BubbleText,
    { next = true, room = false, clear = null, align = 'center' }: { next?: boolean; room?: boolean | 'up'; clear?: TutNode | null; align?: 'center' | 'start' } = {}): Promise<Bubble> {
    const b = document.createElement('div');
    b.className = `tbub ${dir}`;
    b.setAttribute('role', 'status');
    const html = parts.map((p) => {
      if (typeof p === 'string') return [...p].map((ch) => `<span class="ch">${esc(ch)}</span>`).join('');
      if (p.em) return `<b class="tem">${[...p.em].map((ch) => `<span class="ch">${esc(ch)}</span>`).join('')}</b>`;
      return `<span class="ch tico">${shapeIcon(p.icon!)}</span>`;
    }).join('');
    b.innerHTML = `<p>${html}</p>${next ? `<button class="tbtn tnext">Next ${ICO.next}</button>` : ''}`;
    b.style.visibility = 'hidden';
    this.ui.appendChild(b);
    const where = () => {
      const a = anchor(), W = this.root.clientWidth, w = b.offsetWidth, h = b.offsetHeight, sf = this.safe();
      const left = Math.max(sf.l, Math.min(W - w - sf.r, align === 'start' ? a.x - 24 : a.x - w / 2));
      const lim = this.limits(left, w);
      const want = dir === 'up' ? a.y - h - 16 : a.y + 16;
      let d = dir, top = want;
      // no room above: go below the machine if that fits
      if (d === 'up' && top < lim.top && a.below != null && a.below + 16 + h <= lim.bottom) { d = 'down'; top = a.below + 16; }
      top = Math.max(lim.top, Math.min(lim.bottom - h, top));
      return { a, w, h, left, top, d, lim, want, loose: d === dir && Math.abs(top - want) > 6 };
    };
    const place = () => {
      const p = where();
      b.style.left = p.left + 'px';
      b.style.top = p.top + 'px';
      b.classList.toggle('up', p.d === 'up');
      b.classList.toggle('down', p.d === 'down');
      b.classList.toggle('loose', p.loose);
      b.style.setProperty('--tail', Math.max(22, Math.min(p.w - 22, p.a.x - p.left)) + 'px');
    };
    // above a machine: nudge the camera down first so the bubble fits above it
    // (room 'up': always above; room true: only when it fits neither above nor below)
    if (room && dir === 'up') {
      const p = where(), need = p.lim.top - p.want, H = this.root.clientHeight;
      const dy = Math.min(need, H - this.safe().b - p.a.below!);
      if (need > 0 && dy > 0 && (room === 'up' || p.d === 'up')) await this.camTo(Object.assign({}, this.cam, { y: this.cam.y - dy / this.toScreen(0, 0).k }), 420);
    }
    place();
    this.placed.add(place);
    b.style.visibility = '';
    if (clear) void quiet(this.keepClear(clear, b));
    b.animate([{ opacity: 0, transform: `translateY(${b.classList.contains('up') ? 14 : -14}px) scale(.7)` }, { opacity: 1, transform: 'none' }],
      { duration: reduceMotion ? 1 : 420, easing: SPRING });
    // type the text; a tap on the bubble (or outside it) shows it all at once
    const chars = [...b.querySelectorAll('.ch')];
    let i = 0;
    const all = () => { for (; i < chars.length; i++) chars[i].classList.add('on'); };
    const typing: Typing = { active: () => i < chars.length, finish: all };
    this.typing = typing;
    b.addEventListener('pointerdown', all);
    await this.wait(160);
    while (i < chars.length) {
      const k = reduceMotion ? chars.length : i + 2;
      for (; i < Math.min(k, chars.length); i++) chars[i].classList.add('on');
      if (i < chars.length) await this.wait(22);
    }
    if (this.typing === typing) this.typing = null;
    return new Bubble(this, b, place);
  }
  // move the camera so a machine (with its name) is not hidden by a bubble: below it if the
  // bubble sits higher than the machine, above it otherwise (layout box, not the entrance animation)
  keepClear(n: TutNode, el: HTMLElement) {
    const box = (m: TutNode) => { const p = this.toScreen(m.x, m.y), k = p.k; return { x: p.x, k, top: p.y - (m.sh.r + ARC_GAP + 4) * k, bottom: p.y + (m.sh.r + ARC_GAP + 26) * k, half: (m.sh.r + ARC_GAP + 34) * k }; };
    const q = box(n);
    const bt = el.offsetTop - 14, bb = el.offsetTop + el.offsetHeight + 14;
    if (q.x + q.half < el.offsetLeft || q.x - q.half > el.offsetLeft + el.offsetWidth || q.bottom < bt || q.top > bb) return Promise.resolve();
    // move it below or above the bubble, the shorter move first, if every machine on the map
    // stays on screen (top bar, action button); a lone machine moves to the roomier side anyway
    const shown = Object.values(this.node).filter((m) => m.el.getAttribute('opacity') === '1');
    const down = bb - q.top, up = bt - q.bottom; // + moves the machine down
    const fits = (dy: number) => shown.every((m) => { const b = box(m), lim = this.limits(b.x - b.half, 2 * b.half); return b.top + dy >= lim.top && b.bottom + dy <= lim.bottom; });
    let dy = [down, up].sort((a, b) => Math.abs(a) - Math.abs(b)).find(fits);
    if (dy === undefined && shown.length === 1) { const lim = this.limits(q.x - q.half, 2 * q.half); dy = lim.bottom - bb > bt - lim.top ? down : up; }
    return dy === undefined ? Promise.resolve() : this.camTo(Object.assign({}, this.cam, { y: this.cam.y - dy / q.k }), 520);
  }
  atHole(n: TutNode): () => Anchor { return () => { const h = holeAt(n), p = this.toScreen(h.x, h.y); return { x: p.x, y: p.y - 7 * p.k, below: p.y + 9 * p.k }; }; }
  atNode(n: TutNode, pad = 6): () => Anchor { return () => { const p = this.toScreen(n.x, n.y); return { x: p.x, y: p.y - (n.sh.r + ARC_GAP + pad) * p.k, below: p.y + (n.sh.r + ARC_GAP + 26) * p.k }; }; }
  // the phone's notch and rounded corners (viewport-fit=cover)
  safe() { const c = getComputedStyle(this.probe); return { t: parseFloat(c.paddingTop) || 12, r: parseFloat(c.paddingRight) || 12, b: parseFloat(c.paddingBottom) || 12, l: parseFloat(c.paddingLeft) || 12 }; }
  // the free band for a bubble at [left, left + w]: below the top bar and button, above the action button
  limits(left: number, w: number) {
    const o = this.root.getBoundingClientRect(), H = this.root.clientHeight, sf = this.safe();
    let top = sf.t, bottom = H - sf.b;
    for (const el of this.ui.querySelectorAll('.tut-exit, .tut-vulns, .tut-cu, .tact')) {
      const r = el.getBoundingClientRect();
      if (!r.width || r.left - o.left > left + w + 8 || r.right - o.left < left - 8) continue;
      const t = r.top - o.top;
      if (t + r.height / 2 < H / 2) top = Math.max(top, t + r.height + 10); else bottom = Math.min(bottom, t - 10);
    }
    return { top, bottom };
  }
  atEl(el: Element, side: 'top' | 'bottom'): () => Anchor { return () => { const r = el.getBoundingClientRect(), o = this.root.getBoundingClientRect(); return { x: r.left + r.width / 2 - o.left, y: (side === 'top' ? r.top : r.bottom) - o.top }; }; }

  /* ---------- buttons ---------- */

  /* a big action button at the bottom */
  async action(label: string, ico: string, setup?: (btn: ActionButton) => void): Promise<ActionButton> {
    const btn = document.createElement('button') as ActionButton;
    btn.className = 'tact';
    btn.innerHTML = `${ico}<span>${esc(label)}</span>`;
    btn.hit = this.clicked(btn); // a tap while it is still rising counts
    this.ui.appendChild(btn);
    if (setup) setup(btn);
    const rise = btn.animate([{ transform: 'translate(-50%, 140%) scale(.8)', opacity: 0 }, { transform: 'translate(-50%, 0) scale(1)', opacity: 1 }], { duration: reduceMotion ? 1 : 560, easing: SPRING });
    void rise.finished.then(() => this.relayout(), () => {});
    await this.wait(380);
    btn.classList.add('ready');
    btn.focus({ preventScroll: true });
    return btn;
  }
  collapse(btn: HTMLButtonElement) {
    btn.classList.remove('ready');
    btn.disabled = true;
    const a = btn.animate([{ transform: 'translate(-50%, 0) scale(1)', opacity: 1 }, { transform: 'translate(-50%, 0) scale(1.15)', opacity: 0.9, offset: 0.35 }, { transform: 'translate(-50%, 30%) scale(.5)', opacity: 0 }],
      { duration: reduceMotion ? 1 : 340, easing: 'ease-in', fill: 'forwards' });
    return a.finished.then(() => btn.remove(), () => btn.remove());
  }

  /* ---------- the script ---------- */
  async script() {
    const lap = this.node['lap-01'];
    await this.wait(350);
    await this.welcome();

    // one grey laptop
    await this.dropIn(lap);
    await this.wait(300);
    let b = await this.say(this.atNode(lap), 'up', ['As a computer worm, these are your targets: laptops ', icon('laptop'), ', servers ', icon('server1'), ' and other devices ', icon('router'), ' ', icon('printer'), ' ', icon('phone'), ' ', icon('tv'), ' ', icon('camera'), '.'], { room: 'up' });
    await b.next(); await b.close();

    // the vulnerability bar; Next (or a tap on the bar) moves on
    const bar = await this.vulnBar();
    b = await this.say(this.atEl(bar, 'bottom'), 'down', ['A worm spreads from computer to computer by exploiting ', em('vulnerabilities'), ' that have not been fixed yet.'], { clear: lap });
    bar.classList.add('tap');
    await Promise.race([b.next(), this.clicked(bar)]);
    bar.classList.remove('tap');
    buzz(8);
    void b.close();

    // the vulnerability lands on the laptop; the bubble points at it
    void quiet(this.camTo(CLOSE_UP, 520));
    await this.wait(160);
    await this.flyHole(bar, lap);
    b = await this.say(this.atHole(lap), 'up', ['You have found a vulnerability and are able to infect your first computer.'], { next: false, align: 'start' });

    // a moment to read, then the focus moves to the button
    await this.wait(1300);
    b.dim();
    // held until full, INFECT turns into the glow; dropped on the laptop, the worm is in
    const go = await this.action('INFECT', ICO.infect, (btn) => { btn.drop = this.aimAt(btn, lap); });
    const glow = await go.drop!;
    buzz(12);
    void b.close(); go.remove();
    await glow.sink();
    await this.hitNode(lap);

    // the network around it, still unknown
    await this.unknownNeighbours();
    await this.wait(800);
    b = await this.say(this.atNode(lap), 'up', ['You infected your first computer! Do ', em('reconnaissance'), ' to find out more about the network.'], { next: false });
    const disc = await this.action('DISCOVER NEW HOSTS', ICO.radar);
    await disc.hit;
    buzz(10);
    void b.close(); void this.collapse(disc);
    await this.discover(lap);
    const rt = this.node['rt-01'], srv = this.node['srv-01'];

    // which of them have the same hole?
    await this.wait(500);
    const scanB = await this.action('SCAN HOSTS', ICO.scan);
    b = await this.say(this.atEl(scanB, 'top'), 'up', ['Test whether the other devices have the same ', em('vulnerability'), '.'], { next: false });
    await scanB.hit;
    buzz(10);
    void b.close(); void this.collapse(scanB);
    await this.scanHosts(lap, bar);
    await this.wait(450);

    // what each of them is good for
    this.spot([rt]);
    b = await this.say(this.atNode(rt), 'up', [em('Routers'), ' have little computing power, but they are the foundation of the network. Infecting one gives you control over the traffic that passes through it.'], { room: true });
    await b.next(); await b.close();
    this.spot([srv]);
    b = await this.say(this.atNode(srv), 'up', [em('Servers'), ' have a lot of computing power, but they are heavily monitored.'], { room: true });
    await b.next(); await b.close();
    void quiet(this.camTo(FULL, 600));

    // infect the server: a finger slides from the infected laptop to the server, as in the game
    this.spot([lap, srv]);
    const glow2 = await this.swipe(lap, srv);
    buzz(12);
    this.spot(null);
    await this.sendWorm([lap, rt, srv]);
    void quiet(glow2.fade());
    await this.hitNode(srv);

    // compute: what it is all for
    await this.wait(300);
    const cu = await this.computeBar();
    this.produce(cu, lap, 4, 2600); // as in the game: a server makes twice what a laptop makes
    this.produce(cu, srv, 8, 2600);
    await this.wait(1200);
    b = await this.say(this.atEl(cu.el, 'bottom'), 'down', ['The goal of this game: Steal ', em('compute'), ' resources from the network.'], { clear: lap });
    await b.next(); await b.close();
  }

  /* the welcome card: one short page at a time */
  async welcome() {
    const m = document.createElement('div');
    m.className = 'tut-modal';
    m.innerHTML = `<div class="tcard" role="dialog" aria-modal="true" aria-labelledby="tw-h">
      <h1 id="tw-h">Welcome</h1>
      <div class="tpage"><p></p></div>
      <div class="tfoot"><span class="tdots">${WELCOME.map(() => '<i></i>').join('')}</span><button class="tbtn primary" id="tw-next">Next ${ICO.next}</button></div>
    </div>`;
    this.ui.appendChild(m);
    const card = m.querySelector('.tcard')!, page = m.querySelector('.tpage')!, btn = m.querySelector<HTMLButtonElement>('#tw-next')!, dots = [...m.querySelectorAll('.tdots i')];
    m.animate([{ opacity: 0 }, { opacity: 1 }], { duration: reduceMotion ? 1 : 320 });
    card.animate([{ opacity: 0, transform: 'translateY(30px) scale(.9)' }, { opacity: 1, transform: 'none' }], { duration: reduceMotion ? 1 : 620, easing: SPRING });
    for (let i = 0; i < WELCOME.length; i++) {
      const p = document.createElement('p');
      p.innerHTML = WELCOME[i].split(' ').map((w, j) => `<span class="tw" style="--i:${j}">${esc(w)}</span>`).join(' ');
      page.replaceChildren(p);
      dots.forEach((d, j) => { d.classList.toggle('on', j <= i); d.classList.toggle('cur', j === i); });
      btn.innerHTML = i === WELCOME.length - 1 ? `Start ${ICO.next}` : `Next ${ICO.next}`;
      btn.focus({ preventScroll: true });
      // the words fade in one after another: a tap outside the card shows them all
      const words = () => (p.getAnimations ? p.getAnimations({ subtree: true }).filter((a) => a.playState !== 'finished') : []);
      this.typing = { active: () => words().length > 0, finish: () => words().forEach((a) => a.finish()) };
      await this.awaitNext(btn);
      this.typing = null;
      buzz(8);
      if (i < WELCOME.length - 1) await p.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(-28px)' }], { duration: reduceMotion ? 1 : 180, easing: 'ease-in', fill: 'forwards' }).finished;
    }
    card.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(1.06)' }], { duration: reduceMotion ? 1 : 260, easing: 'ease-in', fill: 'forwards' });
    await m.animate([{ opacity: 1 }, { opacity: 0 }], { duration: reduceMotion ? 1 : 320, fill: 'forwards' }).finished;
    m.remove();
  }

  /* a machine falls into place */
  async dropIn(n: TutNode) {
    n.el.setAttribute('opacity', '1');
    this.pose(n, { dy: -46, sx: 0.6, sy: 0.6 });
    await this.tween(620, (t) => this.pose(n, { dy: -46 * (1 - t), sx: 0.6 + 0.4 * t, sy: 0.6 + 0.4 * t }), easeBack);
    void this.ring(n.x, n.y, n.sh.r, n.sh.r * 3.2, 'soft', 700, 2);
  }

  /* the vulnerability bar slides in; the laptop shows the hole */
  async vulnBar() {
    const bar = document.createElement('div');
    bar.className = 'tut-vulns';
    bar.innerHTML = `<span class="lbl">Vulnerabilities</span><span class="tv"><i class="tv-pip" style="--c:${HOLE}"></i>Floodgate</span>`;
    this.ui.appendChild(bar);
    await bar.animate([{ transform: 'translate(-50%, -140%)', opacity: 0 }, { transform: 'translate(-50%, 0)', opacity: 1 }], { duration: reduceMotion ? 1 : 560, easing: SPRING }).finished;
    bar.querySelector('.tv-pip')!.classList.add('ping');
    await this.wait(250);
    return bar;
  }
  // the vulnerability flies from the bar to the machine and sticks
  async flyHole(bar: HTMLElement, n: TutNode) {
    const r = bar.querySelector('.tv-pip')!.getBoundingClientRect(), o = this.root.getBoundingClientRect();
    const p0 = this.toMap(r.left + r.width / 2 - o.left, r.top + r.height / 2 - o.top), p1 = holeAt(n);
    const c = { x: Math.max(p0.x, p1.x) + 70, y: (p0.y + p1.y) / 2 - 40 };
    const dot = svgEl('circle', { class: 'tfly', r: 5, cx: p0.x.toFixed(1), cy: p0.y.toFixed(1) });
    this.fx.appendChild(dot);
    let last = 0;
    await this.tween(640, (t) => {
      const x = (1 - t) * (1 - t) * p0.x + 2 * (1 - t) * t * c.x + t * t * p1.x;
      const y = (1 - t) * (1 - t) * p0.y + 2 * (1 - t) * t * c.y + t * t * p1.y;
      dot.setAttribute('cx', x.toFixed(1)); dot.setAttribute('cy', y.toFixed(1));
      if (t - last > 0.04) { last = t; const tr = svgEl('circle', { class: 'tptrail', cx: x.toFixed(1), cy: y.toFixed(1), r: 3.5 }); this.fx.appendChild(tr); setTimeout(() => tr.remove(), 500); }
    }, easeInOut);
    dot.remove();
    buzz(10);
    await this.addHole(n);
  }
  // the hole on a machine, with a ping
  async addHole(n: TutNode) {
    const { dx: px, dy: py } = holeAt(n);
    const g = n.el.querySelector('.cves')!;
    const pip = svgEl('circle', { class: 'cpip', cx: px.toFixed(1), cy: py.toFixed(1), r: 0, style: `--c:${HOLE}` });
    const ping = svgEl('circle', { class: 'tping', cx: px.toFixed(1), cy: py.toFixed(1), r: 4, style: `--c:${HOLE}` });
    g.append(ping, pip);
    await this.tween(420, (t) => pip.setAttribute('r', (3.6 * t).toFixed(2)), easeBack);
    void this.ring(n.x + px, n.y + py, 3, 22, 'hole', 650, 2);
  }

  // impact: the machine is taken over
  async hitNode(n: TutNode) {
    buzz(25);
    this.shake();
    this.root.classList.add('hit');
    setTimeout(() => this.root.classList.remove('hit'), 900);
    // the hole is used: holes only show on clean machines
    const holes = [...n.el.querySelectorAll('.cves > *')];
    void quiet(this.tween(300, (t) => holes.forEach((h) => h.setAttribute('opacity', (1 - t).toFixed(2))), easeOut).then(() => holes.forEach((h) => h.remove())));
    const bp = this.root.querySelector('.tv-pip.ping');
    if (bp) bp.classList.remove('ping');
    n.el.setAttribute('class', 'nd captured');
    void this.ring(n.x, n.y, n.sh.r, n.sh.r * 5, 'blood', 800, 6);
    void this.ring(n.x, n.y, n.sh.r, n.sh.r * 3, 'flash', 450, 3);
    void this.burst(n.x, n.y, 'blood', 16);
    await this.tween(220, (t) => this.pose(n, { sx: 1 + 0.25 * Math.sin(t * Math.PI), sy: 1 + 0.25 * Math.sin(t * Math.PI) }), easeOut);
    await this.tween(650, (t) => this.fill(n, t), easeOut);
    this.plus(n);
    await this.wait(350);
  }
  plus(n: TutNode) {
    const g = svgEl('g', { class: 'tplus' });
    g.innerHTML = '<circle r="10"/><path d="M0-5.5v11M-5.5 0h11"/>';
    this.fx.appendChild(g);
    const y0 = n.y - n.sh.r - 16;
    void quiet(this.tween(1300, (t) => { g.setAttribute('transform', `translate(${n.x} ${(y0 - 30 * t).toFixed(1)}) scale(${Math.min(1, t * 5).toFixed(2)})`); g.setAttribute('opacity', (t < 0.7 ? 1 : (1 - t) / 0.3).toFixed(2)); }, easeOut)
      .finally(() => g.remove()));
  }

  /* zoom out: three unknown machines are linked to the laptop */
  async unknownNeighbours() {
    const others = NET.slice(1).map((n) => this.node[n.id]);
    const cam = this.camTo(FULL, 1100);
    await this.wait(300);
    const lines = [...this.svg.querySelectorAll<SVGLineElement>('[data-tl]')];
    const draws = lines.map((ln, i) => this.wait(i * 160).then(() => {
      const len = Math.hypot(ln.x2.baseVal.value - ln.x1.baseVal.value, ln.y2.baseVal.value - ln.y1.baseVal.value);
      ln.setAttribute('opacity', '1');
      ln.style.strokeDasharray = `${len} ${len}`;
      return this.tween(520, (t) => { ln.style.strokeDashoffset = (len * (1 - t)).toFixed(1); }, easeOut).then(() => { ln.style.strokeDasharray = ''; ln.style.strokeDashoffset = ''; });
    }));
    const pops = others.map((n, i) => this.wait(260 + i * 180).then(() => {
      n.el.setAttribute('class', 'nd unknown');
      n.el.setAttribute('opacity', '1');
      void this.ring(n.x, n.y, 8, 34, 'soft', 600, 2);
      return this.tween(520, (t) => this.pose(n, { sx: t, sy: t }), easeBack);
    }));
    await Promise.all([cam, ...draws, ...pops]);
  }

  /* reconnaissance: a radar pulse; each machine shows what it is as the pulse reaches it */
  async discover(lap: TutNode) {
    const others = NET.slice(1).map((n) => this.node[n.id]);
    const far = Math.max(...others.map((n) => Math.hypot(n.x - lap.x, n.y - lap.y))) + 60;
    const SWEEP = 2600, r0 = lap.sh.r;
    for (let i = 0; i < 3; i++) void quiet(this.wait(i * 420).then(() => this.ring(lap.x, lap.y, r0, far, 'radar', SWEEP, 3, easeGentle)));
    void this.ring(lap.x, lap.y, r0, r0 * 2.2, 'blood', 500, 4);
    await Promise.all(others.map(async (n) => {
      // the moment the first ring reaches the machine
      const x = Math.min(0.999, (Math.hypot(n.x - lap.x, n.y - lap.y) - r0) / (far - r0));
      await this.wait(SWEEP * (1 - Math.sqrt(1 - x)));
      await this.reveal(n);
    }));
    for (const ln of this.svg.querySelectorAll('[data-tl]')) ln.classList.remove('fog');
  }
  async reveal(n: TutNode) {
    await this.tween(150, (t) => this.pose(n, { sx: 1 - t, sy: 1 + 0.1 * t }), easeIn);
    n.el.setAttribute('class', 'nd clean');
    void this.ring(n.x, n.y, n.sh.r, n.sh.r * 2.6, 'flash', 500, 3);
    const label = n.el.querySelector('.nlabel')!;
    label.animate([{ opacity: 0, transform: 'translateY(-6px)' }, { opacity: 1, transform: 'none' }], { duration: reduceMotion ? 1 : 420, delay: 120, fill: 'backwards', easing: 'ease-out' });
    await this.tween(460, (t) => this.pose(n, { sx: t, sy: 1.1 - 0.1 * t }), easeBack);
  }

  /* a dot travels along links (map points); onPass fires at every machine it passes through */
  travel<P extends { x: number; y: number }>(pts: P[], ms: number, cls: string, trail: string, onPass?: (p: P) => void) {
    const segs: { a: P; b: P; l: number; s: number }[] = [];
    let total = 0;
    for (let i = 1; i < pts.length; i++) {
      const l = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
      segs.push({ a: pts[i - 1], b: pts[i], l, s: total });
      total += l;
    }
    const dot = svgEl('circle', { class: cls, r: cls === 'tpkt' ? 7 : 4.5, cx: pts[0].x, cy: pts[0].y });
    this.fx.appendChild(dot);
    let last = 0, passed = 1;
    return this.tween(ms, (t) => {
      const d = t * total, sg = segs.find((s) => d <= s.s + s.l) || segs[segs.length - 1];
      const u = sg.l ? Math.min(1, (d - sg.s) / sg.l) : 1;
      const x = sg.a.x + (sg.b.x - sg.a.x) * u, y = sg.a.y + (sg.b.y - sg.a.y) * u;
      dot.setAttribute('cx', x.toFixed(1)); dot.setAttribute('cy', y.toFixed(1));
      while (passed < pts.length - 1 && d >= segs[passed].s) { if (onPass) onPass(pts[passed]); passed++; }
      if (t - last > 0.035) { last = t; const tr = svgEl('circle', { class: trail, cx: x.toFixed(1), cy: y.toFixed(1), r: cls === 'tpkt' ? 5 : 3 }); this.fx.appendChild(tr); setTimeout(() => tr.remove(), 500); }
    }, easeInOut).finally(() => dot.remove());
  }
  // a machine the traffic only passes through blinks
  passBy(n: TutNode) {
    void this.ring(n.x, n.y, n.sh.r * 0.8, n.sh.r * 2.2, 'flash', 420, 2);
    void quiet(this.tween(260, (t) => { const k = 1 + 0.12 * Math.sin(t * Math.PI); this.pose(n, { sx: k, sy: k }); }, easeOut));
  }

  /* vulnerability scan: a probe to every machine; the router and the server have the hole */
  async scanHosts(lap: TutNode, bar: HTMLElement) {
    const VULNERABLE = ['rt-01', 'srv-01'];
    const routes = [['rt-01'], ['rt-01', 'srv-01'], ['rt-01', 'lap-02']];
    void this.ring(lap.x, lap.y, lap.sh.r, lap.sh.r * 2.2, 'blood', 500, 4);
    let found = 0;
    await Promise.all(routes.map((r, i) => this.wait(i * 320).then(async () => {
      const pts = [lap, ...r.map((id) => this.node[id])], n = pts[pts.length - 1];
      await this.travel(pts, 420 + 300 * (pts.length - 1), 'tprobe', 'tptrail');
      if (VULNERABLE.includes(n.id)) {
        if (!found++) bar.querySelector('.tv-pip')!.classList.add('ping');
        buzz(10);
        await this.addHole(n);
      } else {
        // not vulnerable: the probe bounces off
        void this.ring(n.x, n.y, n.sh.r, n.sh.r * 1.9, 'soft', 500, 2);
        await this.tween(420, (t) => this.pose(n, { dx: 5 * Math.sin(t * Math.PI * 4) * (1 - t) }), (t) => t);
      }
    })));
  }

  /* the machine to drop the glow on: a still ring with a pulse behind it */
  /** @returns takes the mark off again */
  mark(n: TutNode): () => void {
    n.el.classList.add('aim');
    const r = n.sh.r + 12;
    const pulse = svgEl('circle', { class: 'tpulse', r: n.sh.r.toFixed(1) });
    n.el.insertBefore(pulse, n.el.firstChild);
    const ring = svgEl('circle', { class: 'taim', cx: n.x, cy: n.y, r: r.toFixed(1) });
    this.fx.appendChild(ring);
    ring.animate([{ opacity: 0 }, { opacity: 1 }], { duration: reduceMotion ? 1 : 300, easing: 'ease-out' });
    return () => { n.el.classList.remove('aim'); pulse.remove(); ring.remove(); };
  }
  /* INFECT as in the game: held until full, it becomes the glow; resolves when the glow is dropped on n */
  aimAt(btn: HTMLElement, n: TutNode): Promise<Glow> {
    let unmark: (() => void) | null = null;
    return this.charge.drag(btn, {
      box: this.ui,
      target: () => { const p = this.toScreen(n.x, n.y), o = this.root.getBoundingClientRect(); return { x: o.left + p.x, y: o.top + p.y, r: (n.sh.r + 12) * p.k }; },
      onGlow: () => { if (!unmark && this.alive) unmark = this.mark(n); },
    }).then((glow) => {
      if (unmark) unmark();
      // eslint-disable-next-line @typescript-eslint/only-throw-error -- CANCEL is a sentinel, not an error: it ends the run
      if (!this.alive) throw CANCEL;
      return glow;
    });
  }

  /* A swipe as in the game, from a copy to the machine it attacks. A ghost finger slides from one to the other
   * (guide) until the player puts a finger down on from; then the glow follows the finger, with a tether back to
   * from, and snaps onto to while the finger is over it. Resolves when the finger lifts there; lifted anywhere else,
   * the glow goes back and the ghost finger shows the way again. Enter or Space on from: the glow goes by itself. */
  swipe(from: TutNode, to: TutNode): Promise<SwipeGlow> {
    const unmark = this.mark(to);
    const guide = this.guide(from, to);
    const glow = svgEl('g', {});
    glow.innerHTML = '<line class="ttether" opacity="0"/><circle class="thalo" r="0" opacity="0"/><circle class="torb" r="0" opacity="0"/><circle class="torb-core" r="0" opacity="0"/>';
    this.gest.appendChild(glow);
    const [tether, halo, orb, core] = [...glow.children];
    const near = (p: { x: number; y: number }, n: TutNode) => Math.hypot(p.x - n.x, p.y - n.y) <= n.sh.r + ARC_GAP + 12;
    const at = (e: PointerEvent) => { const o = this.root.getBoundingClientRect(); return this.toMap(e.clientX - o.left, e.clientY - o.top); };

    /** the finger, in map units (id -1: Enter or Space moves it) */
    let finger: { id: number; x: number; y: number } | null = null;
    let over = false, done = false, fading = false;
    let ox = from.x, oy = from.y, or = 20, orbA = 0, srcA = 0, beat = 0, beatA = 0, last = performance.now();
    let resolve!: (g: SwipeGlow) => void, gone: (() => void) | null = null;
    const result = new Promise<SwipeGlow>((r) => { resolve = r; });

    const down = (e: PointerEvent) => {
      if (finger || done || e.button > 0) return;
      const p = at(e);
      if (!near(p, from)) return;
      e.preventDefault();
      this.svg.setPointerCapture(e.pointerId);
      finger = { id: e.pointerId, x: p.x, y: p.y };
      beat = 0;
      guide.show(false);
    };
    const move = (e: PointerEvent) => {
      if (!finger || e.pointerId !== finger.id) return;
      const p = at(e);
      finger.x = p.x; finger.y = p.y;
      const now = near(p, to);
      if (now && !over) buzz(6);
      over = now;
    };
    const up = (e: PointerEvent) => {
      if (!finger || e.pointerId !== finger.id) return;
      swallowClick(); // the click after a swipe is no tap: it would hurry what comes next
      if (e.type === 'pointerup') move(e);
      if (e.type === 'pointerup' && over) { finish(); return; }
      finger = null;
      over = false;
      void quiet(this.wait(450, { ambient: true }).then(() => { if (!finger && !done) guide.show(true); }));
    };
    const key = (e: KeyboardEvent) => {
      if ((e.key !== 'Enter' && e.key !== ' ') || finger || done) return;
      e.preventDefault();
      const f = (finger = { id: -1, x: from.x, y: from.y });
      guide.show(false);
      void quiet(this.tween(650, (t) => { f.x = from.x + (to.x - from.x) * t; f.y = from.y + (to.y - from.y) * t; }, easeInOut).then(() => { over = true; finish(); }));
    };
    const off = () => {
      this.svg.removeEventListener('pointerdown', down);
      this.svg.removeEventListener('pointermove', move);
      this.svg.removeEventListener('pointerup', up);
      this.svg.removeEventListener('pointercancel', up);
      from.el.removeEventListener('keydown', key);
      from.el.classList.remove('tgrab');
      for (const a of ['tabindex', 'role', 'aria-label']) from.el.removeAttribute(a);
      unmark();
      guide.remove();
    };
    const finish = () => {
      if (done) return;
      done = true;
      finger = null;
      off();
      resolve({ fade: () => new Promise<void>((r) => { fading = true; gone = r; }) });
    };
    this.svg.addEventListener('pointerdown', down);
    this.svg.addEventListener('pointermove', move);
    this.svg.addEventListener('pointerup', up);
    this.svg.addEventListener('pointercancel', up);
    from.el.addEventListener('keydown', key);
    from.el.classList.add('tgrab');
    from.el.setAttribute('tabindex', '0');
    from.el.setAttribute('role', 'button');
    from.el.setAttribute('aria-label', `Slide from ${from.id} to ${to.id}`);
    from.el.focus({ preventScroll: true });

    // the glow, every frame (as the game's glow track): on the finger it beats, on the target it holds still
    const frame = (now: number) => {
      const dt = Math.min(64, now - last);
      last = now;
      if (!this.alive) { if (!done) { done = true; off(); resolve({ fade: () => Promise.resolve() }); } glow.remove(); return; }
      const k = (tau: number) => 1 - Math.exp(-dt / tau);
      const on = done || over; // on the target
      const showing = (!!finger || done) && !fading;
      orbA += ((showing ? 1 : 0) - orbA) * k(showing ? 50 : 90);
      srcA += ((finger ? 1 : 0) - srcA) * k(finger ? 70 : 90);
      const tx = on ? to.x : finger ? finger.x : from.x, ty = on ? to.y : finger ? finger.y : from.y;
      const f = k(on ? 45 : finger ? 12 : 60);
      ox += (tx - ox) * f;
      oy += (ty - oy) * f;
      or += ((on ? to.sh.r + 16 : 20) - or) * k(60);
      beat += dt;
      beatA += ((finger && !on ? 1 : 0) - beatA) * k(120);
      const b = pulse(beat, beatA);
      setA(halo, { cx: from.x, cy: from.y, r: from.sh.r + 18, opacity: srcA });
      setA(tether, { x1: from.x, y1: from.y, x2: ox, y2: oy, opacity: Math.min(srcA, orbA) });
      setA(orb, { cx: ox, cy: oy, r: or * b.orb, opacity: orbA * b.a });
      setA(core, { cx: ox, cy: oy, r: 3.5 * b.core, opacity: on ? 0 : orbA });
      if (fading && orbA < 0.02) { glow.remove(); if (gone) gone(); return; }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
    return result.then((g) => { this.check(); return g; });
  }

  /* the way a swipe goes: a dashed line from one machine to the other, and a ghost finger that presses on the first,
   * slides to the second and lifts, again and again while it shows */
  guide(from: TutNode, to: TutNode): Guide {
    const dx = to.x - from.x, dy = to.y - from.y, len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len;
    const r0 = from.sh.r + ARC_GAP + 4, r1 = to.sh.r + 18;
    const line = svgEl('line', { class: 'tguide', x1: from.x + ux * r0, y1: from.y + uy * r0, x2: to.x - ux * r1, y2: to.y - uy * r1 });
    this.gest.appendChild(line);
    const finger = svgEl('g', { class: 'tfinger', opacity: 0 });
    finger.innerHTML = '<circle class="tf-ring" r="20"/><circle class="tf-dot" r="11"/>';
    this.fx.appendChild(finger);
    const [ring, dot] = [...finger.children];
    const PRESS = 350, SLIDE = 1100, LIFT = 350, ROUND = 2600; // ms
    let on = true, live = true, t = 0, last = performance.now();
    const frame = (now: number) => {
      if (!live || !this.alive) return;
      const dt = now - last;
      last = now;
      if (on) t += dt;
      const m = reduceMotion ? PRESS : t % ROUND;
      let x = from.x, y = from.y, a = 0, r = 20, s = 1;
      if (!on) a = 0;
      else if (m < PRESS) { const q = m / PRESS; a = q; r = 32 - 12 * q; s = 1.25 - 0.25 * q; } // presses down on the copy
      else if (m < PRESS + SLIDE) { const q = easeInOut((m - PRESS) / SLIDE); x += dx * q; y += dy * q; a = 1; } // slides
      else if (m < PRESS + SLIDE + LIFT) { const q = (m - PRESS - SLIDE) / LIFT; x = to.x; y = to.y; a = 1 - q; r = 20 + 12 * q; } // lifts
      setA(finger, { transform: `translate(${x.toFixed(1)} ${y.toFixed(1)})`, opacity: a });
      setA(ring, { r });
      setA(dot, { r: 11 * s });
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
    return {
      show: (v: boolean) => { on = v; t = 0; line.classList.toggle('off', !v); },
      remove: () => { live = false; line.remove(); finger.remove(); },
    };
  }

  /* the worm travels from machine to machine along the links */
  async sendWorm(pts: TutNode[]) {
    void this.ring(pts[0].x, pts[0].y, pts[0].sh.r, pts[0].sh.r * 2.4, 'blood', 450, 4);
    await this.travel(pts, 380 + 340 * (pts.length - 1), 'tpkt', 'ttrail', (n) => this.passBy(n));
  }

  /* the compute bar: top left, like in the game */
  async computeBar() {
    const cu = new ComputeBar(this.ui);
    await cu.el.animate([{ transform: 'translateX(-130%)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: reduceMotion ? 1 : 560, easing: SPRING }).finished;
    this.relayout();
    return cu;
  }
  // an infected machine produces compute now and then: a small "+n" rises above it and fades, as in the game
  produce(cu: ComputeBar, n: TutNode, amount: number, every: number) {
    void (async () => {
      for (;;) {
        await this.wait(every * (0.85 + Math.random() * 0.3), { ambient: true });
        this.earn(cu, n, amount);
      }
    })().catch((e: unknown) => { if (e !== CANCEL) throw e; });
  }
  earn(cu: ComputeBar, n: TutNode, amount: number) {
    const outer = svgEl('g', { class: 'tamb', transform: `translate(${n.x} ${(n.y - n.sh.r - 16).toFixed(1)})` });
    const inner = svgEl('g', { class: 'pop' + (reduceMotion ? ' still' : '') });
    inner.innerHTML = `<g class="pop-earn"><path transform="translate(-14 -7) scale(.6)" d="M13 2L4 14h7l-1 8 9-12h-7z"/><text x="0" y="4">+${amount}</text></g>`;
    outer.appendChild(inner);
    this.fx.appendChild(outer);
    cu.add(amount);
    setTimeout(() => outer.remove(), 2300);
  }
}

/* a speech bubble once its text is in (TutorialStage.say): Next, step back, close */
class Bubble {
  readonly stage: TutorialStage;
  /** the bubble */
  readonly el: HTMLElement;
  /** puts it in its place (on the stage's placed list until it closes) */
  readonly place: () => void;
  /** its Next button (none when the bubble waits for something else) */
  readonly btn: HTMLButtonElement | null;

  constructor(stage: TutorialStage, el: HTMLElement, place: () => void) {
    this.stage = stage;
    this.el = el;
    this.place = place;
    this.btn = el.querySelector('.tnext');
  }

  /** shows Next and resolves when it is pressed (or a tap outside the bubble presses it) */
  async next() { this.btn!.classList.add('show'); this.btn!.focus({ preventScroll: true }); await this.stage.awaitNext(this.btn!); buzz(8); }
  dim() { this.el.classList.add('dim'); } // stays readable, but steps back
  /** fades out and goes */
  close(): Promise<void> {
    const S = this.stage, b = this.el;
    S.placed.delete(this.place);
    if (S.pendingNext === this.btn) S.pendingNext = null;
    const o0 = getComputedStyle(b).opacity;
    const out = b.animate([{ opacity: o0, transform: 'none' }, { opacity: 0, transform: 'scale(.85)' }], { duration: reduceMotion ? 1 : 180, easing: 'ease-in', fill: 'forwards' });
    return out.finished.then(() => b.remove(), () => b.remove());
  }
}

/* the compute bar: top left, like in the game (TutorialStage.computeBar slides it in) */
class ComputeBar {
  static readonly GOAL = 100; // where the compute bar is full

  readonly el: HTMLDivElement;
  readonly num: HTMLElement;
  readonly fill: HTMLElement;
  value: number;

  /** @param ui the layer it goes in */
  constructor(ui: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'tut-cu';
    this.el.innerHTML = `<span class="ico">${ICO.bolt}</span><b>0</b><span class="track"><i></i></span>`;
    ui.appendChild(this.el);
    this.num = this.el.querySelector('b')!;
    this.fill = this.el.querySelector<HTMLElement>('.track i')!;
    this.value = 0;
  }

  add(k: number) {
    this.value += k;
    this.num.textContent = String(this.value);
    this.fill.style.width = Math.min(100, (this.value / ComputeBar.GOAL) * 100) + '%';
    if (!reduceMotion) this.num.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.3)', textShadow: '0 0 14px rgba(255,77,94,.9)' }, { transform: 'scale(1)' }], { duration: 320, easing: 'ease-out' });
  }
}
