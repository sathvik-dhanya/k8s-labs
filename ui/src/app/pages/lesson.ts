import { Component, OnDestroy, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { LEVEL } from '../data';
import { parse } from '../explain';
import { ClusterService } from '../cluster.service';
import { LessonsService } from '../lessons.service';
import { LabPanel } from '../shared/lab-panel';
import { CmdCode, CopyButton, EditorStep } from '../shared/parts';

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const PLAY_PAUSE = 6000; // time to read the explanation and watch the cluster before the next step

@Component({
  selector: 'app-lesson',
  imports: [RouterLink, LabPanel, CmdCode, CopyButton, EditorStep],
  template: `
    @if (lesson(); as l) {
      <div class="tabs" role="tablist">
        <button type="button" role="tab" [class.on]="tab() === 'learn'" (click)="tab.set('learn')">📖 Lesson</button>
        <button type="button" role="tab" [class.on]="tab() === 'lab'" (click)="tab.set('lab')">🖥 Lab</button>
      </div>
      <div class="split" [attr.data-tab]="tab()" [style.--accent]="l.accent">
        <article class="learn">
          <nav class="crumbs"><a routerLink="/lessons" [queryParams]="{ part: partNo() }">Lessons</a> › <span>{{ l.part }}</span></nav>
          <h1><span class="num">{{ l.n }}</span>{{ l.title }}</h1>
          <p class="tags"><span class="lvl" [style.--c]="level()[1]">{{ level()[0] }}</span><span class="mins">~{{ l.time }} min</span>
            <span class="badge" [class.full]="prog().done === prog().total">{{ prog().done }}/{{ prog().total }} commands</span></p>

          @if (c.prep(); as p) { <div class="prep" [class.ok]="p.ok">{{ p.ok ? '✔' : '⏳' }} {{ p.text }}</div> }

          <p class="intro">{{ l.intro }}</p>
          <div class="lesson-actions">
            <button type="button" class="btn play" [class.on]="c.playing()" [disabled]="(c.busy() && !c.playing()) || !c.prep()?.ok" (click)="play()">{{ c.playing() ? '⏹ Stop' : '▶ Play this lesson' }}</button>
            <span>or copy the commands one by one. Hover or tap a word in a command to see what it means.</span>
          </div>

          @for (s of l.steps; track id() + '/' + $index) {
            @if (s.file) { <editor-step [step]="s" /> }
            @else {
              <div class="step" [class.done]="done().has(s.cmd!)" [class.active]="c.activeCmd() === s.cmd" [id]="'step-' + $index">
                <div class="cmd"><code><cmd-code [cmd]="s.cmd!" /></code><copy-btn [text]="s.cmd!" /></div>
                <small><span class="tick">✔ </span>{{ s.why }}</small>
              </div>
            }
          }

          @if (l.docs.length) {
            <div class="docs">📖 Learn more: @for (d of l.docs; track d.url) { <a [href]="d.url" target="_blank" rel="noopener">{{ d.title }} ↗</a> }</div>
          }

          <div class="finish">
            <button type="button" class="btn" [disabled]="c.busy() || !c.prep()" (click)="finish()">🧹 Finish &amp; clean up</button>
            <span class="dim">Cleans the cluster and takes you back to the lessons.</span>
          </div>
          <a class="btn ghost" routerLink="/lessons" [queryParams]="{ part: partNo() }">← Back to lessons</a>
        </article>
        <section class="lab"><lab-panel resetLabel="Restart lesson" (reset)="restart()" /></section>
      </div>
    } @else if (lessons.loaded()) {
      <main class="page"><h1>Lesson not found</h1><a class="btn" routerLink="/lessons">Back to all lessons</a></main>
    }`,
})
export class LessonPage implements OnDestroy {
  readonly id = input.required<string>();
  protected readonly lessons = inject(LessonsService);
  protected readonly c = inject(ClusterService);
  protected readonly tab = signal<'learn' | 'lab'>('learn');
  protected readonly lesson = computed(() => this.lessons.find(this.id()));
  protected readonly level = computed(() => LEVEL[this.lesson()?.level ?? 'B']);
  protected readonly prog = computed(() => { const l = this.lesson(); return l ? this.lessons.progress(l) : { done: 0, total: 0 }; });
  protected readonly partNo = computed(() => this.lessons.parts().findIndex(p => p.title === this.lesson()?.part) + 1);
  private readonly router = inject(Router);
  protected readonly done = this.lessons.done;
  private stop = false;

  constructor() {
    // entering (or switching) a lesson: clean slate, then whatever the lesson needs
    effect(() => {
      const l = this.lesson();
      if (!l) return;
      untracked(() => { this.stop = true; this.tab.set('learn'); this.c.prepare(l.setup); });
    });
  }

  ngOnDestroy() { this.stop = true; this.c.cleanup(); }

  protected restart() { this.c.prepare(this.lesson()!.setup); }
  protected async finish() { await this.c.cleanup(); this.router.navigate(['/lessons'], { queryParams: { part: this.partNo() } }); }

  protected async play() {
    if (this.c.playing()) { this.stop = true; return; }
    this.stop = false; this.c.playing.set(true);
    const steps = this.lessons.commands(this.lesson()!);
    for (const s of steps) {
      if (this.stop) break;
      const cmd = s.cmd!;
      document.getElementById('step-' + this.lesson()!.steps.indexOf(s))?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      let ok = await this.c.run(cmd);
      if (!ok && parse(cmd).verb === 'logs') { await sleep(3000); ok = await this.c.run(cmd); }
      if (!ok) { this.c.print('Play stopped: that step did not succeed. Fix it, or run the remaining steps yourself.\n', 'm'); break; }
      await sleep(PLAY_PAUSE);
    }
    this.c.playing.set(false);
  }
}
