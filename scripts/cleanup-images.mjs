/**
 * Delete old Cloud Run images so they stop adding to the storage bill.
 *
 *   node scripts/cleanup-images.mjs            # list what would go (changes nothing)
 *   node scripts/cleanup-images.mjs --delete   # delete them
 *
 * Always keeps the newest images (KEEP_IMAGES, default 2: the live one and the one before it) and every image the live service uses.
 * Runs after a successful deploy and smoke test, locally and in GitHub Actions.
 */
import { execFile } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);

const isIndex = (image) => /index|manifest\.list/.test(image.metadata?.mediaType ?? '');

/**
 * Split images into keep and remove. Throws instead of guessing when something looks wrong.
 * GitHub builds store one release as an index plus the parts it points at; a set is kept or removed whole.
 * @param {{ version: string, createTime: string, metadata?: { mediaType?: string } }[]} images
 * @param {string[]} liveDigests
 * @param {number} keep how many of the newest releases to keep
 * @param {Map<string, string[]>} parts index digest -> digests it points at
 */
export function planCleanup(images, liveDigests, keep, parts = new Map()) {
  if (!Number.isInteger(keep) || keep < 2) throw new Error('KEEP_IMAGES must be a whole number, 2 or more.');
  if (!liveDigests.length) throw new Error('Could not tell which image is live.');
  const known = new Set(images.map((image) => image.version));
  const lost = liveDigests.filter((digest) => !known.has(digest));
  if (lost.length) throw new Error(`Live image is not in the list: ${lost.join(', ')}`);
  const unread = images.filter((image) => isIndex(image) && !parts.get(image.version)?.length);
  if (unread.length) throw new Error(`Could not read the parts of ${unread.length} images.`);

  const newest = [...images].sort((a, b) => Date.parse(b.createTime) - Date.parse(a.createTime));
  const partDigests = new Set([...parts.values()].flat());
  const releases = newest.filter((image) => !partDigests.has(image.version));
  const kept = new Set([...liveDigests, ...releases.slice(0, keep).map((image) => image.version)]);
  // The live image can be recorded as a part, so keep the set it belongs to as well.
  for (const [index, digests] of parts) if (digests.some((digest) => kept.has(digest))) kept.add(index);
  for (const [index, digests] of parts) if (kept.has(index)) digests.forEach((digest) => kept.add(digest));

  const remove = newest.filter((image) => !kept.has(image.version));
  return {
    keep: newest.filter((image) => kept.has(image.version)),
    // Google refuses to delete a part while its index still exists.
    remove: [remove.filter(isIndex), remove.filter((image) => !isIndex(image))],
  };
}

/** Read which parts each index points at, straight from the registry. */
async function readParts(images, region, path) {
  const token = (await gcloud('auth', 'print-access-token')).trim();
  const indexes = images.filter(isIndex);
  const parts = new Map();
  await inParallel(indexes, async ({ version }) => {
    const response = await fetch(`https://${region}-docker.pkg.dev/v2/${path}/manifests/${version}`, {
      headers: {
        authorization: `Bearer ${token}`,
        accept: 'application/vnd.oci.image.index.v1+json, application/vnd.docker.distribution.manifest.list.v2+json',
      },
    });
    if (!response.ok) throw new Error(`Could not read image ${version.slice(7, 19)}: HTTP ${response.status}`);
    parts.set(version, (await response.json()).manifests.map((part) => part.digest));
  });
  return parts;
}

async function inParallel(items, work) {
  const queue = [...items];
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      for (let next = queue.shift(); next; next = queue.shift()) await work(next);
    }),
  );
}

async function gcloud(...args) {
  const { stdout } = await run('gcloud', [...args, '--quiet'], { maxBuffer: 64 * 1024 * 1024 });
  return stdout;
}

async function main() {
  const project = process.env.PROJECT || 'mohammed-sufyan-portfolio';
  const region = process.env.REGION || 'us-central1';
  const service = process.env.SERVICE || 'mohammed-sufyan-portfolio';
  const path = `${project}/cloud-run-source-deploy/${service}`;
  const image = `${region}-docker.pkg.dev/${path}`;
  const where = [`--project=${project}`, `--region=${region}`, '--format=json'];

  const [images, live, revisions] = await Promise.all([
    gcloud('artifacts', 'docker', 'images', 'list', image, `--project=${project}`, '--format=json').then(JSON.parse),
    gcloud('run', 'services', 'describe', service, ...where).then(JSON.parse),
    gcloud('run', 'revisions', 'list', `--service=${service}`, ...where).then(JSON.parse),
  ]);
  const names = new Set([
    live.status.latestReadyRevisionName,
    ...live.status.traffic.map((target) => target.revisionName),
  ]);
  const liveDigests = [...names].map((name) => {
    const digest = revisions.find((revision) => revision.metadata.name === name)?.status?.imageDigest;
    if (!digest) throw new Error(`No image found for live revision ${name}.`);
    return digest.split('@').pop();
  });

  const plan = planCleanup(images, [...new Set(liveDigests)], Number(process.env.KEEP_IMAGES || 2), await readParts(images, region, path));
  for (const { version, createTime } of plan.keep) {
    console.log(`keep ${version.slice(7, 19)} ${createTime.slice(0, 16)}${liveDigests.includes(version) ? ' (live)' : ''}`);
  }
  const remove = plan.remove.flat().sort((a, b) => Date.parse(a.createTime) - Date.parse(b.createTime));
  if (!remove.length) return console.log('Nothing to delete.');
  const span = `${remove[0].createTime.slice(0, 10)} to ${remove.at(-1).createTime.slice(0, 10)}`;
  if (!process.argv.includes('--delete')) {
    return console.log(`Would delete ${remove.length} of ${images.length} stored images, from ${span}. Add --delete to do it.`);
  }

  let failed = 0;
  for (const batch of plan.remove) {
    await inParallel(batch, async ({ version }) => {
      try {
        await gcloud('artifacts', 'docker', 'images', 'delete', `${image}@${version}`, '--delete-tags', `--project=${project}`);
      } catch (error) {
        failed += 1;
        console.error(`Could not delete ${version.slice(7, 19)}: ${String(error.stderr || error.message).trim().split('\n')[0]}`);
      }
    });
  }
  console.log(`Deleted ${remove.length - failed} images from ${span}.`);
  if (failed) process.exitCode = 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main();
