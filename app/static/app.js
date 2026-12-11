const $ = id => document.getElementById(id);
const ACCENTS = ['#7c5cff', '#22d3ee', '#f472b6', '#34d399', '#fbbf24', '#fb923c', '#60a5fa'];
const PALETTE = ['#f472b6', '#22d3ee', '#fbbf24', '#34d399', '#a78bfa', '#fb923c', '#60a5fa', '#f87171'];
const STAGES = [
  { id: 'term', ic: '⌨️', label: 'Terminal', sub: 'you press Enter', c: '#f472b6' },
  { id: 'api', ic: '🚪', label: 'API Server', sub: 'validates the request', c: '#22d3ee' },
  { id: 'etcd', ic: '🗄️', label: 'etcd', sub: 'stores desired state', c: '#a78bfa' },
  { id: 'ctl', ic: '🔁', label: 'Controllers', sub: 'create ReplicaSets & Pods', c: '#fbbf24' },
  { id: 'sch', ic: '📋', label: 'Scheduler', sub: 'picks a node', c: '#34d399' },
  { id: 'kub', ic: '🤖', label: 'Kubelet', sub: 'starts containers', c: '#fb923c' },
  { id: 'pod', ic: '📦', label: 'Pods', sub: 'running on nodes', c: '#60a5fa' },
];
const FLOWS = {
  gateway: [
    { ic: '⌨️', label: 'Terminal', sub: 'kubectl apply', c: '#f472b6' },
    { ic: '🚪', label: 'API Server', sub: 'stores Gateway / HTTPRoute', c: '#22d3ee' },
    { ic: '🚦', label: 'Traefik', sub: 'the Gateway controller watches', c: '#fbbf24' },
    { ic: '⚙️', label: 'Listener + routes', sub: 'port and rules configured', c: '#34d399' },
    { ic: '✅', label: 'Status', sub: 'Accepted / Programmed', c: '#60a5fa' },
  ],
  traffic: [
    { ic: '⌨️', label: 'Terminal', sub: 'runs a curl pod', c: '#f472b6' },
    { ic: '🚪', label: 'API Server', sub: 'creates the pod', c: '#22d3ee' },
    { ic: '📦', label: 'curl pod', sub: 'sends the request', c: '#a78bfa' },
    { ic: '🚦', label: 'Traefik', sub: 'matches host + path', c: '#fbbf24' },
    { ic: '⚖️', label: 'HTTPRoute', sub: 'picks a backend by weight', c: '#fb923c' },
    { ic: '🔌', label: 'Service', sub: 'load-balances to pods', c: '#34d399' },
    { ic: '📦', label: 'Backend pod', sub: 'answers', c: '#60a5fa' },
  ],
  hpa: [
    { ic: '⌨️', label: 'Terminal', sub: 'you press Enter', c: '#f472b6' },
    { ic: '🚪', label: 'API Server', sub: 'stores the HPA', c: '#22d3ee' },
    { ic: '📈', label: 'HPA controller', sub: 'checks every ~15s', c: '#fbbf24' },
    { ic: '📊', label: 'metrics-server', sub: 'reports pod CPU', c: '#34d399' },
    { ic: '🔁', label: 'Deployment', sub: 'replicas changed', c: '#fb923c' },
    { ic: '📦', label: 'Pods', sub: 'added or removed', c: '#60a5fa' },
  ],
  rbac: [
    { ic: '⌨️', label: 'Terminal', sub: 'you press Enter', c: '#f472b6' },
    { ic: '🚪', label: 'API Server', sub: 'receives the request', c: '#22d3ee' },
    { ic: '🪪', label: 'Authentication', sub: 'who are you?', c: '#a78bfa' },
    { ic: '🛡️', label: 'Authorization (RBAC)', sub: 'may you do this?', c: '#fbbf24' },
    { ic: '🗄️', label: 'etcd', sub: 'only if allowed', c: '#34d399' },
  ],
  drain: [
    { ic: '⌨️', label: 'Terminal', sub: 'you press Enter', c: '#f472b6' },
    { ic: '🚪', label: 'API Server', sub: 'marks the node', c: '#22d3ee' },
    { ic: '🚧', label: 'Node', sub: 'SchedulingDisabled', c: '#fbbf24' },
    { ic: '🚪', label: 'Eviction', sub: 'pods are evicted politely', c: '#fb923c' },
    { ic: '🔁', label: 'ReplicaSets', sub: 'create replacements', c: '#34d399' },
    { ic: '📋', label: 'Scheduler', sub: 'places them on other nodes', c: '#60a5fa' },
  ],
};
const GENERIC = {
  get: 'A read: the API server returns the current state stored in etcd. Nothing changes.',
  describe: 'A read with extra detail. Check the Events at the bottom to see what the cluster did.',
  logs: 'The API server asks the kubelet on the pod\'s node for the container\'s output.',
  delete: 'The object is removed from etcd. Controllers and kubelets then clean up what it owned.',
  run: 'A Pod is stored in etcd, the scheduler picks a node and that node\'s kubelet starts the container.',
  create: 'The object is stored in etcd; controllers see it and create whatever it needs (ReplicaSets, Pods).',
  scale: 'Only the desired replica count changes. The ReplicaSet controller adds or removes pods to match.',
  set: 'The pod template changes, so the Deployment starts a rolling update with a new ReplicaSet.',
  expose: 'A Service is created. Its selector decides which pods receive traffic.',
  rollout: 'Deployment revisions are tracked as ReplicaSets, so you can inspect or undo an update.',
  install: 'Helm renders the chart templates to YAML and applies them as a new release.',
  upgrade: 'Helm re-renders the chart with your values and applies the differences as a new revision.',
  rollback: 'Helm re-applies an earlier revision as a brand-new revision.',
  uninstall: 'Helm deletes every object the release created.',
  list: 'Helm lists releases (stored as Secrets in the cluster).',
  history: 'Every revision is recorded so you can inspect or roll back.',
  template: 'Helm renders templates locally. Nothing is sent to the cluster.',
  show: 'Reads chart metadata and default values locally.',
  'cluster-info': 'Asks the API server where the control plane is.',
  apply: 'Declarative: you send the desired state (YAML). The API server stores it and controllers make reality match, creating or updating only what differs.',
  patch: 'A small change to one field of an existing object. Controllers react to the new desired state.',
  label: 'Labels are key/value tags stored on the object. Selectors (Services, Deployments, nodeSelector) match on them.',
  annotate: 'Annotations are free-form metadata stored on the object. Unlike labels, they are not used for selection.',
  exec: 'The API server tunnels your command to the kubelet, which runs it inside the container. Changes made this way live only in that container.',
  top: 'Reads CPU and memory usage from metrics-server, which collects it from every kubelet.',
  explain: 'Reads the API schema from the server, the built-in documentation for every field.',
  'api-resources': 'Lists every kind of object this cluster\'s API understands, including ones added by CRDs such as Gateway API.',
  auth: 'Asks the API server\'s authorizer (RBAC) whether an identity may perform an action.',
  wait: 'Polls the API server until a condition becomes true, or times out.',
  cordon: 'Marks the node unschedulable. Existing pods keep running, but no new pods are placed there.',
  uncordon: 'Makes the node schedulable again.',
  drain: 'Cordons the node, then evicts its pods. Controllers recreate them on other nodes.',
  taint: 'Taints repel pods: only pods with a matching toleration may be scheduled on the node.',
  autoscale: 'Creates a HorizontalPodAutoscaler that adds or removes replicas to hold average CPU near your target.',
  edit: 'Opens the live object for editing.',
  lint: 'Helm checks the chart for mistakes locally. Nothing is sent to the cluster.',
  package: 'Helm bundles the chart into a versioned .tgz archive locally.',
  dependency: 'Helm resolves subcharts listed in Chart.yaml and stores them in the chart\'s charts/ folder, locally.',
};

const LEVEL = { B: ['Beginner', '#34d399'], I: ['Intermediate', '#fbbf24'], A: ['Advanced', '#f472b6'] };
// one letter per lesson, in lesson order
const LEVELS = 'BBBBBBIIIIIIIIIIAAAAAIAAA';

let steps = {}, meta = {}, editors = [], lastTouched = {}, allowed = new Set(), done = new Set(JSON.parse(localStorage.getItem('done') || '[]'));
let history = [], hi = 0, busy = false, flowTimers = [], playing = false, stopRequested = false, lastState = null, chg = null;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PLAY_PAUSE = 6000; // time to read the explanation and watch the cluster before the next step

/* ---------- hover explanations for the words of a command ---------- */
const KIND_HELP = {
  pod: 'Pod: the smallest unit, one or more containers running together.', deployment: 'Deployment: keeps N copies of a pod running and handles updates.',
  replicaset: 'ReplicaSet: keeps a set number of identical pods alive (a Deployment manages these).', service: 'Service: a stable address that load-balances to matching pods.',
  node: 'Node: a machine in the cluster that runs pods.', namespace: 'Namespace: a named box that groups and isolates resources.',
  configmap: 'ConfigMap: plain settings that pods can read.', secret: 'Secret: like a ConfigMap, for sensitive values.',
  job: 'Job: runs a task to completion.', cronjob: 'CronJob: creates Jobs on a schedule.', pvc: 'PersistentVolumeClaim: a request for storage.',
  hpa: 'HorizontalPodAutoscaler: adds or removes pods based on load.', events: 'Events: a log of what the cluster did.',
  endpoints: 'Endpoints: the pod IPs behind a Service.', httproute: 'HTTPRoute: rules that send web traffic to Services.',
  gateway: 'Gateway: the entry point that listens for outside traffic.', serviceaccount: 'ServiceAccount: an identity for a pod.',
  role: 'Role: a list of permissions.', rolebinding: 'RoleBinding: gives a Role to a user or ServiceAccount.', all: 'All: the common workload kinds (pods, services, deployments...).',
};
const KIND_ALIAS = { po: 'pod', pods: 'pod', deploy: 'deployment', deployments: 'deployment', rs: 'replicaset', replicasets: 'replicaset', svc: 'service', services: 'service',
  nodes: 'node', ns: 'namespace', namespaces: 'namespace', cm: 'configmap', configmaps: 'configmap', secrets: 'secret', jobs: 'job', cronjobs: 'cronjob',
  pvcs: 'pvc', persistentvolumeclaim: 'pvc', persistentvolumeclaims: 'pvc', horizontalpodautoscaler: 'hpa', hpas: 'hpa', ep: 'endpoints', httproutes: 'httproute', gateways: 'gateway',
  sa: 'serviceaccount', serviceaccounts: 'serviceaccount', roles: 'role', rolebindings: 'rolebinding' };
const kindHelp = w => { const k = w.toLowerCase(); return KIND_HELP[KIND_ALIAS[k] || k]; };
const FLAG_HELP = {
  '--image': ['Container image to run', 1], '--replicas': ['How many copies (pods) you want', 1], '-n': ['Namespace to act in', 1], '--namespace': ['Namespace to act in', 1],
  '-l': ['Only things with this label', 1], '--selector': ['Only things with this label', 1], '--port': ['Port to use or expose', 1], '--target-port': ['Port on the pod', 1],
  '--type': ['Kind of Service', 1], '-o': ['Output format (wide, yaml, json, name...)', 1], '--output': ['Output format', 1], '-f': ['A file to use (or "follow" for logs)'],
  '--filename': ['A file to use', 1], '--set': ['Override a chart value, e.g. replicaCount=3', 1], '--set-string': ['Override a chart value as text', 1],
  '--values': ['A YAML file of chart values', 1], '--version': ['Version to use', 1], '--dry-run': ['Show what would happen, change nothing'],
  '--all': ['Apply to everything of this kind'], '-A': ['Look in all namespaces'], '--all-namespaces': ['Look in all namespaces'], '--cpu': ['CPU target or amount', 1],
  '--cpu-percent': ['Target CPU use %', 1], '--min': ['Minimum number of replicas', 1], '--max': ['Maximum number of replicas', 1], '--timeout': ['How long to wait before giving up', 1],
  '--rm': ['Delete the pod when it finishes'], '--restart': ['Restart policy for the pod', 1], '-it': ['Interactive terminal'], '-i': ['Keep input open'], '-t': ['Allocate a terminal'],
  '--for': ['Condition to wait for', 1], '--as': ['Pretend to be this user (tests permissions)', 1], '--from-literal': ['A key=value to store', 1], '--from-file': ['Read a value from a file', 1],
  '--requests': ['Minimum CPU/memory the pod asks for', 1], '--limits': ['Maximum CPU/memory the pod may use', 1], '--to-revision': ['Roll back to this revision', 1],
  '--previous': ['Logs of the previous (crashed) container'], '--follow': ['Keep streaming'], '-w': ['Watch for changes'], '--watch': ['Watch for changes'],
  '--field-selector': ['Filter by a field value', 1], '--sort-by': ['Sort the output', 1], '--show-labels': ['Add a column with labels'], '-L': ['Show this label as a column', 1],
  '--overwrite': ['Replace the value if it already exists'], '--ignore-daemonsets': ['Do not evict DaemonSet pods'], '--delete-emptydir-data': ['Allow deleting temporary pod data'],
  '--ignore-not-found': ['No error if it does not exist'], '--wait': ['Wait until finished'], '--create-namespace': ['Create the namespace if missing'],
  '--rollback-on-failure': ['Undo the upgrade if it fails'], '--destination': ['Where to write the output', 1], '--reuse-values': ['Keep the values from the last release'],
  '--schedule': ['When to run, in cron format', 1], '--completions': ['How many successful runs are needed', 1], '--parallelism': ['How many pods run at once', 1],
  '--tail': ['Only the last N log lines', 1], '--since': ['Only logs newer than this', 1], '-c': ['Container name inside the pod', 1], '--container': ['Container name', 1],
  '--grace-period': ['Seconds to wait before force-stopping', 1], '--force': ['Skip safety checks'], '--server-side': ['Let the API server merge the change'],
  '--revision': ['Show this revision', 1], '--repo': ['Chart repository URL', 1], '--name': ['Name to use', 1], '--labels': ['Labels to add', 1], '-L=': ['Label column'],
};
function explainToken(t, i, verbIdx) {
  const x = t[i];
  if (i === 0) return ['tool', x === 'helm' ? 'helm: the package manager for Kubernetes.' : 'kubectl: the command-line tool that talks to the cluster.'];
  const verb = t[verbIdx];
  if (i === verbIdx) return ['verb', (GENERIC[x] || '').split(/(?<=\.)\s/)[0] || `The action to perform: ${x}.`];
  if (x === '--') return ['flag', 'Everything after "--" is the command to run inside the container.'];
  if (t.slice(0, i).includes('--')) return ['arg', 'Part of the command that runs inside the container.'];
  if (x.startsWith('-')) {
    const [key, val] = x.split('=');
    const h = FLAG_HELP[key];
    return ['flag', (h ? h[0] : `Option ${key}`) + (val != null ? `, set to ${val}` : '.')];
  }
  const prev = t[i - 1], pf = FLAG_HELP[prev];
  if (pf && pf[1] && !prev.includes('=')) return ['arg', `Value for ${prev}.`];
  if (x.startsWith('/') || x.startsWith('./')) return ['arg', 'A file or folder path.'];
  if (/^["']/.test(x)) return ['arg', 'A text value.'];
  if (/^[\w.-]+\/[\w.-]+$/.test(x) && verb !== 'install' && verb !== 'upgrade' && verb !== 'template') {
    const [k, n] = x.split('/');
    return ['res', `${kindHelp(k) || `Type: ${k}.`} Named "${n}".`];
  }
  const kh = kindHelp(x.split(',')[0]);
  if (kh) return ['res', kh];
  if (t[0] === 'helm' && ['install', 'upgrade'].includes(verb)) {
    const pos = t.slice(verbIdx + 1, i + 1).filter((y, j, a) => !y.startsWith('-') && !(FLAG_HELP[a[j - 1]] || [])[1]).length;
    return ['arg', pos === 1 ? 'The name you give this release.' : 'The chart to install.'];
  }
  return ['arg', 'A name or value this command acts on.'];
}
function codeHtml(cmd) {
  const t = tokens(cmd), verbIdx = t.findIndex((x, i) => i > 0 && !x.startsWith('-'));
  return t.map((x, i) => { const [cls, tip] = explainToken(t, i, verbIdx); return `<span class="tk ${cls}" data-tip="${esc(tip)}">${esc(x)}</span>`; }).join(' ');
}
const tip = $('tip');
document.addEventListener('mouseover', e => {
  const t = e.target.closest && e.target.closest('.tk');
  if (!t) { tip.hidden = true; return; }
  tip.textContent = t.dataset.tip; tip.hidden = false;
  const r = t.getBoundingClientRect();
  tip.style.left = Math.max(8, Math.min(r.left, innerWidth - tip.offsetWidth - 8)) + 'px';
  tip.style.top = (r.bottom + tip.offsetHeight + 12 > innerHeight ? r.top - tip.offsetHeight - 6 : r.bottom + 6) + 'px';
});

/* ---------- routing ---------- */
function route() {
  const lab = location.hash.startsWith('#/lab');
  $('home').hidden = lab; $('lab').hidden = !lab;
  $('nav-home').classList.toggle('on', !lab); $('nav-lab').classList.toggle('on', lab);
  if (lab) $('in').focus();
}
addEventListener('hashchange', route);

/* ---------- helpers ---------- */
const tokens = cmd => { try { return cmd.match(/"[^"]*"|'[^']*'|\S+/g) || []; } catch { return []; } };
function parse(cmd) {
  const t = tokens(cmd); if (t[0] === 'k') t[0] = 'kubectl';
  const verb = t.slice(1).find(x => !x.startsWith('-'));
  return { tool: t[0], verb, t };
}
const colorOf = name => {
  let h = 0; for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return PALETTE[Math.abs(h) % PALETTE.length];
};
const appOf = p => p.labels.app || p.labels.run || p.labels['job-name'] || p.name.replace(/-[a-z0-9]+(-[a-z0-9]+)?$/, '');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const docsHtml = docs => docs && docs.length
  ? `<div class="docs">📖 Learn more: ${docs.map(d => `<a href="${esc(d.url)}" target="_blank" rel="noopener">${esc(d.title)} ↗</a>`).join('')}</div>` : '';

async function copy(text, btn) {
  try { await navigator.clipboard.writeText(text); }
  catch { const a = document.createElement('textarea'); a.value = text; document.body.appendChild(a); a.select(); document.execCommand('copy'); a.remove(); }
  btn.textContent = '✓ Copied'; btn.classList.add('copied');
  setTimeout(() => { btn.textContent = '📋 Copy'; btn.classList.remove('copied'); }, 1200);
}

/* ---------- lessons ---------- */
function stepHtml(s) {
  const e = document.createElement('div');
  e.className = 'step' + (done.has(s.cmd) ? ' done' : ''); e.dataset.cmd = s.cmd;
  e.innerHTML = `<div class="cmd"><code>${codeHtml(s.cmd)}</code><button>📋 Copy</button></div><small><span class="tick">✔ </span>${esc(s.why)}</small>`;
  e._text = (s.cmd + ' ' + s.why).toLowerCase();
  const b = e.querySelector('button'); b.onclick = () => copy(s.cmd, b);
  return e;
}

function editorHtml(s) {
  const e = document.createElement('div');
  e.className = 'step editor';
  e.innerHTML = `<div class="fname">📝 <code></code><span class="sp"></span><button class="cp">📋 Copy</button><button class="sv">💾 Save</button></div>
    <div class="howto">This is a file. Read it, change it if you like, then press <b>Save</b>. The next command uses it (it is also saved automatically when you run that command).</div>
    <textarea spellcheck="false"></textarea><small></small>`;
  e.querySelector('.fname code').textContent = s.file;
  const text = Array.isArray(s.content) ? s.content.join('\n') : s.content;
  const ta = e.querySelector('textarea'); ta.value = text; ta.rows = text.split('\n').length + 1;
  e.querySelector('small').innerHTML = `<span class="saved"></span>${esc(s.why)}`;
  e._text = (s.file + ' ' + s.why).toLowerCase();
  const mark = () => { lastTouched[s.file] = ta; };
  ta.addEventListener('focus', mark); ta.addEventListener('input', () => { mark(); e.classList.remove('saved'); });
  const cp = e.querySelector('.cp'); cp.onclick = () => copy(ta.value, cp);
  const sv = e.querySelector('.sv');
  sv.onclick = async () => { mark(); await saveEditor(s.file, ta, e); };
  editors.push({ file: s.file, ta, el: e });
  return e;
}
async function saveEditor(file, ta, el) {
  const r = await fetch('/api/file', { method: 'POST', body: JSON.stringify({ path: file, content: ta.value.endsWith('\n') ? ta.value : ta.value + '\n' }) }).then(r => r.json());
  if (!r.code) { el.classList.add('saved'); el.querySelector('.saved').textContent = '✔ Saved. '; }
  return r;
}
// Files named in a command (or inside a directory it names) are saved first, so you never apply stale content
async function autosave(cmd) {
  const paths = tokens(cmd).map(x => x.replace(/^["']|["']$/g, '')).filter(x => x.startsWith('/work') && x !== '/work');
  for (const p of paths) {
    const files = [...new Set(editors.filter(e => e.file === p || e.file.startsWith(p.replace(/\/$/, '') + '/')).map(e => e.file))];
    for (const f of files) {
      const cands = editors.filter(e => e.file === f);
      const pick = cands.find(e => e.ta === lastTouched[f]) || cands[0];
      await saveEditor(f, pick.ta, pick.el);
    }
  }
}

function updateProgress() {
  const all = document.querySelectorAll('.step[data-cmd]');
  const total = all.length, n = [...all].filter(e => e.classList.contains('done')).length;
  $('progress').firstElementChild.style.width = (total ? 100 * n / total : 0) + '%';
  $('progress-text').textContent = `${n} of ${total} commands completed`;
  document.querySelectorAll('details.lesson[data-lesson]').forEach(d => {
    const ss = d.querySelectorAll('.step[data-cmd]'), k = [...ss].filter(e => e.classList.contains('done')).length;
    const b = d.querySelector('.badge'); b.textContent = `${k}/${ss.length}`; b.classList.toggle('full', k === ss.length);
  });
}

async function playLesson(d, btn) {
  if (playing) { stopRequested = true; btn.textContent = 'Stopping…'; return; }
  if (busy) return;
  playing = true; stopRequested = false; btn.textContent = '⏹ Stop'; btn.classList.add('on');
  for (const el of d.querySelectorAll('.step[data-cmd]')) {
    if (stopRequested) break;
    const cmd = el.dataset.cmd;
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    let ok = await runCmd(cmd);
    if (!ok && parse(cmd).verb === 'logs') { await sleep(3000); ok = await runCmd(cmd); }
    if (!ok) { print('Play stopped: that step did not succeed. Fix it, or run the remaining steps yourself.\n', 'm'); break; }
    await sleep(PLAY_PAUSE);
  }
  playing = false; stopRequested = false; btn.textContent = '▶ Play this lesson'; btn.classList.remove('on');
}

function applySearch() {
  const q = $('search').value.trim().toLowerCase();
  document.querySelectorAll('details.lesson').forEach(d => {
    const head = d._text || '', steps = [...d.querySelectorAll('.step')];
    const whole = !q || head.includes(q);
    let shown = 0;
    steps.forEach(s => { const hit = whole || (s._text || s.textContent.toLowerCase()).includes(q); s.hidden = !hit; if (hit) shown++; });
    d.hidden = !!q && !whole && !shown;
    if (q && !d.hidden) d.open = true;
  });
}
$('search').oninput = applySearch;

fetch('/lessons.json').then(r => r.json()).then(({ lessons, playground }) => {
  lessons.forEach((l, i) => {
    const d = document.createElement('details');
    d.className = 'lesson'; d.dataset.lesson = i; d.open = i === 0;
    d.style.setProperty('--accent', ACCENTS[i % ACCENTS.length]);
    d.innerHTML = `<summary>${esc(l.title)}<span class="lvl" style="--c:${LEVEL[LEVELS[i] || 'A'][1]}">${LEVEL[LEVELS[i] || 'A'][0]}</span><span class="badge"></span></summary><div class="body"><p class="intro">${esc(l.intro)}</p></div>`;
    l.steps.forEach(s => {
      if (s.file) { d.querySelector('.body').appendChild(editorHtml(s)); return; }
      steps[s.cmd] = s.why; meta[s.cmd] = s;
      const p = parse(s.cmd); allowed.add(`${p.tool} ${p.verb}`);
      d.querySelector('.body').appendChild(stepHtml(s));
    });
    d.querySelector('.body').insertAdjacentHTML('beforeend', docsHtml(l.docs));
    d._text = (l.title + ' ' + l.intro).toLowerCase();
    d.querySelector('.intro').insertAdjacentHTML('afterend', '<div class="lesson-actions"><button class="play">▶ Play this lesson</button><span>or copy the commands one by one. Hover a word in a command to see what it means.</span></div>');
    const pb = d.querySelector('.play'); pb.onclick = () => playLesson(d, pb);
    $('lessons').appendChild(d);
  });

  const pg = document.createElement('details');
  pg.className = 'lesson'; pg.dataset.playground = 1; pg._text = (playground.title + ' ' + playground.intro).toLowerCase();
  pg.style.setProperty('--accent', '#f472b6');
  pg.innerHTML = `<summary>🧪 ${esc(playground.title)}</summary><div class="body"><p class="intro">${esc(playground.intro)}</p><div class="verbs"></div></div>`;
  [...allowed].sort().forEach(v => pg.querySelector('.verbs').insertAdjacentHTML('beforeend', `<span>${esc(v)}</span>`));
  playground.challenges.forEach((c, i) => {
    const e = document.createElement('div'); e.className = 'step';
    e.innerHTML = `<div><b style="color:var(--warn)">Challenge ${i + 1}.</b> ${esc(c.text)}</div>
      <details class="hint"><summary>Show a starting hint</summary><div class="cmd" style="margin-top:6px"><code></code><button>📋 Copy</button></div></details>`;
    e.querySelector('code').textContent = c.hint;
    const b = e.querySelector('button'); b.onclick = () => copy(c.hint, b);
    pg.querySelector('.body').appendChild(e);
  });
  $('lessons').appendChild(pg);
  pg.querySelector('.body').insertAdjacentHTML('beforeend', docsHtml(playground.docs));
  $('allowed').textContent = `Allowed: ${allowed.size} command types (hover)`;
  $('allowed').title = [...allowed].sort().join('\n');
  updateProgress();
});

$('expand').onclick = () => document.querySelectorAll('details.lesson').forEach(d => d.open = true);
$('collapse').onclick = () => document.querySelectorAll('details.lesson').forEach(d => d.open = false);

/* ---------- command flow animation ---------- */
function renderFlow(isHelm, flow) {
  $('flow').innerHTML = (flow ? FLOWS[flow] : STAGES).map((s, i) => {
    const st = i === 0 && isHelm ? { ...s, ic: '⛵', label: 'Helm', sub: 'renders chart to YAML' } : s;
    return (i ? '<div class="link"></div>' : '') +
      `<div class="st" style="--c:${st.c}" data-i="${i}"><div class="ic">${st.ic}</div><b>${st.label}</b><small>${st.sub}</small></div>`;
  }).join('');
}
renderFlow(false);

function pathFor(cmd, flow) {
  const { tool, verb, t } = parse(cmd);
  if (flow) return FLOWS[flow].map((_, i) => i);
  const sub = verb === 'rollout' ? t.slice(1).filter(x => !x.startsWith('-'))[1] : '';
  const reads = ['get', 'describe', 'cluster-info', 'list', 'history', 'status', 'show', 'explain', 'api-resources', 'auth', 'wait', 'diff'];
  if (tool === 'helm' && ['template', 'lint', 'package', 'dependency', 'show', 'create'].includes(verb)) return [0];
  if (['logs', 'exec', 'top'].includes(verb)) return [0, 1, 5];
  if (['label', 'annotate', 'taint', 'cordon', 'uncordon'].includes(verb)) return [0, 1, 2, 3];
  if (reads.includes(verb) || (verb === 'rollout' && ['status', 'history'].includes(sub))) return [0, 1, 2];
  return STAGES.map((_, i) => i);
}

function playFlow(cmd) {
  flowTimers.forEach(clearTimeout); flowTimers = [];
  const flow = (meta[cmd] || {}).flow;
  renderFlow(parse(cmd).tool === 'helm', flow);
  const path = pathFor(cmd, flow), els = [...$('flow').querySelectorAll('.st')], links = [...$('flow').querySelectorAll('.link')];
  path.forEach((idx, n) => flowTimers.push(setTimeout(() => {
    els[idx].classList.add('on');
    if (n && links[idx - 1]) links[idx - 1].classList.add('go', 'lit');
  }, n * 380)));
  return { path, els };
}

/* ---------- terminal ---------- */
function print(text, cls) {
  const s = document.createElement('span'); s.className = cls || ''; s.textContent = text;
  $('out').appendChild(s); $('out').scrollTop = 1e9;
}
function explain(cmd) {
  const { verb } = parse(cmd);
  return steps[cmd] || GENERIC[verb] || 'Watch the diagram as the cluster reacts.';
}

async function runCmd(cmd) {
  const { tool, verb } = parse(cmd);
  if (!['kubectl', 'helm'].includes(tool) || !allowed.has(`${tool} ${verb}`)) {
    print(`$ ${cmd}\n`, 'c');
    print(`Not part of the course. Allowed commands:\n  ${[...allowed].sort().join('\n  ')}\n`, 'm');
    return false;
  }
  busy = true; $('line').classList.add('busy');
  print(`$ ${cmd}\n`, 'c');
  document.querySelectorAll('.step[data-cmd]').forEach(s => s.classList.toggle('active', s.dataset.cmd === cmd));
  $('why').innerHTML = `<b>What's happening?</b> ${esc(explain(cmd))}`;
  await autosave(cmd);
  await beginChanges(cmd);
  const flow = playFlow(cmd), m = meta[cmd] || {};
  let r;
  try { r = await fetch('/api/run', { method: 'POST', body: JSON.stringify({ cmd }) }).then(r => r.json()); }
  catch { r = { output: 'Could not reach the lab server.\n', code: 1 }; }
  const settle = (flow.path.length - 1) * 380 + 200;
  return new Promise(resolve => setTimeout(() => {
    print(r.output + (r.output.endsWith('\n') ? '' : '\n'), 'o' + (r.code ? ' e' : ''));
    if (r.code) {
      flowTimers.forEach(clearTimeout);
      if (m.failAt != null) flow.els.forEach((e, i) => e.classList.toggle('on', i <= m.failAt));
      const last = [...flow.els].filter(e => e.classList.contains('on')).pop();
      if (last) last.classList.add('fail');
    }
    if (m.expectError ? r.code : !r.code) {
      document.querySelectorAll(`.step[data-cmd="${CSS.escape(cmd)}"]`).forEach(s => s.classList.add('done'));
      done.add(cmd); localStorage.setItem('done', JSON.stringify([...done])); updateProgress();
    }
    busy = false; $('line').classList.remove('busy'); $('in').focus();
    refresh(); setTimeout(refresh, 1000);
    resolve(m.expectError ? r.code !== 0 : r.code === 0);
  }, settle));
}

function submit() {
  if (busy) return;
  if (playing) { print('A lesson is playing. Press ⏹ Stop in the lesson first.\n', 'm'); return; }
  const cmd = $('in').value.trim(); $('in').value = '';
  if (!cmd) return;
  history.push(cmd); hi = history.length;
  if (cmd === 'clear') { $('out').textContent = ''; return; }
  runCmd(cmd);
}
$('in').addEventListener('keydown', e => {
  if (e.key === 'ArrowUp') { hi = Math.max(0, hi - 1); $('in').value = history[hi] || ''; e.preventDefault(); }
  else if (e.key === 'ArrowDown') { hi = Math.min(history.length, hi + 1); $('in').value = history[hi] || ''; }
  else if (e.key === 'Enter') submit();
});
$('go').onclick = submit;
$('paste').onclick = async () => {
  try { $('in').value = (await navigator.clipboard.readText()).trim(); }
  catch { print('Clipboard access was blocked by the browser. Use ⌘/Ctrl+V in the input instead.\n', 'm'); }
  $('in').focus();
};

/* ---------- live cluster view (keyed DOM so CSS transitions and animations work) ---------- */
const reg = {};
function place(kind, items, key, parentOf, base, classOf, htmlOf, styleOf) {
  const m = reg[kind] || (reg[kind] = new Map()), keep = new Set();
  for (const it of items) {
    const k = key(it); keep.add(k);
    let el = m.get(k);
    if (!el) { el = document.createElement('div'); m.set(k, el); el.className = base + ' enter'; setTimeout(() => el.classList.remove('enter'), 800); }
    const cls = classOf(it);
    if (el._cls !== cls) {
      const first = el._cls === undefined;
      el._cls = cls;
      el.className = `${base} ${cls}${el.classList.contains('enter') || first ? ' enter' : ' flash'}`;
      setTimeout(() => el.classList.remove('flash'), 900);
    }
    const h = htmlOf(it); if (el._h !== h) { el.innerHTML = h; el._h = h; }
    if (styleOf) for (const [p, v] of Object.entries(styleOf(it))) el.style.setProperty(p, v);
    const target = parentOf(it); if (el.parentNode !== target) target.appendChild(el);
  }
  for (const [k, el] of m) if (!keep.has(k)) { m.delete(k); el.classList.add('leave'); setTimeout(() => el.remove(), 450); }
}

async function refresh() {
  let s;
  try { s = await fetch('/api/state').then(r => r.json()); }
  catch { $('status').classList.remove('ok'); $('status').lastElementChild.textContent = 'lab server unreachable'; return; }
  if (s.error) return;
  lastState = s; renderChanges(s);
  $('status').classList.add('ok');
  $('status').lastElementChild.textContent = `cluster connected · ${s.nodes.length} nodes`;

  const nodeEls = {};
  place('node', s.nodes, n => n.name, () => $('nodes'), 'node',
    n => (n.ready ? '' : 'notready ') + (n.name.includes('server') ? 'cp' : ''),
    n => `<h3>🖥 ${esc(n.name.replace('k3d-k8s-lab-', ''))}</h3><div class="badges"></div><div class="pods"></div>`);
  for (const n of s.nodes) {
    const el = reg.node.get(n.name);
    nodeEls[n.name] = el.querySelector('.pods');
    el.classList.toggle('cordoned', n.unschedulable);
    const b = (cls, t) => `<span class="nb ${cls}">${esc(t)}</span>`;
    const html = (n.unschedulable ? b('cord', '🚧 SchedulingDisabled') : '') + n.taints.map(t => b('taint', '☣ ' + t)).join('') +
      Object.entries(n.labels).map(([k, v]) => b('lab', `🏷 ${k}=${v}`)).join('');
    const bx = el.querySelector('.badges'); if (bx._h !== html) { bx.innerHTML = html; bx._h = html; }
  }

  const sched = s.pods.filter(p => p.node && nodeEls[p.node]), pend = s.pods.filter(p => !p.node || !nodeEls[p.node]);
  $('unsched').hidden = pend.length === 0;
  place('pod', s.pods, p => p.name, p => nodeEls[p.node] || $('unsched').querySelector('.pods'), 'pod',
    p => p.status + (p.status === 'Running' && !p.ready ? ' NotReady' : ''),
    p => `<span class="dot"></span><span><b title="${esc(p.name)}">${esc(p.name)}</b><i>${esc(p.status === 'Running' && !p.ready ? 'Running, NOT ready' : p.status)} · ${esc(p.image)}${p.restarts ? ` · ↻${p.restarts}` : ''}${p.claims.length ? ' · 💾' : ''}</i></span>`,
    p => ({ '--c': colorOf(appOf(p)) }));

  place('dep', s.deployments, d => d.name, () => $('deps'), 'wl',
    d => (d.ready === d.want ? 'ok' : 'progress'),
    d => {
      const rs = s.replicasets.filter(r => r.name.startsWith(d.name + '-'));
      const rsHtml = rs.map(r => {
        const hash = r.name.slice(d.name.length + 1);
        const mine = s.pods.filter(p => p.labels['pod-template-hash'] === hash && p.status !== 'Terminating');
        const img = mine[0] ? mine[0].image : '';
        return `<div class="rs">ReplicaSet <em>${esc(hash)}</em> ${esc(img)} → ${mine.length}/${r.want} pods</div>`;
      }).join('');
      const pct = d.want ? Math.min(100, 100 * d.ready / d.want) : 100;
      return `<h4>📦 ${esc(d.name)}<span>${d.ready}/${d.want} ready</span></h4><div class="bar"><div style="width:${pct}%"></div></div>${rsHtml}`;
    },
    d => ({ '--c': colorOf(d.labels.app || d.name) }));
  place('job', s.jobs, j => j.name, () => $('deps'), 'wl', j => (j.done >= j.want ? 'ok' : 'progress'),
    j => `<h4>🏁 Job ${esc(j.name)}<span>${j.done}/${j.want} completed${j.active ? ` · ${j.active} running` : ''}${j.failed ? ` · ${j.failed} failed` : ''}</span></h4>
      <div class="bar"><div style="width:${j.want ? Math.min(100, 100 * j.done / j.want) : 100}%"></div></div>`,
    j => ({ '--c': colorOf(j.name) }));
  place('cron', s.cronjobs, c => c.name, () => $('deps'), 'wl', c => (c.suspended ? 'paused' : 'ok'),
    c => `<h4>⏰ CronJob ${esc(c.name)}<span>${esc(c.schedule)}${c.suspended ? ' · suspended' : ''}</span></h4><div class="rs">creates a Job on schedule${c.suspended ? ' (paused)' : ''}</div>`,
    c => ({ '--c': '#fbbf24' }));
  place('hpa', s.hpas, h => h.name, () => $('deps'), 'wl', h => (h.current !== h.desired ? 'progress' : 'ok'),
    h => `<h4>📈 HPA ${esc(h.name)}<span>${h.min}–${h.max} replicas</span></h4>
      <div class="rs">CPU <em>${h.cpu == null ? 'measuring…' : h.cpu + '%'}</em> now ${h.current} pod(s) → wants ${h.desired}</div>`,
    h => ({ '--c': '#34d399' }));
  setEmpty('deps', s.deployments.length + s.jobs.length + s.cronjobs.length + s.hpas.length, 'No workloads yet');

  place('svc', s.services, v => v.name, () => $('svcs'), 'wl', () => '',
    v => {
      const sel = Object.entries(v.selector), hits = s.pods.filter(p => sel.length && sel.every(([k, x]) => p.labels[k] === x) && p.status === 'Running');
      return `<h4>🔌 ${esc(v.name)}<span>${esc(v.type)} :${v.port}</span></h4><div class="rs">selects <em>${esc(sel.map(([k, x]) => k + '=' + x).join(', ') || 'nothing')}</em> → ${hits.length} running pod(s)</div>`;
    },
    v => ({ '--c': colorOf(v.selector.app || v.selector.run || v.name) }));
  place('gw', s.gateways, g => g.name, () => $('svcs'), 'wl', g => (g.programmed ? 'ok' : 'progress'),
    g => `<h4>🚦 Gateway ${esc(g.name)}<span>${esc(g.class)} · ${esc(g.listeners.join(', '))}</span></h4><div class="rs">${g.programmed ? '✔ Programmed: Traefik is listening' : '⏳ waiting for the controller…'}</div>`,
    g => ({ '--c': '#fbbf24' }));
  place('route', s.routes, r => r.name, () => $('svcs'), 'wl', r => (r.accepted ? 'ok' : 'progress'),
    r => {
      const tot = r.backends.reduce((a, b) => a + b.weight, 0) || 1;
      const rows = r.backends.map(b => `<div class="rs split"><em>${esc(b.name)}</em><span class="sbar"><i style="width:${Math.round(100 * b.weight / tot)}%"></i></span>${Math.round(100 * b.weight / tot)}%</div>`).join('');
      return `<h4>🛣 HTTPRoute ${esc(r.name)}<span>${esc(r.hosts.join(', ') || '*')} → ${esc(r.gateways.join(', '))}</span></h4>${rows}<div class="rs">${r.accepted ? '✔ Accepted by the Gateway' : '⏳ not accepted yet'}</div>`;
    },
    r => ({ '--c': '#fb923c' }));
  place('pvc', s.pvcs, p => p.name, () => $('svcs'), 'wl', p => (p.phase === 'Bound' ? 'ok' : 'progress'),
    p => `<h4>💾 PVC ${esc(p.name)}<span>${esc(p.size)} · ${esc(p.phase)}</span></h4><div class="rs">${p.phase === 'Bound' ? 'Bound to a volume: data survives pod restarts' : 'waiting for a pod to use it (WaitForFirstConsumer)'}</div>`,
    p => ({ '--c': '#60a5fa' }));
  setEmpty('svcs', s.services.length + s.gateways.length + s.routes.length + s.pvcs.length, 'No services yet');
}

function setEmpty(id, n, text) {
  const box = $(id); let e = box.querySelector('.none');
  if (!n && !e) { e = document.createElement('div'); e.className = 'none'; e.textContent = text; box.appendChild(e); }
  if (n && e) e.remove();
}

/* ---------- "What changed": compare the cluster before and after a command ---------- */
const KIND_ORDER = ['Node', 'Deployment', 'ReplicaSet', 'Job', 'CronJob', 'HPA', 'Service', 'Gateway', 'HTTPRoute', 'PVC', 'Pod'];
const KIND_ICON = { Node: '🖥', Deployment: '🚀', ReplicaSet: '🧬', Job: '🏁', CronJob: '⏰', HPA: '📈', Service: '🔌', Gateway: '🚦', HTTPRoute: '🛣', PVC: '💾', Pod: '📦' };
const short = n => n.replace('k3d-k8s-lab-', '');
function snap(s) {
  const m = new Map(), add = (kind, name, desc) => m.set(kind + '/' + name, { kind, name, desc });
  s.nodes.forEach(n => add('Node', short(n.name), [n.ready ? 'Ready' : 'NotReady', n.unschedulable && 'scheduling disabled', ...n.taints.map(t => 'taint ' + t),
    ...Object.entries(n.labels).map(([k, v]) => `label ${k}=${v}`)].filter(Boolean).join(', ')));
  s.deployments.forEach(d => add('Deployment', d.name, `${d.ready}/${d.want} ready`));
  s.replicasets.forEach(r => add('ReplicaSet', r.name, `wants ${r.want} pod(s)`));
  s.pods.forEach(p => add('Pod', p.name, `${p.status === 'Running' && !p.ready ? 'Running, not ready' : p.status}${p.node ? ' on ' + short(p.node) : ''}${p.restarts ? ` · restarted ${p.restarts}x` : ''}`));
  s.services.forEach(v => add('Service', v.name, `${v.type} :${v.port}`));
  s.jobs.forEach(j => add('Job', j.name, `${j.done}/${j.want} completed${j.failed ? `, ${j.failed} failed` : ''}`));
  s.cronjobs.forEach(c => add('CronJob', c.name, `${c.schedule}${c.suspended ? ', suspended' : ''}`));
  s.pvcs.forEach(p => add('PVC', p.name, `${p.phase}, ${p.size}`));
  s.hpas.forEach(h => add('HPA', h.name, `${h.current} → ${h.desired} replicas, CPU ${h.cpu == null ? 'unknown' : h.cpu + '%'}`));
  s.gateways.forEach(g => add('Gateway', g.name, g.programmed ? 'Programmed' : 'not ready yet'));
  s.routes.forEach(r => add('HTTPRoute', r.name, `${r.accepted ? 'Accepted' : 'not accepted'}, ${r.backends.map(b => `${b.name}:${b.weight}`).join(' / ')}`));
  return m;
}
function diff(a, b) {
  const out = [];
  for (const [k, v] of b) { const o = a.get(k); if (!o) out.push({ t: 'add', ...v }); else if (o.desc !== v.desc) out.push({ t: 'chg', ...v, was: o.desc }); }
  for (const [k, v] of a) if (!b.has(k)) out.push({ t: 'del', ...v });
  return out.sort((x, y) => KIND_ORDER.indexOf(x.kind) - KIND_ORDER.indexOf(y.kind));
}
async function beginChanges(label) {
  let s = lastState;
  try { const r = await fetch('/api/state').then(r => r.json()); if (!r.error) s = r; } catch { /* keep the last known state */ }
  chg = { label, base: s ? snap(s) : new Map(), t: Date.now(), html: '' };
  $('changes').hidden = false;
  $('changes').innerHTML = `<div class="chg-head">🔍 What changed <small>after <code></code></small></div><div class="chg-none">Watching the cluster…</div>`;
  $('changes').querySelector('code').textContent = label;
}
function renderChanges(s) {
  if (!chg || Date.now() - chg.t > 120000) return;
  const rows = diff(chg.base, snap(s)), MAX = 12;
  const tag = { add: ['NEW'], chg: ['CHANGED'], del: ['GONE'] };
  let body;
  if (!rows.length) {
    body = Date.now() - chg.t < 2500 ? 'Watching the cluster…'
      : 'Nothing in the cluster changed. Commands that only read (get, describe, logs…) never modify anything.';
    body = `<div class="chg-none">${body}</div>`;
  } else {
    body = rows.slice(0, MAX).map(r => `<div class="chg-row ${r.t}"><span class="tag">${tag[r.t][0]}</span><span>${KIND_ICON[r.kind]} ${r.kind} <b>${esc(r.name)}</b> ` +
      (r.t === 'chg' ? `<em>${esc(r.was)} → ${esc(r.desc)}</em>` : r.t === 'add' ? `<em>${esc(r.desc)}</em>` : '<em>removed</em>') + '</span></div>').join('') +
      (rows.length > MAX ? `<div class="chg-none">…and ${rows.length - MAX} more</div>` : '');
  }
  if (chg.html !== body) { chg.html = body; $('changes').querySelectorAll('.chg-row, .chg-none').forEach(n => n.remove()); $('changes').insertAdjacentHTML('beforeend', body); }
}

$('reset').onclick = async () => {
  if (busy || playing) return;
  if (!confirm('Reset the cluster?\n\nThis removes everything you created in the lessons (pods, deployments, services, Helm releases, extra namespaces, node taints/labels) and your saved files. Your lesson progress is kept.')) return;
  busy = true; $('line').classList.add('busy');
  print('$ reset cluster\n', 'c');
  $('why').innerHTML = `<b>What's happening?</b> Everything the lessons created is being deleted, so you can start again from a clean cluster.`;
  await beginChanges('Reset cluster');
  let r;
  try { r = await fetch('/api/reset', { method: 'POST', body: '{}' }).then(r => r.json()); }
  catch { r = { output: 'Could not reach the lab server.\n', code: 1 }; }
  print(r.output, 'o' + (r.code ? ' e' : ''));
  busy = false; $('line').classList.remove('busy'); $('in').focus();
  refresh(); setTimeout(refresh, 1000);
};

route(); refresh(); setInterval(refresh, 1500);
