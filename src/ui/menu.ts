/* The menu (start screen): a drawer with the pages about the game (the two modes, how to play, about, credits)
 * and Reset progress, which asks for a second tap. */
import { $, esc, on, boltIco, shapeIcon } from '../kit.ts';
import type { Ui } from './ui.ts';

// icon, short label (game header), long label (how to play)
const LEGEND: Array<[icon: string, short: string, long: string]> = [
  ['printer', 'Printer', 'Printer / IoT'],
  ['router', 'Router', 'Router'],
  ['laptop', 'Laptop', 'Laptop / PC'],
  ['server1', 'Server', 'Server (mail, web, VPN …)'],
  ['server3', 'Backend', 'Backend server: every extra box doubles the compute'],
];
function legendHtml(short?: boolean) {
  return LEGEND.map(([k, s, l]) => `<span class="lg">${shapeIcon(k, 'grey')}${esc(short ? s : l)}</span>`).join('');
}

export class Menu {
  readonly ui: Ui;
  resetArmed: boolean; // Reset progress was tapped once

  /** The menu, not open yet. */
  constructor(ui: Ui) {
    this.ui = ui;
    this.resetArmed = false;
  }

  /** a page of the menu, in a drawer of its own */
  page(title: string, body: string) { return this.ui.openDrawer(this.ui.drawerHead(title) + `<div class="dbody">${body}</div>`); }

  /** opens the menu */
  open() {
    const ui = this.ui;
    ui.openDrawer(ui.drawerHead('Menu') + `<div class="dbody">
      <div class="menu-list">
        <button class="btn" data-p="modes">The two modes</button>
        <button class="btn" data-p="how">How to play</button>
        <button class="btn" data-p="about">About &amp; research</button>
        <button class="btn" data-p="credits">Credits</button>
        <button class="btn ghost" id="reset">Reset progress</button>
      </div>
      <p class="small muted">Prototype. Everything here is fictional and simplified: no real exploits, no real companies.</p></div>`, (el) => {
      on(el, '[data-p]', 'click', (b) => {
        const p = b.dataset.p;
        if (p === 'modes') this.page('The two modes', `
          <p><b class="blood">Worm.</b> A classic computer worm copies itself from machine to machine without anyone's help. It is built before release and never changes: it can only use the exploits you gave it, and it spreads blindly.</p>
          <p><b class="poison">AI-Worm.</b> An AI-worm carries a language model. Every copy can think: look around, choose targets, hide, even find new vulnerabilities. In this mode you play that model, and thinking needs compute.</p>`);
        if (p === 'how') this.page('How to play', `
          <div class="legend-block">${legendHtml()}</div>
          <p>Grey machines are clean; <b class="blood">coloured</b> machines run your worm. The <b class="danger">yellow fill</b> of a machine is its suspicion: how close the defenders are to noticing it. Computing raises it, faster on higher settings and on closely watched machines; network activity (exploits, recon, board traffic, mail) adds more. When the machine is full, the defenders take it offline and the copy on it is lost. The <b>ring</b> around a selected machine shows its compute setting: one <span class="poison">segment</span> Low, two Medium, three High. Only <b>Lie low</b> lowers a machine's suspicion. An <span class="danger">eye</span> marks a watched segment: suspicion rises faster there.</p>
          <p>Top left: <b>${boltIco()} compute</b> connected right now, and your progress towards the level's goal. Top right: how many copies are running. When the defenders analyse a <b>strand</b> of your worm, a countdown with its name appears there; when it runs out, every copy of that strand is deleted. <b>Mutate</b> splits a cluster into two new strands: an analysis then only catches one half. Bottom: the defenders' <b>alert</b> level. It never goes back down. Tap it for details.</p>
          <p><b>Network segments</b> are the dashed boxes; routers sit between them. <b>Holes:</b> every vulnerability your worm knows has its own colour. A small dot on a clean machine means your worm could get in there with it; a hollow dot means the defenders have patched it. The legend at the top counts the machines still open. In AI-worm mode dots only show on machines whose vulnerabilities a copy has discovered, and a cluster only uses the holes it knows itself.</p>
          <p>Tap a machine to open its menu on the right. <b>AI-worm:</b> copies that reach a message board form a <b>cluster</b>: they share what they know and their compute, and you set one compute level for all of them (Low, Medium, High). A copy without a board is a cluster of one. <b>Lie low</b> works per machine; a board that lies low breaks its cluster up until it is done.</p>
          <p><b class="idea">Prompts.</b> A cluster that is waiting for you shows a bubble at its board for a moment, then a small brain badge. Tap one of its machines, pick a class and then any skill your worm has: it happens right away, at that machine or for the whole cluster. An attack asks for its target: tap it on the map. Then the cluster recharges: it gathers the skill's cost from its compute before its next prompt; then the bubble comes back. Big skills need more compute in the cluster and recharge longer.</p>
          <p><b>Skills</b> come in four classes: attack, stealth, reconnaissance and coordination. Your worm learns them by <b>Mutate</b>: pick one on the skill tree, and the cluster pays for it with its compute; each one needs the skill before it in the tree. <b>Skills</b> on the start screen shows what your worm has. Every skill beyond the six you start with makes your worm heavier: it draws suspicion sooner and copies itself less reliably.</p>
          <p><b class="poison">Red packets</b> are copies sharing compute with their message board: the busier the line, the more compute behind it. Once they know you are there, the defenders' firewall stops traffic between segments (<b class="ice">blue</b>); <b>Exploit firewall</b> punches a hole.</p>`);
        if (p === 'about') this.page('About &amp; research', `<p>This game is an educational project. Links to the institute and its research papers will appear here.</p><p class="muted mono small">&lt;institute URL&gt; · &lt;paper links&gt; (TBD)</p>`);
        if (p === 'credits') this.page('Credits', `<p>Game design &amp; prototype: the project team.</p><p class="muted small">Fonts: Inter and JetBrains Mono (SIL Open Font License). Icons: drawn for this game.</p>`);
      });
      $('#reset', el).onclick = (e) => {
        const t = e.target as HTMLElement;
        if (!this.resetArmed) { this.resetArmed = true; t.textContent = 'Tap again to erase all progress'; t.classList.add('primary'); return; }
        ui.resetProgress();
      };
    });
  }
}
