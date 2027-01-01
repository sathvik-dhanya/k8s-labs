import { FLAG_HELP, FLOWS, GENERIC, KIND_ALIAS, KIND_HELP, STAGES } from './data';

export interface Token { text: string; cls: string; tip: string; }

export const tokens = (cmd: string): string[] => cmd.match(/"[^"]*"|'[^']*'|\S+/g) ?? [];

export function parse(cmd: string) {
  const t = tokens(cmd);
  if (t[0] === 'k') t[0] = 'kubectl';
  const verb = t.slice(1).find(x => !x.startsWith('-')) ?? '';
  return { tool: t[0] ?? '', verb, t };
}

const kindHelp = (w: string) => { const k = w.toLowerCase(); return KIND_HELP[KIND_ALIAS[k] || k]; };

function explainToken(t: string[], i: number, verbIdx: number): [string, string] {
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
  if (pf?.[1] && !prev.includes('=')) return ['arg', `Value for ${prev}.`];
  if (x.startsWith('/') || x.startsWith('./')) return ['arg', 'A file or folder path.'];
  if (/^["']/.test(x)) return ['arg', 'A text value.'];
  if (/^[\w.-]+\/[\w.-]+$/.test(x) && !['install', 'upgrade', 'template'].includes(verb)) {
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

export function explainCommand(cmd: string): Token[] {
  const t = tokens(cmd), verbIdx = t.findIndex((x, i) => i > 0 && !x.startsWith('-'));
  return t.map((text, i) => { const [cls, tip] = explainToken(t, i, verbIdx); return { text, cls, tip }; });
}

export function pathFor(cmd: string, flow?: string): number[] {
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
