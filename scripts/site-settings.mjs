/**
 * Manage the live site's one combined secret, which holds every setting it used to keep separately.
 * Values are never printed.
 *
 *   node scripts/site-settings.mjs plan               # list what would be combined (changes nothing)
 *   node scripts/site-settings.mjs combine            # build the combined secret, stage it with no visitors
 *   node scripts/site-settings.mjs switch             # send visitors to the staged version
 *   node scripts/site-settings.mjs set NAME [NAME...] # update from environment variables of the same name
 */
import { execFile, spawn } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

const PROJECT = process.env.GCP_PROJECT || 'mohammed-sufyan-portfolio';
const REGION = process.env.GCP_REGION || 'us-central1';
const SERVICE = process.env.CLOUD_RUN_SERVICE || 'mohammed-sufyan-portfolio';
const BUNDLE = process.env.SECRET_BUNDLE || 'portfolio-secrets';
const STAGE_TAG = 'combined';

const container = (service) => service.spec.template.spec.containers[0];

/** Names the live service still reads from separate secrets. */
export function separateSecrets(service) {
  return (container(service).env ?? [])
    .filter((item) => item.valueFrom?.secretKeyRef && item.name !== 'APP_SECRETS')
    .map((item) => ({
      name: item.name,
      secret: item.valueFrom.secretKeyRef.name,
      version: item.valueFrom.secretKeyRef.key,
    }));
}

/** A copy of the service that reads the combined secret instead of separate ones. */
export function withBundle(service, traffic) {
  const next = structuredClone(service);
  delete next.status;
  delete next.spec.template.metadata?.name;
  container(next).env = [
    ...(container(next).env ?? []).filter((item) => !item.valueFrom?.secretKeyRef),
    { name: 'APP_SECRETS', valueFrom: { secretKeyRef: { name: BUNDLE, key: 'latest' } } },
  ];
  if (traffic) next.spec.traffic = traffic;
  return next;
}

async function gcloud(...args) {
  try {
    const { stdout } = await promisify(execFile)('gcloud', [...args, `--project=${PROJECT}`, '--quiet'], {
      maxBuffer: 16 * 1024 * 1024,
    });
    return stdout;
  } catch (error) {
    throw new Error(`gcloud ${args.slice(0, 3).join(' ')} failed: ${String(error.stderr).trim().split('\n')[0]}`);
  }
}

const describeService = async () =>
  JSON.parse(await gcloud('run', 'services', 'describe', SERVICE, `--region=${REGION}`, '--format=json'));
const readSecret = (secret, version = 'latest') =>
  gcloud('secrets', 'versions', 'access', version, `--secret=${secret}`);
const bundleVersions = async () =>
  (await gcloud('secrets', 'versions', 'list', BUNDLE, '--filter=state!=DESTROYED', '--format=value(name.basename())'))
    .split('\n')
    .filter(Boolean);
const bundleExists = async () =>
  (await gcloud('secrets', 'list', '--format=value(name.basename())')).split('\n').includes(BUNDLE);

/** Pass the value through stdin, so it never appears in a file or the process list. */
async function writeBundle(bundle, exists) {
  const args = exists
    ? ['secrets', 'versions', 'add', BUNDLE]
    : ['secrets', 'create', BUNDLE, '--replication-policy=automatic'];
  await new Promise((resolve, reject) => {
    const child = spawn('gcloud', [...args, '--data-file=-', `--project=${PROJECT}`, '--quiet'], {
      stdio: ['pipe', 'ignore', 'inherit'],
    });
    child.on('error', reject);
    child.on('close', (code) => (code === 0 ? resolve() : reject(new Error('Could not save the combined secret.'))));
    child.stdin.end(JSON.stringify(bundle));
  });
}

/** Apply a service definition. The temporary file names the combined secret but never holds its value. */
async function replaceService(service) {
  const dir = await mkdtemp(join(tmpdir(), 'site-settings-'));
  try {
    await writeFile(join(dir, 'service.json'), JSON.stringify(service), { mode: 0o600 });
    await gcloud('run', 'services', 'replace', join(dir, 'service.json'), `--region=${REGION}`);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

async function checkHealth(url) {
  const response = await fetch(`${url}/api/health`, { signal: AbortSignal.timeout(60_000) });
  const health = await response.json();
  const bad = [
    health.ok !== true && 'health',
    health.sessionSecretConfigured !== true && 'session secret',
    health.turnstileConfigured !== true && 'bot check',
    health.distributedStore !== 'redis' && 'Redis',
  ].filter(Boolean);
  if (bad.length) throw new Error(`Health check failed at ${url}: ${bad.join(', ')}.`);
}

const stagedTarget = (service) => service.status.traffic.find((target) => target.tag === STAGE_TAG);

async function plan() {
  const names = separateSecrets(await describeService()).map((item) => item.name);
  console.log(names.length ? `To the combined secret (${names.length}): ${names.join(', ')}` : 'Already combined.');
}

async function combine() {
  const service = await describeService();
  const separate = separateSecrets(service);
  if (!separate.length) return console.log('Already combined.');
  const live = service.status.traffic.find((target) => target.percent === 100)?.revisionName;
  if (!live) throw new Error('Visitors are split between versions. Finish that first.');

  const values = await Promise.all(
    separate.map(async (item) => [item.name, await readSecret(item.secret, item.version)]),
  );
  await writeBundle(Object.fromEntries(values), await bundleExists());
  await gcloud(
    'secrets', 'add-iam-policy-binding', BUNDLE,
    `--member=serviceAccount:${service.spec.template.spec.serviceAccountName}`,
    '--role=roles/secretmanager.secretAccessor',
  );
  await replaceService(
    withBundle(service, [
      { revisionName: live, percent: 100 },
      { latestRevision: true, percent: 0, tag: STAGE_TAG },
    ]),
  );
  const { url } = stagedTarget(await describeService());
  await checkHealth(url);
  console.log(`Staged with no visitors. Test it at ${url}, then run: node scripts/site-settings.mjs switch`);
}

async function switchOver() {
  const staged = stagedTarget(await describeService());
  if (!staged) throw new Error('Nothing is staged. Run combine first.');
  await checkHealth(staged.url);
  await gcloud('run', 'services', 'update-traffic', SERVICE, `--region=${REGION}`, '--to-latest');
  await gcloud('run', 'services', 'update-traffic', SERVICE, `--region=${REGION}`, `--remove-tags=${STAGE_TAG}`);
  console.log('Visitors now use the combined secret. The old separate secrets are untouched.');
}

async function set(names) {
  if (!names.length) throw new Error('Name at least one setting.');
  const missing = names.filter((name) => !process.env[name]);
  if (missing.length) throw new Error(`Set these environment variables first: ${missing.join(', ')}`);
  const service = await describeService();
  if (separateSecrets(service).length || stagedTarget(service)) throw new Error('Run combine and switch first.');

  const older = await bundleVersions();
  const changes = Object.fromEntries(names.map((name) => [name, process.env[name]]));
  await writeBundle({ ...JSON.parse(await readSecret(BUNDLE)), ...changes }, true);
  // A new revision is what makes the site read the new version.
  await replaceService(withBundle(service));
  await checkHealth(service.status.url);
  // Old versions still count towards the bill until destroyed.
  for (const version of older) await gcloud('secrets', 'versions', 'destroy', version, `--secret=${BUNDLE}`);
  console.log(`Updated ${names.join(', ')}.`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [command, ...names] = process.argv.slice(2);
  const commands = { plan, combine, switch: switchOver, set: () => set(names) };
  try {
    if (!Object.hasOwn(commands, command ?? '')) throw new Error('Use plan, combine, switch or set NAME.');
    await commands[command]();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
