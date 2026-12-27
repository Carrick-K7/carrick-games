// A main push inherits a complete eight-application intent from exactly its
// predecessor. Only an all-application gate can establish a new anchor.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { ids } from './targets.mjs';

const repo = 'Carrick-K7/carrick-games';
const workflow = 259413353;
const limit = 4 * 1024 * 1024;
const positive = (n) => Number.isSafeInteger(n) && n > 0;
const commit = (s) => typeof s === 'string' && /^[0-9a-f]{40}$/.test(s) && !/^0+$/.test(s);
const ancestor = (from, to) => {
  execFileSync('git', ['merge-base', '--is-ancestor', from, to], { stdio: 'ignore' });
};

function scope(plan, check) {
  assert.ok(plan.schema === 3 && plan.mode === 'main' && plan.main === true && plan.repository === repo &&
    plan.ref === 'refs/heads/main' && plan.event === 'push' && typeof plan.full === 'boolean' &&
    typeof plan.run === 'string' && /^[1-9]\d*$/.test(plan.run) &&
    typeof plan.attempt === 'string' && /^[1-9]\d*$/.test(plan.attempt), 'Expected a main push');
  assert.ok(commit(plan.triggerBase) && commit(plan.revision) && plan.triggerBase !== plan.revision);
  check(plan.triggerBase, plan.revision);
  const selected = new Set(plan.targets.map(({ id }) => id));
  assert.ok(selected.size === plan.targets.length && [...selected].every((id) => ids.includes(id)) &&
    (!plan.full || selected.size === ids.length), 'Invalid target set');
  return selected;
}

// Verification jobs have no token. They independently recompute the plan,
// then check that its extra intent names precisely those targets and commits.
export function validateIntent(plan, check = ancestor) {
  const selected = scope(plan, check);
  const { intent, revision, triggerBase } = plan;
  assert.deepEqual(Object.keys(intent).sort(), ['apps', 'gate', 'revision', 'schema']);
  assert.ok(intent.schema === 1 && intent.revision === revision && commit(intent.gate));
  assert.deepEqual(Object.keys(intent.apps).sort(), [...ids].sort());
  assert.equal(intent.gate === revision, plan.full, 'Invalid shared gate');
  if (!plan.full) check(intent.gate, triggerBase);
  const inherited = new Set();
  for (const id of ids) {
    const sha = intent.apps[id];
    assert.ok(commit(sha) && (sha === revision) === selected.has(id), 'Misattributed application intent');
    if (sha !== revision && sha !== intent.gate) inherited.add(sha);
  }
  for (const sha of inherited) {
    check(intent.gate, sha);
    check(sha, triggerBase);
  }
}

function github(path, binary = false) {
  assert.ok(process.env.GH_TOKEN, 'Reading a previous plan requires actions:read');
  let raw;
  try {
    raw = execFileSync('gh', ['api', '--hostname', 'github.com', 'repos/' + repo + '/' + path], {
      maxBuffer: limit, timeout: 20000, stdio: ['ignore', 'pipe', 'ignore'],
    });
  } catch {
    throw Error('Cannot read the predecessor from GitHub Actions');
  }
  return binary ? raw : JSON.parse(raw);
}

function rows(data, key) {
  assert.ok(Array.isArray(data[key]) && data.total_count === data[key].length, 'Partial GitHub result');
  return data[key];
}

function latest(api, sha) {
  const page = api('actions/workflows/' + workflow + '/runs?branch=main&event=push&head_sha=' + sha + '&per_page=100');
  const runs = rows(page, 'workflow_runs');
  for (const run of runs) {
    assert.ok(run.workflow_id === workflow && run.path === '.github/workflows/deploy.yml' &&
      run.repository.full_name === repo && run.head_repository.full_name === repo &&
      run.event === 'push' && run.head_branch === 'main' && run.head_sha === sha &&
      [run.id, run.run_number, run.run_attempt].every(positive), 'Untrusted predecessor run');
  }
  return runs.sort((a, b) => b.run_number - a.run_number || b.id - a.id || b.run_attempt - a.run_attempt)[0];
}

// Read just the bounded regular file in memory. Never extract paths or execute
// downloaded code. A duplicate JSON field cannot have two interpretations.
function unpack(bytes) {
  const script = `
import io, json, stat, sys, zipfile
def unique(items):
    if len(dict(items)) != len(items):
        raise ValueError("Duplicate field")
    return dict(items)
with zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read())) as z:
    member, = z.infolist()
    if (member.orig_filename != 'apps.json' or not 0 < member.file_size <= 4194304
        or member.compress_type not in (zipfile.ZIP_STORED, zipfile.ZIP_DEFLATED)
        or stat.S_IFMT(member.external_attr >> 16) not in (0, stat.S_IFREG)):
        raise ValueError("Invalid app plan member")
    print(json.dumps(json.loads(z.read(member), object_pairs_hook=unique), allow_nan=False))
`;
  try {
    return JSON.parse(execFileSync('python3', ['-I', '-B', '-c', script], {
      input: bytes, maxBuffer: limit, timeout: 5000, stdio: ['pipe', 'pipe', 'ignore'], env: { PATH: process.env.PATH },
    }));
  } catch {
    throw Error('Invalid predecessor plan archive');
  }
}

function readPrevious(api, current) {
  const run = current();
  if (!run || !['completed', 'in_progress'].includes(run.status)) return;
  const sha = run.head_sha;
  const prefix = 'actions/runs/' + run.id;
  const jobs = rows(api(prefix + '/attempts/' + run.run_attempt + '/jobs?per_page=100'), 'jobs')
    .filter((job) => job.name === 'plan');
  if (run.status !== 'completed' && (!jobs.length || jobs[0].status !== 'completed')) return;
  const [job] = jobs;
  assert.ok(jobs.length === 1 && job.status === 'completed' && job.conclusion === 'success' &&
    job.run_id === run.id && job.run_attempt === run.run_attempt && job.head_sha === sha, 'No successful predecessor plan');
  const artifacts = rows(api(prefix + '/artifacts?per_page=100'), 'artifacts')
    .filter((item) => item.name === 'app-plan-' + run.run_attempt);
  if (!artifacts.length && run.status !== 'completed') return;
  const [item] = artifacts;
  assert.ok(artifacts.length === 1 && item.expired === false && item.workflow_run.id === run.id &&
    item.workflow_run.head_sha === sha && positive(item.id) && positive(item.size_in_bytes) &&
    item.size_in_bytes <= limit, 'Missing, expired or ambiguous predecessor plan');
  const raw = api('actions/artifacts/' + item.id + '/zip', true);
  assert.ok(raw.length === item.size_in_bytes && item.digest === 'sha256:' + createHash('sha256').update(raw).digest('hex'),
    'Predecessor plan digest mismatch');
  const previous = unpack(raw);
  assert.ok(previous.revision === sha && previous.run === String(run.id) &&
    previous.attempt === String(run.run_attempt), 'Wrong plan identity');
  const fresh = current();
  if (!fresh || fresh.id !== run.id || fresh.run_attempt !== run.run_attempt) return;
  return previous;
}

export async function releaseIntent(plan, { api = github, check = ancestor, wait = sleep } = {}) {
  const selected = scope(plan, check);
  const revision = plan.revision;
  let gate = revision;
  const apps = {};
  if (!plan.full) {
    // A newer push can start before the preceding plan upload. Wait only for
    // that job, never for any app's tests, and never fall back to an older run.
    const deadline = Date.now() + 180000;
    let previous, newest;
    function current() {
      const run = latest(api, plan.triggerBase);
      // Never accept a stale API response after observing a rerun.
      if (!run || (newest && (run.run_number < newest.run_number ||
        (run.run_number === newest.run_number && (run.id !== newest.id || run.run_attempt < newest.run_attempt)))))
        return;
      newest = run;
      return run;
    }
    for (let attempt = 0; ; attempt++) {
      previous = readPrevious(api, current);
      if (previous) break;
      assert.ok(attempt < 36 && Date.now() < deadline, 'Predecessor plan unavailable. Check its latest full run.');
      await wait(5000);
    }
    validateIntent(previous, check);
    gate = previous.intent.gate;
    Object.assign(apps, previous.intent.apps);
  }
  for (const id of selected) apps[id] = revision;
  const intent = { schema: 1, revision, gate, apps };
  validateIntent({ ...plan, intent }, check);
  return intent;
}
