/* Screens outside a level: start, menu, level lists, skills, debrief, and the style picker. Landscape only.
 * A level itself is src/game/ (Games.start); Ui starts it, or the tutorial, through what main.js connects
 * (connect({ startLevel, startTutorial })), so it imports nothing from there. mount() shows the start screen.
 * Also the plumbing every screen uses: show (a screen), the drawer, the progress. */
import { LEVELS, SCENARIOS } from '../data.js';
import { $, esc, fmt, reduceMotion, on, I, skillsIco } from '../kit.js';
import { Progress } from './progress.js';
import { Drawer, drawerHead } from './drawer.js';
import { StylePicker } from './style-picker.js';
import { Menu } from './menu.js';
import { SkillsScreen, CLASS_ORDER, treeHTML, skTabs, skInfo } from './skills.js';

/** @typedef {import('../types').Level} Level */
/** @typedef {import('../types').LevelOpts} LevelOpts */
/** @typedef {import('./skills.js').SkillState} SkillState */
/**
 * What main.js connects: how to start a level (the game) and the tutorial.
 * @typedef {{ startLevel: (level: Level, opts: LevelOpts) => void, startTutorial: () => void }} Connections
 */

const wormLevels = LEVELS.filter((l) => l.mode === 'worm');
const aiLevels = LEVELS.filter((l) => l.mode === 'aiWorm');

/* ---------- landscape only ---------- */
function tryLockLandscape() {
  try { if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {}); } catch (e) { /* not supported */ }
}

/* every button answers a tap: a ripple spreads from the finger */
/** @param {PointerEvent} e */
function ripple(e) {
  const b = /** @type {HTMLButtonElement | null} */ (/** @type {Element} */ (e.target).closest('.btn, .pane, .level, .icon-btn, .tbtn, .tact, .seg-ctl button, .sk-tabs button'));
  if (!b || b.disabled || reduceMotion) return;
  if (getComputedStyle(b).position === 'static') b.style.position = 'relative';
  const r = b.getBoundingClientRect(), d = 2.2 * Math.max(r.width, r.height);
  const wrap = document.createElement('span');
  wrap.className = 'rip-wrap';
  wrap.innerHTML = `<span class="rip" style="width:${d}px;height:${d}px;left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px"></span>`;
  b.appendChild(wrap);
  setTimeout(() => wrap.remove(), 600);
}

/* ---------- start screen ---------- */
const wormDeco = '<svg class="deco" viewBox="0 0 100 100" fill="none" stroke="#FF4D5E" stroke-width="2"><circle cx="50" cy="50" r="7" fill="#D7263D"/><circle cx="18" cy="30" r="5"/><circle cx="82" cy="26" r="5" fill="#D7263D"/><circle cx="78" cy="78" r="5"/><circle cx="24" cy="76" r="5" fill="#D7263D"/><path d="M50 50L18 30M50 50L82 26M50 50L78 78M50 50L24 76" opacity=".6"/></svg>';
const aiDeco = '<svg class="deco" viewBox="0 0 100 100" fill="none" stroke="#FF4D5E" stroke-width="2"><circle cx="50" cy="50" r="22"/><circle cx="50" cy="50" r="8" fill="#FF4D5E"/><path d="M50 28V14M50 86V72M28 50H14M86 50H72M34 34l-9-9M66 66l9 9M66 34l9-9M34 66l-9 9"/></svg>';

export class Ui {
  /** The screens; nothing shows before mount(). */
  constructor() {
    this.app = document.getElementById('app');
    /** @type {(() => void) | null} what the screen shown leaves to clean up (its bind's return) */
    this.cleanup = null;
    this.drawer = new Drawer();
    this.styles = new StylePicker();
    /** the player's progress (get progress) */
    this._progress = new Progress();
    /** @type {Partial<Connections>} what main.js connects */
    this.hooks = {};
    this.mounted = false;
    /** the skill classes in the order the tabs show them */
    this.CLASS_ORDER = CLASS_ORDER;
  }

  /** how to start a level and the tutorial (main.js) @param {Partial<Connections>} hooks */
  connect(hooks) { Object.assign(this.hooks, hooks); }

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
  /**
   * Shows a screen: html in #app; bind() wires it and may return what cleans it up when the next one shows.
   * @param {string} html @param {() => ((() => void) | void)} [bind]
   */
  show(html, bind) {
    if (this.cleanup) { this.cleanup(); this.cleanup = null; }
    this.closeDrawer(true);
    this.app.innerHTML = html;
    this.app.scrollTop = 0;
    if (bind) this.cleanup = bind() || null;
  }
  /**
   * A drawer from the right (menus, confirmations); see Drawer.open.
   * @param {string} html @param {(el: HTMLElement) => void} [bind] @param {() => void} [onClose] @returns {HTMLElement}
   */
  openDrawer(html, bind, onClose) { return this.drawer.open(html, bind, onClose); }
  /** @param {boolean} [silent] without calling the drawer's onClose */
  closeDrawer(silent) { this.drawer.close(silent); }
  /** @param {string} title @param {string} [extra] @returns {string} */
  drawerHead(title, extra) { return drawerHead(title, extra); }

  /* ---------- start screen ---------- */
  /** the start screen: the two modes, Skills and the menu */
  startScreen() {
    this.show(`
      <div class="screen start">
        <div class="top"><div class="logo"><b>WORM</b><i>LAB</i></div><span class="grow"></span>
          <button class="btn" id="skills">${skillsIco()} Skills</button>
          <button class="icon-btn" id="menu" aria-label="Menu">${I.menu}</button></div>
        <div class="panes">
          <button class="pane worm" id="go-worm">${wormDeco}<h3>Tutorial</h3></button>
          <button class="pane ai" id="go-ai">${aiDeco}<h3>AI-Worm</h3></button>
        </div>
      </div>`, () => {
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

  /** the menu (menu.js) */
  menuDrawer() { new Menu(this).open(); }

  /** Reset progress (the menu): a new player, back on the start screen */
  resetProgress() {
    this._progress = new Progress(); this._progress.save(); this.closeDrawer(true); this.startScreen();
  }

  /* ---------- level selection ---------- */
  /** the worm levels (the tutorial's), all open */
  wormLevelScreen() {
    const P = this.progress;
    this.show(`
      <div class="screen">
        <div class="top"><button class="icon-btn" id="back" aria-label="Back">${I.back}</button><h2 class="blood">Tutorial</h2>
          <p class="muted small grow">All levels are open. A level counts as played once you reach its compute goal.</p></div>
        <div class="level-grid">${wormLevels.map((l) => {
          const pr = P.worm[l.id];
          return `<button class="level ${pr && pr.played ? 'played' : ''}" data-id="${l.id}">
            <span class="num">${pr && pr.played ? I.check : String(l.index).padStart(2, '0')}</span>
            <h3>${esc(l.title)}</h3><p>${esc(SCENARIOS[l.scenario].name)}</p>
            <span class="badge">${pr ? fmt(pr.best) + ' / ' : 'goal '}${fmt(l.goal)} CU</span></button>`;
        }).join('')}
          <div class="level locked" aria-disabled="true"><span class="num">${I.lock}</span><h3>More levels</h3><p>in design</p></div>
        </div>
      </div>`, () => {
      $('#back').onclick = () => this.startScreen();
      on(this.app, '.level[data-id]', 'click', (b) => this.play(LEVELS.find((l) => l.id === b.dataset.id)));
    });
  }

  /** the AI-worm campaign: a level opens once the one before reached its goal */
  aiLevelScreen() {
    const P = this.progress;
    this.show(`
      <div class="screen">
        <div class="top"><button class="icon-btn" id="back" aria-label="Back">${I.back}</button><h2 class="poison">AI-Worm</h2>
          <p class="muted small grow">Reach a level's compute goal to unlock the next.</p>
          <button class="btn" id="shop">${skillsIco()} Skills</button></div>
        <div class="level-path">${aiLevels.map((l, i) => {
          const locked = i > P.ai.unlocked, done = i < P.ai.unlocked, best = P.ai.best[l.id];
          return `<button class="level ${done ? 'played' : ''} ${locked ? 'locked' : ''} ${i === P.ai.unlocked ? 'next' : ''}" data-id="${l.id}" ${locked ? 'aria-disabled="true"' : ''}>
            <span class="num">${locked ? I.lock : done ? I.check : l.index}</span>
            <h3>${esc(l.title)}</h3><p>${esc(SCENARIOS[l.scenario].name)}</p>
            <span class="badge">${locked ? `earn ${fmt(aiLevels[i - 1].goal)} CU in level ${i}` : (best ? 'best ' + fmt(best) + ' / ' : 'goal ') + fmt(l.goal) + ' CU'}</span></button>`;
        }).join('<span class="path-line" aria-hidden="true"></span>')}</div>
      </div>`, () => {
      $('#back').onclick = () => this.startScreen();
      $('#shop').onclick = () => this.skillsScreen(() => this.aiLevelScreen());
      on(this.app, '.level[data-id]', 'click', (b) => {
        const i = aiLevels.findIndex((l) => l.id === b.dataset.id);
        if (i <= this.progress.ai.unlocked) this.play(aiLevels[i]);
      });
    });
  }

  /* ---------- skills (skills.js) ---------- */
  /** the skills screen; back: where its Back button goes @param {() => void} back */
  skillsScreen(back) { new SkillsScreen(this, back).show(); }
  // the skill tree, for Mutate in a level
  /** @param {string} tab @param {string | null} sel @param {(id: string) => SkillState} st @returns {string} */
  treeHTML(tab, sel, st) { return treeHTML(tab, sel, st); }
  /** @param {string} tab @returns {string} */
  skTabs(tab) { return skTabs(tab); }
  /** @param {string} id @returns {string} */
  skInfo(id) { return skInfo(id); }

  /* ---------- a level starts right away, on its map: INFECT, then the first machine ---------- */
  /** starts a level: a worm level with its preset build, an AI-worm level with every skill owned @param {Level} level */
  play(level) {
    tryLockLandscape();
    this.hooks.startLevel(level, level.mode === 'worm' ? { build: level.preset } : { skills: this.progress.loadout() });
  }

  /* ---------- debrief ---------- */
  /**
   * The end of a level: what happened, and the progress it made (save: false for a replay, which changes no
   * progress).
   * @param {import('../sim.js').Sim} sim @param {{ save?: boolean }} [opts]
   */
  debrief(sim, { save: keep = true } = {}) {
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
    const outcomeText = { eradicated: 'Every copy was found and removed.', left: 'You left the level.' }[sim.outcome];
    const h = sim.history.concat([{ day: sim.day, infected: sim.activeNodes().length, earned: sim.compute.earned }]);
    const maxD = Math.max(1, h[h.length - 1].day), maxI = Math.max(1, ...h.map((x) => x.infected)), maxE = Math.max(sim.goal, ...h.map((x) => x.earned));
    const X = (/** @type {number} */ dd) => 4 + (dd / maxD) * 352, Y = (/** @type {number} */ v, /** @type {number} */ m) => 112 - (v / m) * 100;
    const foundDay = sim.def.foundTick !== undefined ? sim.def.foundTick / 24 : null;
    const chart = `<svg class="chart" viewBox="0 0 360 120" preserveAspectRatio="none" aria-label="Timeline">
      <line x1="4" x2="356" y1="${Y(sim.goal, maxE)}" y2="${Y(sim.goal, maxE)}" stroke="#FF4D5E" stroke-dasharray="3 4" stroke-width="1" opacity=".6"/>
      ${foundDay !== null ? `<line x1="${X(foundDay)}" x2="${X(foundDay)}" y1="8" y2="112" stroke="#FFC233" stroke-width="1.5"/><text x="${X(foundDay) + 4}" y="18" fill="#FFC233" font-size="9" font-family="JetBrains Mono">found</text>` : ''}
      <polyline fill="none" stroke="#FF4D5E" stroke-width="2" points="${h.map((x) => `${X(x.day)},${Y(x.earned, maxE)}`).join(' ')}"/>
      <polyline fill="none" stroke="#8B919C" stroke-width="2" points="${h.map((x) => `${X(x.day)},${Y(x.infected, maxI)}`).join(' ')}"/></svg>`;
    const lessons = sim.lessons();
    this.show(`
      <div class="screen debrief">
        <div class="top"><h2>${isAI ? 'AI-Worm' : 'Worm'} · ${esc(L.title)}</h2></div>
        <div class="cols">
          <div class="col">
            <div class="result ${sim.goalReached ? 'poison' : 'muted'}">${sim.goalReached ? (isAI ? 'GOAL REACHED' : 'LEVEL PLAYED') : 'GOAL MISSED'}</div>
            <p class="muted">${esc(outcomeText)} Day ${Math.floor(sim.day) + 1}.</p>
            ${unlockedNow ? `<div class="card"><b class="poison">Level ${aiLevels.indexOf(L) + 2} unlocked.</b></div>` : ''}
            <div class="stats">
              <div class="stat"><b class="${sim.goalReached ? 'poison' : ''}">${fmt(earned)}<span class="muted" style="font-size:13px"> / ${fmt(sim.goal)}</span></b><span>compute earned</span></div>
              <div class="stat"><b>${sim.stats.peakInfected}/${Object.keys(sim.nodes).length}</b><span>most machines at once</span></div>
              <div class="stat"><b>${sim.stats.everInfected.size}</b><span>machines ever infected</span></div>
              <div class="stat"><b>${sim.stats.everOffline.size}</b><span>taken offline</span></div>
              ${isAI ? `<div class="stat"><b>${sim.stats.decisions}</b><span>prompts answered</span></div><div class="stat"><b>${sim.stats.strands} · ${sim.stats.researched}</b><span>strands · own zero-days</span></div>` : ''}
            </div>
            <div class="row"><button class="btn" id="again">Play again</button><button class="btn primary" id="next">Levels</button></div>
          </div>
          <div class="col scroll">
            <div class="card"><div class="small muted"><span class="muted">━</span> machines running the worm · <span class="poison">━</span> compute earned · <span class="poison">┄</span> goal</div>${chart}</div>
            ${lessons.length ? `<div class="section-title">What would have stopped this?</div><div class="card"><ul class="lessons">${lessons.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
            <p class="small muted">${isAI ? 'A classic worm cannot think: try the Worm tutorial to see the difference.' : 'An AI-worm can choose its targets, hide and find new vulnerabilities. Try the AI-Worm campaign.'}</p>
          </div>
        </div>
      </div>`, () => {
      $('#again').onclick = () => this.play(L);
      $('#next').onclick = isAI ? () => this.aiLevelScreen() : () => this.wormLevelScreen();
    });
  }

  /* ---------- styles: the colour plans (style-picker.js) ---------- */
  /** @param {string} id now, a, b or c */
  setStyle(id) { this.styles.set(id); }
}
