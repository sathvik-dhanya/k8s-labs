import { Component, ElementRef, afterRenderEffect, inject, input, output, signal, viewChild } from '@angular/core';
import { ClusterService } from '../cluster.service';
import { ClusterView } from './parts';

const KIND_ICON: Record<string, string> = { Node: '🖥', Deployment: '🚀', ReplicaSet: '🧬', Job: '🏁', CronJob: '⏰', HPA: '📈', Service: '🔌', Gateway: '🚦', HTTPRoute: '🛣', PVC: '💾', Pod: '📦', DaemonSet: '👥', StatefulSet: '🗃', NetworkPolicy: '🛡', PDB: '🧱' };
const TAG = { add: 'NEW', chg: 'CHANGED', del: 'GONE' };

@Component({
  selector: 'lab-panel',
  imports: [ClusterView],
  template: `
    <div class="flow">
      @for (s of c.flow(); track $index) {
        @if ($index) { <div class="link" [class.lit]="c.flowOn().includes($index)" [class.go]="c.flowOn().includes($index)"></div> }
        <div class="st" [style.--c]="s.c" [class.on]="c.flowOn().includes($index)" [class.fail]="c.flowFail() === $index">
          <div class="ic">{{ s.ic }}</div><b>{{ s.label }}</b><small>{{ s.sub }}</small>
        </div>
      }
    </div>
    <div class="why">@if (c.why()) { <b>What's happening?</b> {{ c.why() }} } @else { <span class="dim">Run a command and this bar explains what the cluster is doing.</span> }</div>
    <div class="viz">
      @if (c.changes(); as ch) {
        <div class="changes">
          <div class="chg-head">🔍 What changed <small>after <code>{{ ch.label }}</code></small></div>
          @for (r of ch.rows; track r.kind + r.name) {
            <div class="chg-row" [class]="r.t"><span class="tag">{{ tag[r.t] }}</span>
              <span>{{ icon[r.kind] }} {{ r.kind }} <b>{{ r.name }}</b> @if (r.t === 'chg') { <em>{{ r.was }} → {{ r.desc }}</em> } @else if (r.t === 'add') { <em>{{ r.desc }}</em> } @else { <em>removed</em> }</span></div>
          }
          @if (ch.more) { <div class="chg-none">…and {{ ch.more }} more</div> }
          @if (ch.msg) { <div class="chg-none">{{ ch.msg }}</div> }
        </div>
      }
      <h2>Cluster</h2>
      <cluster-view />
    </div>
    <div class="term">
      <div class="term-bar">
        <span>Terminal</span>
        <small [title]="c.allowedList().join('\\n')">Allowed: {{ c.allowedList().length }} command types (hover)</small>
        <button type="button" class="btn sm" [disabled]="c.busy()" [title]="resetTitle()" (click)="reset.emit()">↺ {{ resetLabel() }}</button>
        <button type="button" class="btn sm" (click)="paste()">📋 Paste</button>
        <button type="button" class="btn sm go" (click)="submit()">▶ Go</button>
      </div>
      <pre class="out" #out>@for (l of c.lines(); track $index) {<span [class]="l.cls">{{ l.text }}</span>}</pre>
      <div class="line" [class.busy]="c.busy()"><span>$</span>
        <input class="in" autocomplete="off" autocapitalize="off" spellcheck="false" [value]="text()" [disabled]="c.busy() && !c.playing()"
          (input)="text.set($any($event.target).value)" (keydown)="key($event)" placeholder="kubectl get nodes   (type clear to empty the terminal)" #inp></div>
    </div>`,
})
export class LabPanel {
  protected readonly c = inject(ClusterService);
  readonly resetLabel = input('Restart lesson');
  readonly resetTitle = input('Clean the cluster and set this lesson up again');
  readonly reset = output<void>();
  protected readonly text = signal('');
  protected readonly tag = TAG;
  protected readonly icon = KIND_ICON;
  private readonly out = viewChild.required<ElementRef<HTMLElement>>('out');
  private readonly inp = viewChild.required<ElementRef<HTMLInputElement>>('inp');
  private history: string[] = [];
  private hi = 0;

  constructor() {
    afterRenderEffect(() => { this.c.lines(); const e = this.out().nativeElement; e.scrollTop = e.scrollHeight; });
  }

  protected key(e: KeyboardEvent) {
    if (e.ctrlKey && e.key.toLowerCase() === 'l') { this.c.clear(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { this.hi = Math.max(0, this.hi - 1); this.text.set(this.history[this.hi] ?? ''); e.preventDefault(); }
    else if (e.key === 'ArrowDown') { this.hi = Math.min(this.history.length, this.hi + 1); this.text.set(this.history[this.hi] ?? ''); }
    else if (e.key === 'Enter') this.submit();
  }

  protected async submit() {
    if (this.c.busy()) return;
    if (this.c.playing()) { this.c.print('A lesson is playing. Press ⏹ Stop in the lesson first.\n', 'm'); return; }
    const cmd = this.text().trim();
    this.text.set('');
    if (!cmd) return;
    this.history.push(cmd); this.hi = this.history.length;
    if (cmd === 'clear') { this.c.clear(); return; }
    await this.c.run(cmd);
    this.inp().nativeElement.focus();
  }

  protected async paste() {
    try { this.text.set((await navigator.clipboard.readText()).trim()); }
    catch { this.c.print('Clipboard access was blocked by the browser. Use ⌘/Ctrl+V in the input instead.\n', 'm'); }
    this.inp().nativeElement.focus();
  }
}
