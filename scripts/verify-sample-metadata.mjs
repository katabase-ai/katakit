import assert from 'node:assert/strict';
import { hash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildSampleCatalog, excerptMetadata, validateRevision } from './sample-catalog.mjs';

// Compare the hosted provenance with local sources without following any URLs
// or file paths supplied by a downloaded manifest.
const verifyPreparation = manifest => {
  const digest = path => hash('sha256', readFileSync(new URL(path, import.meta.url)));
  for (const name of ['batch', 'icsi', 'addresses', 'farewell']) {
    const directory = '../resources/samples/preparation/';
    const plan = readFileSync(new URL(`${directory}${name}.json`, import.meta.url));
    const { cuts, sources } = JSON.parse(plan);
    const cut = cuts.find(item => item.id === manifest.id);
    if (!cut) continue;
    if (cut.publishedManifestSha256) {
      assert.equal(manifest.scriptSha256, digest('prepare-ami-a2.py'));
      return;
    }
    const script = name === 'batch' ? 'prepare-sample-batch-v1.py' : 'prepare-sample-batch.py';
    assert.equal(manifest.scriptSha256, digest(script), 'Assembler checksum mismatch');
    assert.equal(manifest.recipeSha256, hash('sha256', plan), 'Recipe checksum mismatch');
    const pin = manifest.referenceSourceSha256 ?? manifest.referenceSha256;
    const cues = sources[cut.sourceId].cueFile ?? 'speech-cues.txt';
    if (pin) assert.equal(pin, digest(directory + cues), 'Cue file checksum mismatch');
    return;
  }
  assert.fail(`No preparation plan for ${manifest.id}`);
};

// Only the two fixed metadata URLs derived from validated catalogue IDs are fetched.
const readPinned = async (request, url, sha256, bytes) => {
  try {
    const response = await request(url, { redirect: 'error', signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = Buffer.from(await response.arrayBuffer());
    assert.equal(hash('sha256', data), sha256, 'Checksum mismatch');
    if (bytes !== undefined) assert.equal(data.length, bytes, 'Size mismatch');
    return JSON.parse(data);
  } catch (error) {
    throw new Error(`${url}: ${error.message}`, { cause: error });
  }
};

export const verifySampleMetadata = async (index, request = fetch) => {
  const catalog = buildSampleCatalog(index);
  let count = 0;
  for (const sample of catalog.samples) {
    if (sample.readiness !== 'published') continue;
    const entry = index.samples.find(item => item.id === sample.id);
    const source = catalog.sources.find(item => item.id === sample.sourceId);
    const base = new URL('.', sample.manifestUrl).href;
    const manifest = await readPinned(request, sample.manifestUrl, entry.manifestSha256);
    const ref = entry.files['reference.json'];
    const reference = await readPinned(request, base + 'reference.json', ref.sha256, ref.bytes);
    try {
      validateRevision(manifest, reference);
      for (const key of [
        'id',
        'revision',
        'sourceId',
        'readiness',
        'description',
        'language',
        'sourceStartMs',
        'sourceEndMs',
        'credit',
        'licenseEvidence',
        'referenceEvidence',
      ]) {
        assert.equal(manifest[key], sample[key], `Manifest mismatch: ${key}`);
      }
      assert.equal(manifest.baseUrl, base, 'Publication URL mismatch');
      assert.equal(manifest.sourcePage, source.sourceUrl, 'Source URL mismatch');
      assert.equal(manifest.clock, source.clock, 'Source clock mismatch');
      assert.equal(manifest.title, sample.originalTitle, 'Original title mismatch');
      assert.equal(reference.alignment, sample.alignment, 'Alignment mismatch');
      const review = manifest.review.includes('independent transcript review pending')
        ? 'Automated checks covered the media and cue timings. These checks did not include a full human review of the recording or independent verification of the transcript.'
        : manifest.review.replace(/^Local preview approved for publication\. /, '');
      assert.equal(review, sample.review, 'Review mismatch');
      const speech = excerptMetadata(reference.segments, sample.titleCue, entry.titleExcerpt);
      assert.equal(speech.title, sample.title, 'Quoted title mismatch');
      assert.equal(speech.activeSpeakers, sample.activeSpeakers, 'Active speaker count mismatch');
      // The ZIP encloses the manifest, so its separate pin cannot be checked here.
      const files = Object.entries(manifest.artifacts).map(([name, { bytes, sha256 }]) => [
        name,
        { bytes, sha256 },
      ]);
      assert.deepEqual(Object.fromEntries(files), entry.files, 'Artifact pins mismatch');
      verifyPreparation(manifest);
      count++;
    } catch (error) {
      throw new Error(`${sample.id}/${sample.revision}: ${error.message}`, { cause: error });
    }
  }
  return count;
};

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  const index = JSON.parse(
    readFileSync(new URL('../resources/samples/catalog.json', import.meta.url))
  );
  const count = await verifySampleMetadata(index);
  console.log(`Verified pinned manifests and references for ${count} published recordings.`);
}
