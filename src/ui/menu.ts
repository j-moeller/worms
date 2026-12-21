/* The menu (start screen): a drawer with the pages about the game (the two modes, how to play, about, credits)
 * and Reset progress, which asks for a second tap. */
import { $, on } from '../kit.ts';
import { h } from '../dom.ts';
import type { Kid } from '../dom.ts';
import { boltIco, shapeIcon } from '../icons.ts';
import type { Ui } from './ui.ts';

// icon, short label (game header), long label (how to play)
const LEGEND: Array<[icon: string, short: string, long: string]> = [
  ['printer', 'Printer', 'Printer / IoT'],
  ['router', 'Router', 'Router'],
  ['laptop', 'Laptop', 'Laptop / PC'],
  ['server1', 'Server', 'Server (mail, web, VPN …)'],
  ['server3', 'Backend', 'Backend server: every extra box doubles the compute'],
];
const legend = (short?: boolean) => LEGEND.map(([k, s, l]) => h('span', { class: 'lg' }, shapeIcon(k, 'grey'), short ? s : l));

// the pages' words: bold (b), in a colour (tint), a paragraph (p)
const b = (text: Kid, cls?: string) => h('b', { class: cls }, text);
const tint = (cls: string, text: string) => h('span', { class: cls }, text);
const p = (...kids: Kid[]) => h('p', null, ...kids);
const PAGES: Record<string, [title: string, body: () => Kid]> = {
  modes: ['The two modes', () => [
    p(b('Worm.', 'blood'), " A classic computer worm copies itself from machine to machine without anyone's help. It is built before release and never changes: it can only use the exploits you gave it, and it spreads blindly."),
    p(b('AI-Worm.', 'poison'), ' An AI-worm carries a language model. Every copy can think: look around, choose targets, hide, even find new vulnerabilities. In this mode you play that model, and thinking needs compute.')]],
  how: ['How to play', () => [
    h('div', { class: 'legend-block' }, legend()),
    p('Grey machines are clean; ', b('coloured', 'blood'), ' machines run your worm. The ', b('yellow fill', 'danger'), " of a machine is its suspicion: how close the defenders are to noticing it. Computing raises it, faster on higher settings and on closely watched machines; network activity (exploits, recon, board traffic, mail) adds more. When the machine is full, the defenders take it offline and the copy on it is lost. The ", b('ring'), ' around a selected machine shows its compute setting: one ', tint('poison', 'segment'), ' Low, two Medium, three High. Only ', b('Lie low'), " lowers a machine's suspicion. An ", tint('danger', 'eye'), ' marks a watched segment: suspicion rises faster there.'),
    p('Top left: ', b([boltIco(), ' compute']), " connected right now, and your progress towards the level's goal. Top right: how many copies are running. When the defenders analyse a ", b('strand'), ' of your worm, a countdown with its name appears there; when it runs out, every copy of that strand is deleted. ', b('Mutate'), ' splits a cluster into two new strands: an analysis then only catches one half. Bottom: the defenders\' ', b('alert'), ' level. It never goes back down. Tap it for details.'),
    p(b('Network segments'), ' are the dashed boxes; routers sit between them. ', b('Holes:'), ' every vulnerability your worm knows has its own colour. A small dot on a clean machine means your worm could get in there with it; a hollow dot means the defenders have patched it. The legend at the top counts the machines still open. In AI-worm mode dots only show on machines whose vulnerabilities a copy has discovered, and a cluster only uses the holes it knows itself.'),
    p('Tap a machine to open its menu on the right. ', b('AI-worm:'), ' copies that reach a message board form a ', b('cluster'), ': they share what they know and their compute, and you set one compute level for all of them (Low, Medium, High). A copy without a board is a cluster of one. ', b('Lie low'), ' works per machine; a board that lies low breaks its cluster up until it is done.'),
    p(b('Prompts.', 'idea'), ' A cluster that is waiting for you shows a bubble at its board for a moment, then a small brain badge. Tap one of its machines, pick a class and then any skill your worm has: it happens right away, at that machine or for the whole cluster. An attack asks for its target: tap it on the map. Then the cluster recharges: it gathers the skill\'s cost from its compute before its next prompt; then the bubble comes back. Big skills need more compute in the cluster and recharge longer.'),
    p(b('Skills'), ' come in four classes: attack, stealth, reconnaissance and coordination. Your worm learns them by ', b('Mutate'), ': pick one on the skill tree, and the cluster pays for it with its compute; each one needs the skill before it in the tree. ', b('Skills'), ' on the start screen shows what your worm has. Every skill beyond the six you start with makes your worm heavier: it draws suspicion sooner and copies itself less reliably.'),
    p(b('Red packets', 'poison'), ' are copies sharing compute with their message board: the busier the line, the more compute behind it. Once they know you are there, the defenders\' firewall stops traffic between segments (', b('blue', 'ice'), '); ', b('Exploit firewall'), ' punches a hole.')]],
  about: ['About & research', () => [
    p('This game is an educational project. Links to the institute and its research papers will appear here.'),
    h('p', { class: 'muted mono small' }, '<institute URL> · <paper links> (TBD)')]],
  credits: ['Credits', () => [
    p('Game design & prototype: the project team.'),
    h('p', { class: 'muted small' }, 'Fonts: Inter and JetBrains Mono (SIL Open Font License). Icons: drawn for this game.')]],
};

export class Menu {
  readonly ui: Ui;
  resetArmed: boolean; // Reset progress was tapped once

  /** The menu, not open yet. */
  constructor(ui: Ui) {
    this.ui = ui;
    this.resetArmed = false;
  }

  /** a page of the menu, in a drawer of its own */
  page(title: string, body: Kid) { return this.ui.openDrawer([this.ui.drawerHead(title), h('div', { class: 'dbody' }, body)]); }

  /** opens the menu */
  open() {
    const ui = this.ui;
    const item = (page: string, label: string) => h('button', { class: 'btn', 'data-p': page }, label);
    ui.openDrawer([ui.drawerHead('Menu'), h('div', { class: 'dbody' },
      h('div', { class: 'menu-list' },
        item('modes', 'The two modes'), item('how', 'How to play'), item('about', 'About & research'), item('credits', 'Credits'),
        h('button', { class: 'btn ghost', id: 'reset' }, 'Reset progress')),
      h('p', { class: 'small muted' }, 'Prototype. Everything here is fictional and simplified: no real exploits, no real companies.'))], (el) => {
      on(el, '[data-p]', 'click', (b) => {
        const page = PAGES[b.dataset.p!];
        if (page) this.page(page[0], page[1]());
      });
      $('#reset', el).onclick = (e) => {
        const t = e.target as HTMLElement;
        if (!this.resetArmed) { this.resetArmed = true; t.textContent = 'Tap again to erase all progress'; t.classList.add('primary'); return; }
        ui.resetProgress();
      };
    });
  }
}
