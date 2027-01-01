import { Injectable, computed, signal } from '@angular/core';
import { ACCENTS } from './data';
import { parse } from './explain';

export interface Doc { title: string; url: string; }
export interface Step { cmd?: string; file?: string; content?: string[]; why: string; flow?: string; failAt?: number; expectError?: boolean; }
export interface Lesson {
  id: string; title: string; level: string; time: number; blurb: string; intro: string; docs: Doc[]; steps: Step[];
  setup?: { note: string; cmds: string[] };
  n: number; accent: string; part: string;
}
export interface Part { title: string; blurb: string; lessons: Lesson[]; }
export interface Playground { title: string; intro: string; docs: Doc[]; }

@Injectable({ providedIn: 'root' })
export class LessonsService {
  readonly lessons = signal<Lesson[]>([]);
  readonly parts = signal<Part[]>([]);
  readonly playground = signal<Playground | null>(null);
  readonly loaded = signal(false);
  readonly done = signal<Set<string>>(new Set(JSON.parse(localStorage.getItem('done') ?? '[]')));
  readonly meta = computed(() => {
    const m = new Map<string, Step>();
    this.lessons().forEach(l => l.steps.forEach(s => s.cmd && m.set(s.cmd, s)));
    return m;
  });
  // "kubectl get" style pairs the terminal accepts
  readonly allowed = computed(() => {
    const a = new Set<string>();
    this.lessons().forEach(l => l.steps.forEach(s => {
      if (!s.cmd) return;
      const p = parse(s.cmd);
      a.add(`${p.tool} ${p.verb}`);
    }));
    return a;
  });

  constructor() {
    fetch('/lessons.json').then(r => r.json()).then(d => {
      const all: Lesson[] = d.lessons.map((l: Lesson, i: number) => ({ ...l, n: i + 1, accent: ACCENTS[i % ACCENTS.length], part: '' }));
      const parts: Part[] = d.parts.map((p: { title: string; blurb: string; lessons: string[] }) => ({
        title: p.title, blurb: p.blurb,
        lessons: p.lessons.map(id => all.find(l => l.id === id)!),
      }));
      parts.forEach(p => p.lessons.forEach(l => (l.part = p.title)));
      this.lessons.set(all);
      this.parts.set(parts);
      this.playground.set(d.playground);
      this.loaded.set(true);
    });
  }

  find(id: string) { return this.lessons().find(l => l.id === id); }
  commands(l: Lesson) { return l.steps.filter(s => s.cmd); }
  progress(l: Lesson) {
    const cs = this.commands(l), d = this.done();
    return { done: cs.filter(s => d.has(s.cmd!)).length, total: cs.length };
  }
  markDone(cmd: string) {
    const d = new Set(this.done()); d.add(cmd);
    this.done.set(d);
    localStorage.setItem('done', JSON.stringify([...d]));
  }
}
