import { Injectable, computed, inject, signal } from '@angular/core';
import { FLOWS, GENERIC, STAGES, Stage } from './data';
import { LessonsService } from './lessons.service';
import { parse, pathFor, tokens } from './explain';

export interface Pod { name: string; status: string; ready: boolean; node: string; image: string; restarts: number; claims: string[]; labels: Record<string, string>; }
export interface Node { name: string; ready: boolean; unschedulable: boolean; taints: string[]; labels: Record<string, string>; }
export interface ClusterState {
  nodes: Node[]; pods: Pod[]; deployments: any[]; replicasets: any[]; services: any[]; jobs: any[]; cronjobs: any[];
  pvcs: any[]; hpas: any[]; gateways: any[]; routes: any[];
  daemonsets: any[]; statefulsets: any[]; netpols: any[]; pdbs: any[];
}
export interface Line { text: string; cls: string; }
export interface Row { t: 'add' | 'chg' | 'del'; kind: string; name: string; desc: string; was?: string; }

export class EditorRef {
  readonly saved = signal(false);
  touched = 0;
  constructor(readonly file: string, readonly text = signal('')) {}
}

const KIND_ORDER = ['Node', 'Deployment', 'DaemonSet', 'StatefulSet', 'ReplicaSet', 'Job', 'CronJob', 'HPA', 'PDB', 'Service', 'Gateway', 'HTTPRoute', 'NetworkPolicy', 'PVC', 'Pod'];
const short = (n: string) => n.replace('k3d-k8s-lab-', '');
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const post = (url: string, body: unknown) => fetch(url, { method: 'POST', body: JSON.stringify(body) }).then(r => r.json());
const INTRO = 'Copy a command from the lesson, paste it here (⌘/Ctrl+V or the Paste button) and press Enter or Go.\nTip: type clear and press Enter to empty the terminal.\n';

@Injectable({ providedIn: 'root' })
export class ClusterService {
  private readonly lessons = inject(LessonsService);
  readonly state = signal<ClusterState | null>(null);
  readonly connected = signal(false);
  readonly lines = signal<Line[]>([{ text: INTRO, cls: 'm' }]);
  readonly pending = signal(0);
  readonly busy = computed(() => this.pending() > 0);
  readonly playing = signal(false);
  readonly prep = signal<{ ok: boolean; text: string } | null>(null);
  readonly why = signal('');
  readonly flow = signal<Stage[]>(STAGES);
  readonly flowOn = signal<number[]>([]);
  readonly flowFail = signal(-1);
  readonly activeCmd = signal('');
  readonly changes = signal<{ label: string; rows: Row[]; more: number; msg: string } | null>(null);
  readonly editors: EditorRef[] = [];
  private queue: Promise<unknown> = Promise.resolve();
  private timers: ReturnType<typeof setTimeout>[] = [];
  private chg: { label: string; base: Map<string, any>; t: number } | null = null;
  private dirty = false;
  private gen = 0;

  constructor() {
    this.refresh();
    setInterval(() => this.refresh(), 1500);
    // closing the tab mid-lesson still cleans up
    addEventListener('pagehide', () => { if (this.dirty) navigator.sendBeacon('/api/reset', '{}'); });
  }

  print(text: string, cls = '') { this.lines.update(l => [...l, { text, cls }]); }
  clear() { this.lines.set([]); }
  private enqueue<T>(fn: () => Promise<T>): Promise<T> {
    this.pending.update(n => n + 1);
    const p = this.queue.then(fn);
    this.queue = p.catch(() => undefined).then(() => this.pending.update(n => n - 1));
    return p;
  }

  async refresh() {
    try {
      const s = await fetch('/api/state').then(r => r.json());
      if (s.error) return;
      this.connected.set(true);
      this.state.set(s);
      this.updateChanges(s);
    } catch { this.connected.set(false); }
  }

  /* ----- lesson lifecycle: clean slate, then what the lesson needs ----- */
  prepare(setup?: { note: string; cmds: string[] }) {
    this.gen++;
    return this.enqueue(async () => {
      this.prep.set({ ok: false, text: 'Preparing the cluster…' });
      this.dirty = true;
      this.print('── Preparing a clean cluster for this lesson ──\n', 'm');
      await post('/api/reset', {});
      for (const cmd of setup?.cmds ?? []) {
        this.print(`$ ${cmd}\n`, 'c');
        const r = await post('/api/run', { cmd });
        this.print(r.output + (r.output.endsWith('\n') ? '' : '\n'), 'o' + (r.code ? ' e' : ''));
      }
      this.resetViews();
      this.prep.set({ ok: true, text: setup?.note ?? 'The cluster is clean: nothing from earlier lessons is left over.' });
      await this.refresh();
    });
  }

  cleanup() {
    const g = this.gen;
    return this.enqueue(async () => {
      if (g !== this.gen) return; // a newer lesson already started; it cleans first anyway
      await post('/api/reset', {});
      this.dirty = false;
      this.prep.set(null);
      this.resetViews();
      this.print('── Lesson finished: cluster cleaned up ──\n', 'm');
      await this.refresh();
    });
  }

  private resetViews() {
    this.timers.forEach(clearTimeout);
    this.flow.set(STAGES); this.flowOn.set([]); this.flowFail.set(-1); this.activeCmd.set('');
    this.why.set(''); this.chg = null; this.changes.set(null);
  }

  /* ----- running commands ----- */
  allowedList() { return [...this.lessons.allowed()].sort(); }

  async run(cmd: string): Promise<boolean> {
    const { tool, verb } = parse(cmd);
    if (!['kubectl', 'helm'].includes(tool) || !this.lessons.allowed().has(`${tool} ${verb}`)) {
      this.print(`$ ${cmd}\n`, 'c');
      this.print(`Not part of the course. Allowed commands:\n  ${this.allowedList().join('\n  ')}\n`, 'm');
      return false;
    }
    return this.enqueue(() => this.exec(cmd));
  }

  private async exec(cmd: string): Promise<boolean> {
    const { verb } = parse(cmd), m = this.lessons.meta().get(cmd);
    this.print(`$ ${cmd}\n`, 'c');
    this.activeCmd.set(cmd);
    this.why.set(m?.why ?? GENERIC[verb] ?? 'Watch the diagram as the cluster reacts.');
    await this.autosave(cmd);
    await this.beginChanges(cmd);
    const path = this.playFlow(cmd, m?.flow);
    let r: { output: string; code: number };
    try { r = await post('/api/run', { cmd }); } catch { r = { output: 'Could not reach the lab server.\n', code: 1 }; }
    await sleep((path.length - 1) * 380 + 200);
    this.print(r.output + (r.output.endsWith('\n') ? '' : '\n'), 'o' + (r.code ? ' e' : ''));
    if (r.code) {
      this.timers.forEach(clearTimeout);
      if (m?.failAt != null) this.flowOn.set(path.filter(i => i <= m.failAt!));
      this.flowFail.set(Math.max(-1, ...this.flowOn()));
    }
    const ok = m?.expectError ? r.code !== 0 : r.code === 0;
    if (ok) this.lessons.markDone(cmd);
    this.refresh(); setTimeout(() => this.refresh(), 1000);
    return ok;
  }

  private playFlow(cmd: string, flow?: string): number[] {
    this.timers.forEach(clearTimeout); this.timers = [];
    const stages = (flow ? FLOWS[flow] : STAGES).map((s, i) => i === 0 && parse(cmd).tool === 'helm' ? { ...s, ic: '⛵', label: 'Helm', sub: 'renders chart to YAML' } : s);
    this.flow.set(stages); this.flowOn.set([]); this.flowFail.set(-1);
    const path = pathFor(cmd, flow);
    path.forEach((idx, n) => this.timers.push(setTimeout(() => this.flowOn.update(a => [...a, idx]), n * 380)));
    return path;
  }

  /* ----- editor files ----- */
  async saveFile(e: EditorRef) {
    const t = e.text();
    const r = await post('/api/file', { path: e.file, content: t.endsWith('\n') ? t : t + '\n' });
    if (!r.code) e.saved.set(true);
  }
  // files a command names (or that live in a directory it names) are saved first, so you never apply stale content
  private async autosave(cmd: string) {
    const paths = tokens(cmd).map(x => x.replace(/^["']|["']$/g, '')).filter(x => x.startsWith('/work') && x !== '/work');
    for (const p of paths) {
      const files = [...new Set(this.editors.filter(e => e.file === p || e.file.startsWith(p.replace(/\/$/, '') + '/')).map(e => e.file))];
      for (const f of files) {
        const c = this.editors.filter(e => e.file === f);
        await this.saveFile(c.reduce((a, b) => (b.touched > a.touched ? b : a)));
      }
    }
  }

  /* ----- "What changed" ----- */
  private snap(s: ClusterState) {
    const m = new Map<string, any>(), add = (kind: string, name: string, desc: string) => m.set(kind + '/' + name, { kind, name, desc });
    s.nodes.forEach(n => add('Node', short(n.name), [n.ready ? 'Ready' : 'NotReady', n.unschedulable && 'scheduling disabled', ...n.taints.map(t => 'taint ' + t),
      ...Object.entries(n.labels).map(([k, v]) => `label ${k}=${v}`)].filter(Boolean).join(', ')));
    s.deployments.forEach(d => add('Deployment', d.name, `${d.ready}/${d.want} ready`));
    s.daemonsets.forEach(d => add('DaemonSet', d.name, `${d.ready}/${d.want} ready`));
    s.statefulsets.forEach(d => add('StatefulSet', d.name, `${d.ready}/${d.want} ready`));
    s.netpols.forEach(n => add('NetworkPolicy', n.name, `only ${n.from.map((f: any) => Object.entries(f).map(([k, v]) => k + '=' + v).join(',')).join(' or ') || 'nobody'} may connect`));
    s.pdbs.forEach(p => add('PDB', p.name, `${p.allowed} disruption(s) allowed`));
    s.replicasets.forEach(r => add('ReplicaSet', r.name, `wants ${r.want} pod(s)`));
    s.pods.forEach(p => add('Pod', p.name, `${p.status === 'Running' && !p.ready ? 'Running, not ready' : p.status}${p.node ? ' on ' + short(p.node) : ''}${p.restarts ? ` · restarted ${p.restarts}x` : ''}`));
    s.services.forEach(v => add('Service', v.name, `${v.type} :${v.port}`));
    s.jobs.forEach(j => add('Job', j.name, `${j.done}/${j.want} completed${j.failed ? `, ${j.failed} failed` : ''}`));
    s.cronjobs.forEach(c => add('CronJob', c.name, `${c.schedule}${c.suspended ? ', suspended' : ''}`));
    s.pvcs.forEach(p => add('PVC', p.name, `${p.phase}, ${p.size}`));
    s.hpas.forEach(h => add('HPA', h.name, `${h.current} → ${h.desired} replicas, CPU ${h.cpu == null ? 'unknown' : h.cpu + '%'}`));
    s.gateways.forEach(g => add('Gateway', g.name, g.programmed ? 'Programmed' : 'not ready yet'));
    s.routes.forEach(r => add('HTTPRoute', r.name, `${r.accepted ? 'Accepted' : 'not accepted'}, ${r.backends.map((b: any) => `${b.name}:${b.weight}`).join(' / ')}`));
    return m;
  }

  private async beginChanges(label: string) {
    let s = this.state();
    try { const r = await fetch('/api/state').then(x => x.json()); if (!r.error) s = r; } catch { /* keep the last known state */ }
    this.chg = { label, base: s ? this.snap(s) : new Map(), t: Date.now() };
    this.changes.set({ label, rows: [], more: 0, msg: 'Watching the cluster…' });
  }

  private updateChanges(s: ClusterState) {
    const c = this.chg;
    if (!c || Date.now() - c.t > 120000) return;
    const now = this.snap(s), rows: Row[] = [];
    for (const [k, v] of now) { const o = c.base.get(k); if (!o) rows.push({ t: 'add', ...v } as Row); else if (o.desc !== v.desc) rows.push({ t: 'chg', ...v, was: o.desc } as Row); }
    for (const [k, v] of c.base) if (!now.has(k)) rows.push({ t: 'del', ...v } as Row);
    rows.sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind));
    const MAX = 12;
    const msg = rows.length ? '' : Date.now() - c.t < 2500 ? 'Watching the cluster…'
      : 'Nothing in the cluster changed. Commands that only read (get, describe, logs…) never modify anything.';
    this.changes.set({ label: c.label, rows: rows.slice(0, MAX), more: Math.max(0, rows.length - MAX), msg });
  }
}
