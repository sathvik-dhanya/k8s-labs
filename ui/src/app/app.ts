import { Component, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ClusterService } from './cluster.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  host: { '(document:mouseover)': 'hover($event)', '(document:click)': 'hover($event)', '(document:keydown)': 'keys($event)' },
  template: `
    <header class="top">
      <a class="logo" routerLink="/">☸ <span>k8s</span>&nbsp;lab</a>
      <nav>
        <a routerLink="/" routerLinkActive="on" [routerLinkActiveOptions]="{ exact: true }">Home</a>
        <a routerLink="/lessons" routerLinkActive="on">Lessons</a>
        <a routerLink="/playground" routerLinkActive="on">Playground</a>
      </nav>
      <button type="button" class="kbd-btn" aria-label="Keyboard shortcuts" title="Keyboard shortcuts (?)" (click)="help.set(!help())">Keyboard shortcuts</button>
      <div class="status" [class.ok]="cluster.connected()"><i></i><span>{{ cluster.connected() ? 'cluster connected · ' + (cluster.state()?.nodes?.length ?? 0) + ' nodes' : 'connecting…' }}</span></div>
    </header>
    <router-outlet />
    @if (help()) {
      <div class="overlay" (click)="help.set(false)">
        <div class="sheet" role="dialog" aria-label="Keyboard shortcuts" (click)="$event.stopPropagation()">
          <h2>⌨ Keyboard shortcuts</h2>
          <dl>
            <dt><kbd>/</kbd></dt><dd>Search lessons, or jump to the terminal</dd>
            <dt><kbd>t</kbd></dt><dd>Focus the terminal</dd>
            <dt><kbd>↑</kbd> <kbd>↓</kbd></dt><dd>Previous / next command in the terminal</dd>
            <dt><kbd>Enter</kbd></dt><dd>Run the command</dd>
            <dt><kbd>Ctrl</kbd>+<kbd>L</kbd></dt><dd>Clear the terminal</dd>
            <dt><kbd>Esc</kbd></dt><dd>Leave the input or close this window</dd>
            <dt><kbd>?</kbd></dt><dd>Show or hide this help</dd>
          </dl>
          <button type="button" class="btn sm" (click)="help.set(false)">Close</button>
        </div>
      </div>
    }
    @if (tip(); as t) { <div class="tip" [style.left.px]="t.left" [style.top]="t.top" [style.bottom]="t.bottom">{{ t.text }}</div> }`,
})
export class App {
  protected readonly cluster = inject(ClusterService);
  protected readonly help = signal(false);
  protected readonly tip = signal<{ text: string; left: number; top?: string; bottom?: string } | null>(null);

  protected keys(e: KeyboardEvent) {
    const el = e.target as HTMLElement, typing = /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable;
    if (e.key === 'Escape') { if (this.help()) this.help.set(false); else if (typing) el.blur(); return; }
    if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === '?') { this.help.set(!this.help()); e.preventDefault(); return; }
    const focus = (sel: string) => { const t = document.querySelector<HTMLElement>(sel); if (t && t.offsetParent) { t.focus(); e.preventDefault(); } };
    if (e.key === '/') { focus('input.search'); if (document.activeElement?.tagName !== 'INPUT') focus('input.in'); }
    else if (e.key === 't') focus('input.in');
  }

  // explains the words of a command on hover or tap
  protected hover(e: Event) {
    const t = (e.target as HTMLElement).closest?.('.tk') as HTMLElement | null;
    if (!t) { this.tip.set(null); return; }
    const r = t.getBoundingClientRect(), above = r.bottom > innerHeight * 0.6;
    this.tip.set({
      text: t.dataset['tip'] ?? '', left: Math.max(8, Math.min(r.left, innerWidth - 328)),
      top: above ? undefined : r.bottom + 6 + 'px', bottom: above ? innerHeight - r.top + 6 + 'px' : undefined,
    });
  }
}
