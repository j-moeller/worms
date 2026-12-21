/* Rules for the gestures: which machines take a hold or a swipe, how long a hold charges, and when the map takes
 * no gesture at all (a mode on the stack turns gestures off: the opening, a dialog, inside a machine, the zoom).
 * The gesture machine asks; the game's state and the setting (config.hold) answer. */

import type { Skills } from './skills.ts';
import type { GameState } from './state.ts';
import type { GameConfig, NodeId, Parts } from '../types.ts';

export class Rules {
  static readonly key = 'rules';
  static readonly needs = ['state', 'config', 'skills'] as const;
  /** how long a hold charges after it starts (ms), by what a hold does */
  static readonly HOLD_MS: Record<GameConfig['hold'], number> = { zoom: 700, fan: 360 };

  readonly state: GameState;
  readonly config: GameConfig;
  readonly skills: Skills;

  constructor({ state, config, skills }: Pick<Parts, 'state' | 'config' | 'skills'>) {
    this.state = state;
    this.config = config;
    this.skills = skills;
  }

  blocked(): boolean { return !this.state.allows('gestures'); }

  canHold(id: NodeId): boolean { return this.state.q.isCopy(id) && (this.config.hold === 'fan' ? this.state.isAI && this.skills.has(id) : true); }

  canSwipe(id: NodeId): boolean { return this.state.isAI && this.state.q.isCopy(id); }

  /** id: the copy held (every copy charges alike) */
  holdTime(id?: NodeId): number { return Rules.HOLD_MS[this.config.hold] || 600; }
}
