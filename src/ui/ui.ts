/* Screens outside a level: start, menu, level lists, skills, debrief, and the style picker. Landscape only.
 * A level itself is src/game/ (Games.start); Ui starts it, or the tutorial, through what main.ts connects
 * (connect({ startLevel, startTutorial })), so it imports nothing from there. mount() shows the start screen.
 * Also the plumbing every screen uses: show (a screen), the drawer, the progress. */
import { LEVELS, SCENARIOS } from '../data.ts';
import { $, fmt, reduceMotion, on } from '../kit.ts';
import { h, svgEl } from '../dom.ts';
import type { Kid } from '../dom.ts';
import { build, icon, skillsIco } from '../icons.ts';
import type { Part } from '../icons.ts';
import { Progress } from './progress.ts';
import { Drawer, drawerHead } from './drawer.ts';
import { StylePicker } from './style-picker.ts';
import { Menu } from './menu.ts';
import { SkillsScreen, CLASS_ORDER, skillTree, skTabs, skInfo } from './skills.ts';
import type { SkillState } from './skills.ts';
import type { SkillClass } from '../data.ts';
import type { Level, LevelOpts } from '../types.ts';
import type { Sim } from '../sim.js';

/** What main.ts connects: how to start a level (the game) and the tutorial. */
export interface Connections { startLevel: (level: Level, opts: LevelOpts) => void; startTutorial: () => void }

const wormLevels = LEVELS.filter((l) => l.mode === 'worm');
const aiLevels = LEVELS.filter((l) => l.mode === 'aiWorm');

/* ---------- landscape only ---------- */
function tryLockLandscape() {
  try { if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {}); } catch (e) { /* not supported */ }
}

/* every button answers a tap: a ripple spreads from the finger */
function ripple(e: PointerEvent) {
  const b = (e.target as Element).closest<HTMLButtonElement>('.btn, .pane, .level, .icon-btn, .tbtn, .tact, .seg-ctl button, .sk-tabs button');
  if (!b || b.disabled || reduceMotion) return;
  if (getComputedStyle(b).position === 'static') b.style.position = 'relative';
  const r = b.getBoundingClientRect(), d = 2.2 * Math.max(r.width, r.height);
  const wrap = h('span', { class: 'rip-wrap' }, h('span', { class: 'rip', style: `width:${d}px;height:${d}px;left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px` }));
  b.appendChild(wrap);
  setTimeout(() => wrap.remove(), 600);
}

/* ---------- start screen ---------- */
const WORM_DECO: Part = ['svg', { class: 'deco', viewBox: '0 0 100 100', fill: 'none', stroke: '#FF4D5E', 'stroke-width': 2 }, ['circle', { cx: 50, cy: 50, r: 7, fill: '#D7263D' }], ['circle', { cx: 18, cy: 30, r: 5 }], ['circle', { cx: 82, cy: 26, r: 5, fill: '#D7263D' }], ['circle', { cx: 78, cy: 78, r: 5 }], ['circle', { cx: 24, cy: 76, r: 5, fill: '#D7263D' }], ['path', { d: 'M50 50L18 30M50 50L82 26M50 50L78 78M50 50L24 76', opacity: '.6' }]];
const AI_DECO: Part = ['svg', { class: 'deco', viewBox: '0 0 100 100', fill: 'none', stroke: '#FF4D5E', 'stroke-width': 2 }, ['circle', { cx: 50, cy: 50, r: 22 }], ['circle', { cx: 50, cy: 50, r: 8, fill: '#FF4D5E' }], ['path', { d: 'M50 28V14M50 86V72M28 50H14M86 50H72M34 34l-9-9M66 66l9 9M66 34l9-9M34 66l-9 9' }]];

/** a button with an icon only (back, menu) */
const iconBtn = (id: string, label: string, ico: Kid) => h('button', { class: 'icon-btn', id, 'aria-label': label }, ico);

export class Ui {
  readonly app: HTMLElement;
  /** what the screen shown leaves to clean up (its bind's return) */
  cleanup: (() => void) | null;
  readonly drawer: Drawer;
  readonly styles: StylePicker;
  /** the player's progress (get progress) */
  _progress: Progress;
  /** what main.ts connects */
  readonly hooks: Partial<Connections>;
  mounted: boolean;
  /** the skill classes in the order the tabs show them */
  readonly CLASS_ORDER: SkillClass[];

  /** The screens; nothing shows before mount(). */
  constructor() {
    this.app = document.getElementById('app')!;
    this.cleanup = null;
    this.drawer = new Drawer();
    this.styles = new StylePicker();
    this._progress = new Progress();
    this.hooks = {};
    this.mounted = false;
    this.CLASS_ORDER = CLASS_ORDER;
  }

  /** how to start a level and the tutorial (main.ts) */
  connect(hooks: Partial<Connections>) { Object.assign(this.hooks, hooks); }

  /** once: the page-wide habits (landscape, focus ring, ripples), the style picker and the start screen */
  mount() {
    if (this.mounted) return;
    this.mounted = true;
    Progress.forget(); // progress lives in memory only: what an earlier version saved goes
    document.addEventListener('pointerdown', tryLockLandscape, { once: true });
    // the dashed focus ring on machines is for keyboard users: Tab turns it on, a tap or click turns it off
    document.addEventListener('keydown', (e) => { if (e.key === 'Tab') document.documentElement.classList.add('kbd'); });
    document.addEventListener('pointerdown', () => document.documentElement.classList.remove('kbd'));
    document.addEventListener('pointerdown', ripple);
    this.styles.mount();
    this.startScreen();
  }

  /** the player's progress */
  get progress() { return this._progress; }
  /** a drawer is open (the game screen's Escape leaves it to the drawer) */
  get drawerOpen() { return this.drawer.isOpen; }

  /* ---------- screen plumbing ---------- */
  /** Shows a screen in #app; bind() wires it and may return what cleans it up when the next one shows. */
  show(screen: Node, bind?: () => (() => void) | void) {
    if (this.cleanup) { this.cleanup(); this.cleanup = null; }
    this.closeDrawer(true);
    this.app.replaceChildren(screen);
    this.app.scrollTop = 0;
    if (bind) this.cleanup = bind() || null;
  }
  /** A drawer from the right (menus, confirmations); see Drawer.open. */
  openDrawer(content: Kid, bind?: ((el: HTMLElement) => void) | null, onClose?: () => void): HTMLElement { return this.drawer.open(content, bind, onClose); }
  /** @param silent without calling the drawer's onClose */
  closeDrawer(silent?: boolean) { this.drawer.close(silent); }
  drawerHead(title: string, extra?: Kid): HTMLElement { return drawerHead(title, extra); }

  /* ---------- start screen ---------- */
  /** the start screen: the two modes, Skills and the menu */
  startScreen() {
    this.show(h('div', { class: 'screen start' },
      h('div', { class: 'top' }, h('div', { class: 'logo' }, h('b', null, 'WORM'), h('i', null, 'LAB')), h('span', { class: 'grow' }),
        h('button', { class: 'btn', id: 'skills' }, skillsIco(), ' Skills'),
        iconBtn('menu', 'Menu', icon('menu'))),
      h('div', { class: 'panes' },
        h('button', { class: 'pane worm', id: 'go-worm' }, build(WORM_DECO), h('h3', null, 'Tutorial')),
        h('button', { class: 'pane ai', id: 'go-ai' }, build(AI_DECO), h('h3', null, 'AI-Worm')))), () => {
      // the first time, the tutorial starts right away; after that, the level list
      $('#go-worm').onclick = () => {
        const p = this.progress;
        if (!p.tutorialSeen && this.hooks.startTutorial) { p.tutorialSeen = true; this.hooks.startTutorial(); } else this.wormLevelScreen();
      };
      $('#go-ai').onclick = () => this.aiLevelScreen();
      $('#skills').onclick = () => this.skillsScreen(() => this.startScreen());
      $('#menu').onclick = () => this.menuDrawer();
    });
  }

  /** the menu (menu.ts) */
  menuDrawer() { new Menu(this).open(); }

  /** Reset progress (the menu): a new player, back on the start screen */
  resetProgress() {
    this._progress = new Progress(); this._progress.save(); this.closeDrawer(true); this.startScreen();
  }

  /* ---------- level selection ---------- */
  /** the worm levels (the tutorial's), all open */
  wormLevelScreen() {
    const P = this.progress;
    this.show(h('div', { class: 'screen' },
      h('div', { class: 'top' }, iconBtn('back', 'Back', icon('back')), h('h2', { class: 'blood' }, 'Tutorial'),
        h('p', { class: 'muted small grow' }, 'All levels are open. A level counts as played once you reach its compute goal.')),
      h('div', { class: 'level-grid' }, wormLevels.map((l) => {
        const pr = P.worm[l.id];
        return h('button', { class: `level ${pr && pr.played ? 'played' : ''}`, 'data-id': l.id },
          h('span', { class: 'num' }, pr && pr.played ? icon('check') : String(l.index).padStart(2, '0')),
          h('h3', null, l.title), h('p', null, SCENARIOS[l.scenario].name),
          h('span', { class: 'badge' }, `${pr ? fmt(pr.best) + ' / ' : 'goal '}${fmt(l.goal)} CU`));
      }),
      h('div', { class: 'level locked', 'aria-disabled': 'true' }, h('span', { class: 'num' }, icon('lock')), h('h3', null, 'More levels'), h('p', null, 'in design')))), () => {
      $('#back').onclick = () => this.startScreen();
      on(this.app, '.level[data-id]', 'click', (b) => this.play(LEVELS.find((l) => l.id === b.dataset.id)!));
    });
  }

  /** the AI-worm campaign: a level opens once the one before reached its goal */
  aiLevelScreen() {
    const P = this.progress;
    this.show(h('div', { class: 'screen' },
      h('div', { class: 'top' }, iconBtn('back', 'Back', icon('back')), h('h2', { class: 'poison' }, 'AI-Worm'),
        h('p', { class: 'muted small grow' }, "Reach a level's compute goal to unlock the next."),
        h('button', { class: 'btn', id: 'shop' }, skillsIco(), ' Skills')),
      h('div', { class: 'level-path' }, aiLevels.map((l, i) => {
        const locked = i > P.ai.unlocked, done = i < P.ai.unlocked, best = P.ai.best[l.id];
        const level = h('button', { class: `level ${done ? 'played' : ''} ${locked ? 'locked' : ''} ${i === P.ai.unlocked ? 'next' : ''}`, 'data-id': l.id, 'aria-disabled': locked && 'true' },
          h('span', { class: 'num' }, locked ? icon('lock') : done ? icon('check') : l.index),
          h('h3', null, l.title), h('p', null, SCENARIOS[l.scenario].name),
          h('span', { class: 'badge' }, locked ? `earn ${fmt(aiLevels[i - 1].goal)} CU in level ${i}` : (best ? 'best ' + fmt(best) + ' / ' : 'goal ') + fmt(l.goal) + ' CU'));
        return i ? [h('span', { class: 'path-line', 'aria-hidden': 'true' }), level] : level;
      }))), () => {
      $('#back').onclick = () => this.startScreen();
      $('#shop').onclick = () => this.skillsScreen(() => this.aiLevelScreen());
      on(this.app, '.level[data-id]', 'click', (b) => {
        const i = aiLevels.findIndex((l) => l.id === b.dataset.id);
        if (i <= this.progress.ai.unlocked) this.play(aiLevels[i]);
      });
    });
  }

  /* ---------- skills (skills.ts) ---------- */
  /** the skills screen; back: where its Back button goes */
  skillsScreen(back: () => void) { new SkillsScreen(this, back).show(); }
  // the skill tree, for Mutate in a level
  skillTree(tab: string, sel: string | null, st: (id: string) => SkillState): HTMLElement { return skillTree(tab, sel, st); }
  skTabs(tab: string): HTMLElement { return skTabs(tab); }
  skInfo(id: string): Node { return skInfo(id); }

  /* ---------- a level starts right away, on its map: INFECT, then the first machine ---------- */
  /** starts a level: a worm level with its preset build, an AI-worm level with every skill owned */
  play(level: Level) {
    tryLockLandscape();
    this.hooks.startLevel!(level, level.mode === 'worm' ? { build: level.preset } : { skills: this.progress.loadout() });
  }

  /* ---------- debrief ---------- */
  /**
   * The end of a level: what happened, and the progress it made (save: false for a replay, which changes no
   * progress).
   */
  debrief(sim: Sim, { save: keep = true }: { save?: boolean } = {}) {
    const P = this.progress;
    for (const el of document.querySelectorAll('.teach')) el.remove();
    const L = sim.level, isAI = L.mode === 'aiWorm';
    const earned = Math.floor(sim.compute.earned);
    let unlockedNow = false;
    if (keep && isAI) {
      for (const id of sim.skills) if (!P.owns(id)) P.ai.skills.push(id); // skills learned by mutating stay with the worm
      P.ai.best[L.id] = Math.max(P.ai.best[L.id] || 0, earned);
      const i = aiLevels.indexOf(L);
      if (sim.goalReached && i === P.ai.unlocked && i < aiLevels.length - 1) { P.ai.unlocked++; unlockedNow = true; }
    } else if (keep) {
      const pr = P.worm[L.id] || { played: false, best: 0 };
      pr.best = Math.max(pr.best, earned);
      pr.played = pr.played || sim.goalReached;
      P.worm[L.id] = pr;
    }
    if (keep) P.save();
    const outcomeText = { eradicated: 'Every copy was found and removed.', left: 'You left the level.' }[sim.outcome!];
    const hist = sim.history.concat([{ day: sim.day, infected: sim.activeNodes().length, earned: sim.compute.earned }]);
    const maxD = Math.max(1, hist[hist.length - 1].day), maxI = Math.max(1, ...hist.map((x) => x.infected)), maxE = Math.max(sim.goal, ...hist.map((x) => x.earned));
    const X = (dd: number) => 4 + (dd / maxD) * 352, Y = (v: number, m: number) => 112 - (v / m) * 100;
    const foundDay = sim.def.foundTick !== undefined ? sim.def.foundTick / 24 : null;
    const line = (at: Record<string, string | number>) => svgEl('line', at);
    const chart = svgEl('svg', { class: 'chart', viewBox: '0 0 360 120', preserveAspectRatio: 'none', 'aria-label': 'Timeline' },
      line({ x1: 4, x2: 356, y1: Y(sim.goal, maxE), y2: Y(sim.goal, maxE), stroke: '#FF4D5E', 'stroke-dasharray': '3 4', 'stroke-width': 1, opacity: '.6' }),
      foundDay !== null && [
        line({ x1: X(foundDay), x2: X(foundDay), y1: 8, y2: 112, stroke: '#FFC233', 'stroke-width': 1.5 }),
        svgEl('text', { x: X(foundDay) + 4, y: 18, fill: '#FFC233', 'font-size': 9, 'font-family': 'JetBrains Mono' }, 'found')],
      svgEl('polyline', { fill: 'none', stroke: '#FF4D5E', 'stroke-width': 2, points: hist.map((x) => `${X(x.day)},${Y(x.earned, maxE)}`).join(' ') }),
      svgEl('polyline', { fill: 'none', stroke: '#8B919C', 'stroke-width': 2, points: hist.map((x) => `${X(x.day)},${Y(x.infected, maxI)}`).join(' ') }));
    const lessons = sim.lessons();
    const stat = (value: Kid, label: string, cls?: string) => h('div', { class: 'stat' }, h('b', { class: cls }, value), h('span', null, label));
    this.show(h('div', { class: 'screen debrief' },
      h('div', { class: 'top' }, h('h2', null, `${isAI ? 'AI-Worm' : 'Worm'} · ${L.title}`)),
      h('div', { class: 'cols' },
        h('div', { class: 'col' },
          h('div', { class: `result ${sim.goalReached ? 'poison' : 'muted'}` }, sim.goalReached ? (isAI ? 'GOAL REACHED' : 'LEVEL PLAYED') : 'GOAL MISSED'),
          h('p', { class: 'muted' }, `${outcomeText} Day ${Math.floor(sim.day) + 1}.`),
          unlockedNow && h('div', { class: 'card' }, h('b', { class: 'poison' }, `Level ${aiLevels.indexOf(L) + 2} unlocked.`)),
          h('div', { class: 'stats' },
            stat([fmt(earned), h('span', { class: 'muted', style: 'font-size:13px' }, ` / ${fmt(sim.goal)}`)], 'compute earned', sim.goalReached ? 'poison' : ''),
            stat(`${sim.stats.peakInfected}/${Object.keys(sim.nodes).length}`, 'most machines at once'),
            stat(sim.stats.everInfected.size, 'machines ever infected'),
            stat(sim.stats.everOffline.size, 'taken offline'),
            isAI && [stat(sim.stats.decisions, 'prompts answered'), stat(`${sim.stats.strands} · ${sim.stats.researched}`, 'strands · own zero-days')]),
          h('div', { class: 'row' }, h('button', { class: 'btn', id: 'again' }, 'Play again'), h('button', { class: 'btn primary', id: 'next' }, 'Levels'))),
        h('div', { class: 'col scroll' },
          h('div', { class: 'card' },
            h('div', { class: 'small muted' }, h('span', { class: 'muted' }, '━'), ' machines running the worm · ', h('span', { class: 'poison' }, '━'), ' compute earned · ', h('span', { class: 'poison' }, '┄'), ' goal'),
            chart),
          lessons.length > 0 && [h('div', { class: 'section-title' }, 'What would have stopped this?'), h('div', { class: 'card' }, h('ul', { class: 'lessons' }, lessons.map((x) => h('li', null, x))))],
          h('p', { class: 'small muted' }, isAI ? 'A classic worm cannot think: try the Worm tutorial to see the difference.' : 'An AI-worm can choose its targets, hide and find new vulnerabilities. Try the AI-Worm campaign.')))), () => {
      $('#again').onclick = () => this.play(L);
      $('#next').onclick = isAI ? () => this.aiLevelScreen() : () => this.wormLevelScreen();
    });
  }

  /* ---------- styles: the colour plans (style-picker.ts) ---------- */
  /** @param id now, a, b or c */
  setStyle(id: string) { this.styles.set(id); }
}
