import { Component, OnDestroy, inject, signal } from '@angular/core';
import { ClusterService } from '../cluster.service';
import { LessonsService } from '../lessons.service';
import { LabPanel } from '../shared/lab-panel';

@Component({
  selector: 'app-playground',
  imports: [LabPanel],
  template: `
    <div class="tabs" role="tablist">
      <button type="button" role="tab" [class.on]="tab() === 'learn'" (click)="tab.set('learn')">📖 Guide</button>
      <button type="button" role="tab" [class.on]="tab() === 'lab'" (click)="tab.set('lab')">🖥 Lab</button>
    </div>
    @if (lessons.playground(); as pg) {
      <div class="split" [attr.data-tab]="tab()" style="--accent:#f472b6">
        <article class="learn">
          <h1><span class="num">🧪</span>{{ pg.title }}</h1>
          @if (c.prep(); as p) { <div class="prep" [class.ok]="p.ok">{{ p.ok ? '✔' : '⏳' }} {{ p.text }}</div> }
          <p class="intro">{{ pg.intro }}</p>
          <div class="verbs">@for (v of c.allowedList(); track v) { <span>{{ v }}</span> }</div>
          <div class="docs">📖 Learn more: @for (d of pg.docs; track d.url) { <a [href]="d.url" target="_blank" rel="noopener">{{ d.title }} ↗</a> }</div>
        </article>
        <section class="lab"><lab-panel resetLabel="Reset cluster" resetTitle="Remove everything you created and start clean" (reset)="c.prepare()" /></section>
      </div>
    }`,
})
export class PlaygroundPage implements OnDestroy {
  protected readonly lessons = inject(LessonsService);
  protected readonly c = inject(ClusterService);
  protected readonly tab = signal<'learn' | 'lab'>('learn');
  constructor() { this.c.prepare(); }
  ngOnDestroy() { this.c.cleanup(); }
}
