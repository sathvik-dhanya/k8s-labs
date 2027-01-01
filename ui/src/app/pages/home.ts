import { Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LEVEL } from '../data';
import { Lesson, LessonsService } from '../lessons.service';

@Component({
  selector: 'lesson-card',
  imports: [RouterLink],
  template: `
    <div class="lcard" [style.--accent]="lesson().accent">
      <span class="num">{{ lesson().n }}</span>
      <span class="ltitle">{{ lesson().title }}</span>
      <p class="ldesc">{{ lesson().blurb }}</p>
      <span class="meta">
        <span class="lvl" [style.--c]="level()[1]">{{ level()[0] }}</span>
        <span class="mins">~{{ lesson().time }} min</span>
        <span class="badge" [class.full]="p().done === p().total">{{ p().done }}/{{ p().total }}</span>
        <a class="btn sm go" [routerLink]="['/lessons', lesson().id]">Start →</a>
      </span>
    </div>`,
})
export class LessonCard {
  readonly lesson = input.required<Lesson>();
  private readonly lessons = inject(LessonsService);
  protected readonly level = computed(() => LEVEL[this.lesson().level]);
  protected readonly p = computed(() => this.lessons.progress(this.lesson()));
}

@Component({
  selector: 'app-home',
  imports: [RouterLink, LessonCard],
  template: `
    <main class="page">
      <section class="hero">
        <p class="eyebrow">Hands-on, in your browser, on your laptop</p>
        <h1>Learn Kubernetes &amp; Helm <em>by doing</em></h1>
        <p class="lead">Type real <code>kubectl</code> and <code>helm</code> commands against a real k3d cluster and watch pods, ReplicaSets and Services react live. Every lesson starts from a clean cluster and cleans up after itself.</p>
      </section>

      <section class="cards">
        <div class="card c1"><h3>🎯 Who is this for?</h3><p>Engineers who are new to Kubernetes or Helm, or who want a safe place to build intuition: developers, QA, support, and anyone who has copied <code>kubectl</code> commands without knowing what they do.</p></div>
        <div class="card c2"><h3>🧪 What is it?</h3><p>A guided, Katacoda-style lab. Each lesson has short explanations and commands you copy into the built-in terminal. No slides, no simulations: the cluster is real, and disposable.</p></div>
        <div class="card c3"><h3>👀 See what happens</h3><p>An animated view shows each command travelling from your terminal through the API server to the nodes, and the cluster diagram updates as pods start, scale and terminate.</p></div>
        <div class="card c4"><h3>🧭 How it works</h3><p>Pick a lesson. The lab prepares what it needs, you copy commands into the terminal, and when you leave it cleans up. Finish with the Playground to experiment freely.</p></div>
      </section>

      <section class="course">
        <h2>The course in five parts</h2>
        <div class="parts-grid">
          @for (part of lessons.parts(); track part.title; let i = $index) {
            <div class="pcard">
              <span class="part-no">Part {{ i + 1 }}</span>
              <h3>{{ part.title }}</h3>
              <p>{{ part.blurb }}</p>
              <small class="dim">{{ part.lessons.length }} lessons</small>
              <a class="btn sm go" routerLink="/lessons" [queryParams]="{ part: i + 1 }">Start →</a>
            </div>
          }
          <div class="pcard">
            <span class="part-no">Part 5</span>
            <h3>Playground</h3>
            <p>A free, clean cluster to experiment on. Run anything from the course with your own names, images and flags.</p>
            <a class="btn sm go" routerLink="/playground">Open →</a>
          </div>
        </div>
      </section>
      <p class="foot">Nothing here touches a real environment: the lab only talks to the local k3d cluster.</p>
    </main>`,
})
export class Home { protected readonly lessons = inject(LessonsService); }

@Component({
  selector: 'app-lessons',
  imports: [LessonCard, RouterLink],
  template: `
    <main class="page">
      <div class="page-head">
        <h1>{{ partTitle() ?? 'Lessons' }}</h1>
        @if (partTitle()) { <p><a routerLink="/lessons">← Show all parts</a></p> }
        <p class="lead">{{ total().done }} of {{ total().total }} commands completed across {{ lessons.lessons().length }} lessons.</p>
        <div class="progress"><div [style.width.%]="total().total ? 100 * total().done / total().total : 0"></div></div>
        <input class="search" type="search" placeholder="🔍 Search lessons (e.g. rollback, secret)" autocomplete="off" [value]="q()" (input)="q.set($any($event.target).value)">
      </div>
      @for (part of shown(); track part.title) {
        <div class="part">
          <div class="part-head"><h3>{{ part.title }}</h3><p>{{ part.blurb }}</p></div>
          <div class="lgrid">@for (l of part.lessons; track l.id) { <lesson-card [lesson]="l" /> }</div>
        </div>
      } @empty { <p class="dim">No lesson matches “{{ q() }}”.</p> }
    </main>`,
})
export class LessonsPage {
  protected readonly lessons = inject(LessonsService);
  readonly part = input<string>();
  protected readonly q = signal('');
  protected readonly partTitle = computed(() => { const n = Number(this.part()); return n >= 1 ? this.lessons.parts()[n - 1]?.title : undefined; });
  protected readonly total = computed(() => {
    let done = 0, total = 0;
    for (const l of this.lessons.lessons()) { const p = this.lessons.progress(l); done += p.done; total += p.total; }
    return { done, total };
  });
  protected readonly shown = computed(() => {
    const q = this.q().trim().toLowerCase();
    const n = Number(this.part());
    return this.lessons.parts()
      .filter((_, i) => !(n >= 1 && this.lessons.parts()[n - 1]) || i === n - 1)
      .map(p => ({ ...p, lessons: p.lessons.filter(l => !q || (l.title + ' ' + l.intro + ' ' + l.steps.map(s => (s.cmd ?? s.file) + ' ' + s.why).join(' ')).toLowerCase().includes(q)) }))
      .filter(p => p.lessons.length);
  });
}
