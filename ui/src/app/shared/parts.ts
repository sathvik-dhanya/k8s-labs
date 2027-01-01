import { NgTemplateOutlet } from '@angular/common';
import { Component, Directive, ElementRef, OnDestroy, OnInit, computed, effect, inject, input, signal } from '@angular/core';
import { PALETTE } from '../data';
import { explainCommand } from '../explain';
import { ClusterService, EditorRef, Pod } from '../cluster.service';
import { Step } from '../lessons.service';

@Component({
  selector: 'copy-btn',
  template: `<button type="button" class="btn sm" [class.copied]="ok()" (click)="copy()">{{ ok() ? '✓ Copied' : '📋 Copy' }}</button>`,
})
export class CopyButton {
  readonly text = input.required<string>();
  readonly ok = signal(false);
  async copy() {
    try { await navigator.clipboard.writeText(this.text()); }
    catch {
      const a = document.createElement('textarea'); a.value = this.text(); document.body.appendChild(a); a.select();
      document.execCommand('copy'); a.remove();
    }
    this.ok.set(true);
    setTimeout(() => this.ok.set(false), 1200);
  }
}

@Component({
  selector: 'cmd-code',
  template: `@for (t of toks(); track $index) {<span class="tk" [class]="t.cls" [attr.data-tip]="t.tip">{{ t.text }}</span>{{ ' ' }}}`,
})
export class CmdCode {
  readonly cmd = input.required<string>();
  readonly toks = computed(() => explainCommand(this.cmd()));
}

@Directive({ selector: '[flash]' })
export class Flash {
  readonly flash = input<string>();
  private first = true;
  constructor() {
    const el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    effect(() => {
      this.flash();
      if (this.first) { this.first = false; return; }
      el.classList.add('flash');
      setTimeout(() => el.classList.remove('flash'), 900);
    });
  }
}

@Component({
  selector: 'editor-step',
  imports: [CopyButton],
  template: `
    <div class="step editor">
      <div class="fname">📝 <code>{{ step().file }}</code><span class="sp"></span>
        <copy-btn [text]="ref.text()" /><button type="button" class="btn sm" (click)="cluster.saveFile(ref)">💾 Save</button></div>
      <div class="howto">This is a file. Read it, change it if you like, then press <b>Save</b>. The next command uses it (it is also saved automatically when you run that command).</div>
      <textarea spellcheck="false" [rows]="rows()" [value]="ref.text()" (input)="edit($event)" (focus)="touch()"></textarea>
      <small>@if (ref.saved()) {<span class="saved">✔ Saved. </span>}{{ step().why }}</small>
    </div>`,
})
export class EditorStep implements OnInit, OnDestroy {
  readonly step = input.required<Step>();
  protected readonly cluster = inject(ClusterService);
  protected ref!: EditorRef;
  protected rows = computed(() => (this.ref?.text() ?? '').split('\n').length + 1);
  ngOnInit() {
    const s = this.step();
    this.ref = new EditorRef(s.file!, signal(s.content!.join('\n')));
    this.cluster.editors.push(this.ref);
  }
  ngOnDestroy() { this.cluster.editors.splice(this.cluster.editors.indexOf(this.ref), 1); }
  touch() { this.ref.touched = Date.now(); }
  edit(e: Event) { this.touch(); this.ref.saved.set(false); this.ref.text.set((e.target as HTMLTextAreaElement).value); }
}

const colorOf = (name: string) => {
  let h = 0; for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return PALETTE[Math.abs(h) % PALETTE.length];
};
const appOf = (p: Pod) => p.labels['app'] || p.labels['run'] || p.labels['job-name'] || p.name.replace(/-[a-z0-9]+(-[a-z0-9]+)?$/, '');

@Component({
  selector: 'cluster-view',
  imports: [Flash, NgTemplateOutlet],
  template: `
    @if (s(); as s) {
      <div class="legend"><span><i class="g"></i>Running</span><span><i class="a"></i>Starting</span><span><i class="d"></i>Running but not ready</span><span><i class="b"></i>Completed</span><span><i class="r"></i>Error</span><span>Each colour of pod is a different app</span></div>
      <div class="nodes">
        @for (n of s.nodes; track n.name) {
          <div class="node" animate.enter="enter" animate.leave="leave" [class.notready]="!n.ready" [class.cp]="n.name.includes('server')" [class.cordoned]="n.unschedulable">
            <h3>🖥 {{ short(n.name) }}</h3>
            @if (n.unschedulable || n.taints.length || labels(n).length) {
              <div class="badges">
                @if (n.unschedulable) { <span class="nb cord">🚧 SchedulingDisabled</span> }
                @for (t of n.taints; track t) { <span class="nb taint">☣ {{ t }}</span> }
                @for (l of labels(n); track l) { <span class="nb lab">🏷 {{ l }}</span> }
              </div>
            }
            <div class="pods">
              @for (p of byNode().get(n.name) ?? []; track p.name) { <ng-container *ngTemplateOutlet="pod; context: { $implicit: p }" /> }
            </div>
          </div>
        }
      </div>
      @if (unscheduled().length) {
        <div class="unsched"><h3>⏳ Waiting to be scheduled</h3>
          <div class="pods">@for (p of unscheduled(); track p.name) { <ng-container *ngTemplateOutlet="pod; context: { $implicit: p }" /> }</div></div>
      }
      <div class="two">
        <div><h2>Workloads &amp; Jobs</h2>
          <div class="stack">
            @for (d of s.deployments; track d.name) {
              <div class="wl" animate.enter="enter" animate.leave="leave" [class.ok]="d.ready === d.want" [style.--c]="color(d.labels['app'] || d.name)" [flash]="d.ready + '/' + d.want">
                <h4>📦 {{ d.name }}<span>{{ d.ready }}/{{ d.want }} ready</span></h4>
                <div class="bar"><div [style.width.%]="d.want ? min(100, 100 * d.ready / d.want) : 100"></div></div>
                @for (r of rsOf(d.name); track r.name) { <div class="rs">ReplicaSet <em>{{ r.hash }}</em> {{ r.img }} → {{ r.mine }}/{{ r.want }} pods</div> }
              </div>
            }
            @for (d of s.daemonsets; track d.name) {
              <div class="wl" animate.enter="enter" animate.leave="leave" [class.ok]="d.ready === d.want && d.want > 0" [style.--c]="color(d.labels['app'] || d.name)" [flash]="d.ready + '/' + d.want">
                <h4>👥 DaemonSet {{ d.name }}<span>{{ d.ready }}/{{ d.want }} ready</span></h4>
                <div class="rs">one pod on every node</div>
              </div>
            }
            @for (d of s.statefulsets; track d.name) {
              <div class="wl" animate.enter="enter" animate.leave="leave" [class.ok]="d.ready === d.want" [style.--c]="color(d.labels['app'] || d.name)" [flash]="d.ready + '/' + d.want">
                <h4>🗃 StatefulSet {{ d.name }}<span>{{ d.ready }}/{{ d.want }} ready</span></h4>
                <div class="rs">stable names {{ d.name }}-0, {{ d.name }}-1… created in order</div>
              </div>
            }
            @for (p of s.pdbs; track p.name) {
              <div class="wl" animate.enter="enter" animate.leave="leave" [class.ok]="p.allowed > 0" style="--c:#f87171" [flash]="'' + p.allowed">
                <h4>🧱 PDB {{ p.name }}<span>{{ p.min != null ? 'min ' + p.min + ' available' : 'max ' + p.max + ' unavailable' }}</span></h4>
                <div class="rs">{{ p.healthy }}/{{ p.expected }} healthy → <em>{{ p.allowed }}</em> pod(s) may be evicted now</div>
              </div>
            }
            @for (j of s.jobs; track j.name) {
              <div class="wl" animate.enter="enter" animate.leave="leave" [class.ok]="j.done >= j.want" [style.--c]="color(j.name)">
                <h4>🏁 Job {{ j.name }}<span>{{ j.done }}/{{ j.want }} completed@if (j.active) { · {{ j.active }} running }@if (j.failed) { · {{ j.failed }} failed }</span></h4>
                <div class="bar"><div [style.width.%]="j.want ? min(100, 100 * j.done / j.want) : 100"></div></div>
              </div>
            }
            @for (c of s.cronjobs; track c.name) {
              <div class="wl" animate.enter="enter" animate.leave="leave" [class.paused]="c.suspended" style="--c:#fbbf24">
                <h4>⏰ CronJob {{ c.name }}<span>{{ c.schedule }}@if (c.suspended) { · suspended }</span></h4>
                <div class="rs">creates a Job on schedule@if (c.suspended) { (paused) }</div>
              </div>
            }
            @for (h of s.hpas; track h.name) {
              <div class="wl" animate.enter="enter" animate.leave="leave" style="--c:#34d399" [flash]="h.current + '/' + h.desired">
                <h4>📈 HPA {{ h.name }}<span>{{ h.min }}–{{ h.max }} replicas</span></h4>
                <div class="rs">CPU <em>{{ h.cpu == null ? 'measuring…' : h.cpu + '%' }}</em> now {{ h.current }} pod(s) → wants {{ h.desired }}</div>
              </div>
            }
            @if (!s.deployments.length && !s.daemonsets.length && !s.statefulsets.length && !s.pdbs.length && !s.jobs.length && !s.cronjobs.length && !s.hpas.length) { <div class="none">No workloads yet</div> }
          </div>
        </div>
        <div><h2>Network &amp; Storage</h2>
          <div class="stack">
            @for (v of s.services; track v.name) {
              <div class="wl" animate.enter="enter" animate.leave="leave" [style.--c]="color(v.selector['app'] || v.selector['run'] || v.name)">
                <h4>🔌 {{ v.name }}<span>{{ v.type }} :{{ v.port }}</span></h4>
                <div class="rs">selects <em>{{ sel(v) || 'nothing' }}</em> → {{ hits(v) }} running pod(s)</div>
              </div>
            }
            @for (g of s.gateways; track g.name) {
              <div class="wl" animate.enter="enter" animate.leave="leave" [class.ok]="g.programmed" style="--c:#fbbf24">
                <h4>🚦 Gateway {{ g.name }}<span>{{ g.class }} · {{ g.listeners.join(', ') }}</span></h4>
                <div class="rs">{{ g.programmed ? '✔ Programmed: Traefik is listening' : '⏳ waiting for the controller…' }}</div>
              </div>
            }
            @for (r of s.routes; track r.name) {
              <div class="wl" animate.enter="enter" animate.leave="leave" [class.ok]="r.accepted" style="--c:#fb923c">
                <h4>🛣 HTTPRoute {{ r.name }}<span>{{ r.hosts.join(', ') || '*' }} → {{ r.gateways.join(', ') }}</span></h4>
                @for (b of r.backends; track b.name) {
                  <div class="rs rsplit"><em>{{ b.name }}</em><span class="sbar"><i [style.width.%]="pct(r, b)"></i></span>{{ pct(r, b) }}%</div>
                }
                <div class="rs">{{ r.accepted ? '✔ Accepted by the Gateway' : '⏳ not accepted yet' }}</div>
              </div>
            }
            @for (n of s.netpols; track n.name) {
              <div class="wl" animate.enter="enter" animate.leave="leave" style="--c:#f472b6">
                <h4>🛡 NetworkPolicy {{ n.name }}<span>{{ n.types.join(', ') }}</span></h4>
                <div class="rs">protects <em>{{ labelStr(n.selector) }}</em>, allows only <em>{{ allowStr(n) }}</em></div>
              </div>
            }
            @for (p of s.pvcs; track p.name) {
              <div class="wl" animate.enter="enter" animate.leave="leave" [class.ok]="p.phase === 'Bound'" style="--c:#60a5fa">
                <h4>💾 PVC {{ p.name }}<span>{{ p.size }} · {{ p.phase }}</span></h4>
                <div class="rs">{{ p.phase === 'Bound' ? 'Bound to a volume: data survives pod restarts' : 'waiting for a pod to use it (WaitForFirstConsumer)' }}</div>
              </div>
            }
            @if (!s.services.length && !s.netpols.length && !s.gateways.length && !s.routes.length && !s.pvcs.length) { <div class="none">No services yet</div> }
          </div>
        </div>
      </div>
    } @else { <p class="none">Waiting for the cluster…</p> }

    <ng-template #pod let-p>
      <div class="pod" [class]="podCls(p)" [style.--c]="color(appName(p))" animate.enter="enter" animate.leave="leave" [flash]="podCls(p)">
        <span class="dot"></span>
        <span><b [title]="p.name">{{ p.name }}</b><i>{{ p.status === 'Running' && !p.ready ? 'Running, NOT ready' : p.status }} · {{ p.image }}@if (p.restarts) { · ↻{{ p.restarts }} }@if (p.claims.length) { · 💾 }</i></span>
      </div>
    </ng-template>`,
})
export class ClusterView {
  protected readonly s = inject(ClusterService).state;
  protected readonly short = (n: string) => n.replace('k3d-k8s-lab-', '');
  protected readonly color = colorOf;
  protected readonly appName = appOf;
  protected readonly min = Math.min;
  private readonly known = computed(() => new Set(this.s()?.nodes.map(n => n.name)));
  protected readonly byNode = computed(() => {
    const m = new Map<string, Pod[]>();
    for (const p of this.s()?.pods ?? []) if (this.known().has(p.node)) (m.get(p.node) ?? m.set(p.node, []).get(p.node)!).push(p);
    return m;
  });
  protected readonly unscheduled = computed(() => (this.s()?.pods ?? []).filter(p => !this.known().has(p.node)));
  protected labels = (n: { labels: Record<string, string> }) => Object.entries(n.labels).map(([k, v]) => `${k}=${v}`);
  protected podCls = (p: Pod) => p.status + (p.status === 'Running' && !p.ready ? ' NotReady' : '');
  protected rsOf(dep: string) {
    const s = this.s()!;
    return s.replicasets.filter(r => r.name.startsWith(dep + '-')).map(r => {
      const hash = r.name.slice(dep.length + 1);
      const mine = s.pods.filter(p => p.labels['pod-template-hash'] === hash && p.status !== 'Terminating');
      return { name: r.name, hash, img: mine[0]?.image ?? '', mine: mine.length, want: r.want };
    });
  }
  protected labelStr(m: Record<string, string>) { return Object.entries(m).map(([k, x]) => `${k}=${x}`).join(', ') || 'all pods'; }
  protected allowStr(n: { from: Record<string, string>[] }) { return n.from.map(f => this.labelStr(f)).join(' or ') || 'nobody'; }
  protected sel(v: { selector: Record<string, string> }) { return Object.entries(v.selector).map(([k, x]) => `${k}=${x}`).join(', '); }
  protected hits(v: { selector: Record<string, string> }) {
    const sel = Object.entries(v.selector);
    return this.s()!.pods.filter(p => sel.length && sel.every(([k, x]) => p.labels[k] === x) && p.status === 'Running').length;
  }
  protected pct(r: { backends: { weight: number }[] }, b: { weight: number }) {
    return Math.round(100 * b.weight / (r.backends.reduce((a, x) => a + x.weight, 0) || 1));
  }
}
