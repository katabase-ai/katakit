import assert from 'node:assert/strict';
import { hash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const kinds = {
  'audio.mp3': ['audio', 'audio/mpeg'],
  'video.mp4': ['video', 'video/mp4'],
  'reference.txt': ['transcript', 'text/plain'],
  'reference.json': ['transcript', 'application/json'],
  'captions.vtt': ['captions', 'text/vtt'],
};

const fields = (record, ...allowed) => {
  for (const key of Object.keys(record)) assert(allowed.includes(key), `Unexpected field: ${key}`);
};

const text = (record, ...keys) => {
  for (const key of keys) {
    assert(typeof record[key] === 'string' && record[key].trim(), `Missing ${key}`);
  }
};

const https = value => {
  const url = new URL(value);
  assert(url.protocol === 'https:' && !url.username && !url.password, `Expected HTTPS: ${value}`);
};

const checksum = value => {
  assert.match(value, /^[a-f0-9]{64}$/, 'Expected SHA-256');
};

const size = file => {
  assert(Number.isSafeInteger(file.bytes) && file.bytes > 0, 'Invalid byte count');
  checksum(file.sha256);
};

const readPinned = (path, sha256, bytes) => {
  const data = readFileSync(path);
  assert.equal(hash('sha256', data), sha256, `Checksum mismatch: ${path}`);
  if (bytes !== undefined) assert.equal(data.length, bytes, `Size mismatch: ${path}`);
  return JSON.parse(data);
};

export const validateRevision = (manifest, reference) => {
  const { sourceStartMs, sourceEndMs, artifacts } = manifest;
  const duration = sourceEndMs - sourceStartMs;
  assert(
    Number.isSafeInteger(sourceStartMs) &&
      sourceStartMs >= 0 &&
      Number.isSafeInteger(sourceEndMs) &&
      duration > 0,
    'Invalid cut bounds'
  );
  text(
    manifest,
    'title',
    'description',
    'language',
    'credit',
    'review',
    'encoding',
    'encoder',
    'clock',
    'license'
  );
  https(manifest.sourcePage);
  https(manifest.licenseEvidence);
  checksum(manifest.scriptSha256);
  if (manifest.recipeSha256 !== undefined) checksum(manifest.recipeSha256);
  if (manifest.referenceSourceSha256 !== undefined) checksum(manifest.referenceSourceSha256);
  if (manifest.referenceEvidence !== undefined) {
    https(manifest.referenceEvidence);
    checksum(manifest.referenceSha256 ?? manifest.referenceSourceSha256);
  }
  if (manifest.audioOnly !== undefined) {
    assert.equal(manifest.audioOnly, !Object.hasOwn(artifacts, 'video.mp4'), 'Media kind mismatch');
  }
  if (manifest.indexedRange) {
    const { headerBytes, speechBytes, sourceBytes, headerSha256, speechSha256 } =
      manifest.indexedRange;
    checksum(headerSha256);
    checksum(speechSha256);
    assert(
      headerBytes.length === 2 &&
        speechBytes.length === 2 &&
        [...headerBytes, ...speechBytes, sourceBytes].every(Number.isSafeInteger) &&
        headerBytes[0] === 0 &&
        headerBytes[1] > 0 &&
        headerBytes[1] <= speechBytes[0] &&
        speechBytes[0] < speechBytes[1] &&
        speechBytes[1] <= sourceBytes,
      'Invalid indexed source ranges'
    );
  }
  assert(Object.keys(manifest.inputs).length, 'Missing source inputs');
  for (const input of Object.values(manifest.inputs)) {
    https(input.url);
    checksum(input.sha256);
  }
  for (const name of ['audio.mp3', 'reference.txt', 'reference.json']) {
    assert(Object.hasOwn(artifacts, name), `Missing ${name}`);
  }
  for (const [name, file] of Object.entries(artifacts)) {
    assert(Object.hasOwn(kinds, name), `Unknown artifact: ${name}`);
    assert.equal(file.mime, kinds[name][1], `Incorrect MIME for ${name}`);
    size(file);
    if (name === 'audio.mp3' || name === 'video.mp4') {
      assert.equal(file.durationMs, duration, `Duration mismatch: ${name}`);
      const video = name === 'video.mp4';
      const audio = file.streams.find(stream => stream.codec_name === (video ? 'aac' : 'mp3'));
      assert(
        audio && Number(audio.sample_rate) > 0 && audio.channels > 0,
        `Invalid audio: ${name}`
      );
      if (video)
        assert(
          file.streams.some(stream => stream.codec_name === 'h264'),
          'Missing video'
        );
    }
  }
  for (const key of ['sourceId', 'sourceStartMs', 'sourceEndMs']) {
    assert.equal(reference[key], manifest[key], `Reference mismatch: ${key}`);
  }
  text(reference, 'alignment', 'review');
  if (manifest.alignment !== undefined) assert.equal(manifest.alignment, reference.alignment);
  assert(Array.isArray(reference.segments) && reference.segments.length, 'Missing reference cues');
  const seen = new Set();
  for (const cue of reference.segments) {
    text(cue, 'id', 'text');
    if (manifest.speakers && cue.speaker) {
      assert(Object.hasOwn(manifest.speakers, cue.speaker), `Unknown speaker: ${cue.speaker}`);
    }
    if (manifest.speaker && cue.speaker)
      assert.equal(cue.speaker, manifest.speaker, 'Speaker mismatch');
    assert(!seen.has(cue.id), `Duplicate cue: ${cue.id}`);
    seen.add(cue.id);
    assert(
      Number.isSafeInteger(cue.startMs) &&
        Number.isSafeInteger(cue.endMs) &&
        cue.startMs >= 0 &&
        cue.startMs < cue.endMs &&
        cue.endMs <= duration,
      `Invalid cue bounds: ${cue.id}`
    );
  }
};

// The v1 title remains in the immutable manifest. Display titles and speaker counts
// use only the selected revision's reference, never an automatic diarization guess.
export const excerptMetadata = (segments, titleCue, titleExcerpt) => {
  const speech = segments.filter(
    cue =>
      ![
        '[Applause]',
        '[Audience reaction]',
        '[Sustained audience response]',
        '[Laughter]',
      ].includes(cue.text)
  );
  for (const cue of speech) text(cue, 'speaker');
  const quote = speech.find(cue => cue.id === titleCue);
  assert(quote, `Missing spoken title cue: ${titleCue}`);
  if (titleExcerpt !== undefined) {
    assert(
      typeof titleExcerpt === 'string' && titleExcerpt.trim() && quote.text.includes(titleExcerpt),
      `Title excerpt must be contiguous in ${titleCue}`
    );
  }
  const words = (titleExcerpt ?? quote.text).replace(/(?:,| —)$/, '');
  return {
    title: `“${words}${/[.?!]$/.test(words) ? '' : '…'}”`,
    titleCue,
    activeSpeakers: new Set(speech.map(cue => cue.speaker)).size,
  };
};

const assembledSample = (entry, source, root) => {
  const { id, revision, sourceId, readiness, bundle } = entry;
  const directory = resolve(root, 'resources/samples/revisions', id, revision);
  const published = readiness === 'published';
  const preparation = entry.preparation;
  if (preparation) {
    fields(preparation, 'manifestSha256', 'bundle');
    size(preparation.bundle);
    checksum(preparation.manifestSha256);
  }
  const prepared =
    preparation && readPinned(resolve(directory, 'prepared.json'), preparation.manifestSha256);
  const manifest = published
    ? readPinned(resolve(directory, 'sample.json'), entry.manifestSha256)
    : prepared;
  assert(manifest, `Missing preparation: ${id}`);
  if (prepared) {
    assert.equal(prepared.readiness, 'prepared');
    assert.equal(prepared.baseUrl, undefined);
    // Publication may replace the preparation credit with the catalogue's full source citation.
    assert.deepEqual(
      manifest,
      {
        ...prepared,
        ...(published && manifest.credit === source.credit ? { credit: source.credit } : {}),
        ...(published ? { baseUrl: manifest.baseUrl, readiness: 'published' } : {}),
        review: manifest.review,
        artifacts: {
          ...prepared.artifacts,
          'reference.json': manifest.artifacts['reference.json'],
        },
      },
      `Prepared revision differs: ${id}`
    );
  }
  for (const key of ['id', 'revision', 'sourceId', 'readiness']) {
    assert.equal(manifest[key], entry[key], `Manifest mismatch: ${key}`);
  }
  const { baseUrl, sourceStartMs, sourceEndMs, title, description, language, credit, review } =
    manifest;
  assert.equal(manifest.clock, source.clock, `Source clock mismatch: ${id}`);
  assert.equal(manifest.sourcePage, source.sourceUrl, `Source page mismatch: ${id}`);
  const ref = manifest.artifacts['reference.json'];
  const reference = readPinned(
    resolve(directory, published ? 'reference.json' : 'prepared-reference.json'),
    ref.sha256,
    ref.bytes
  );
  validateRevision(manifest, reference);
  if (published && prepared) {
    const original = prepared.artifacts['reference.json'];
    const local = readPinned(
      resolve(directory, 'prepared-reference.json'),
      original.sha256,
      original.bytes
    );
    assert.deepEqual(reference, { ...local, review: manifest.review }, `Reference changed: ${id}`);
  }
  const summary = {
    id,
    revision,
    sourceId,
    readiness,
    ...excerptMetadata(reference.segments, entry.titleCue, entry.titleExcerpt),
    originalTitle: title,
    description,
    language,
    credit,
    // Keep the original publication notes in the pinned files.
    review: review.includes('independent transcript review pending')
      ? 'Automated checks covered the media and cue timings. These checks did not include a full human review of the recording or independent verification of the transcript.'
      : review.replace(/^Local preview approved for publication\. /, ''),
    alignment: reference.alignment,
    licenseEvidence: manifest.licenseEvidence,
    referenceEvidence: manifest.referenceEvidence,
    audioOnly: !Object.hasOwn(manifest.artifacts, 'video.mp4'),
    sourceStartMs,
    sourceEndMs,
    durationMs: sourceEndMs - sourceStartMs,
  };
  if (!published) return summary;
  assert.equal(baseUrl, `https://katakit-samples.katabase.com/${id}/${revision}/`);
  const artifacts = Object.entries(manifest.artifacts).map(([name, file]) => ({
    kind: kinds[name][0],
    url: baseUrl + name,
    bytes: file.bytes,
    mimeType: file.mime,
    sha256: file.sha256,
  }));
  if (bundle) {
    size(bundle);
    artifacts.push({
      kind: 'bundle',
      url: `${baseUrl}${id}-${revision}.zip`,
      bytes: bundle.bytes,
      mimeType: 'application/zip',
      sha256: bundle.sha256,
    });
  }
  return {
    ...summary,
    manifestUrl: `${baseUrl}sample.json`,
    artifacts,
  };
};

// Evidence is editorial and stays in the index. Never ship third-party transcripts.
const videoLink = entry => {
  const { dialogue, ...link } = entry;
  fields(
    link,
    'id',
    'title',
    'description',
    'focus',
    'sourceUrl',
    'show',
    'publisher',
    'publisherTitle'
  );
  text(link, 'title', 'description', 'focus', 'show', 'publisher', 'publisherTitle');
  https(link.sourceUrl);
  if (!dialogue) return link;
  fields(dialogue, 'videoId', 'quote', 'location', 'textUrl', 'roleUrl', 'speakers', 'basis');
  text(dialogue, 'videoId', 'quote', 'location', 'basis');
  assert.match(dialogue.videoId, /^[a-zA-Z0-9_-]{11}$/);
  assert.equal(
    link.sourceUrl,
    `https://www.youtube.com/watch?v=${dialogue.videoId}`,
    'Video evidence mismatch'
  );
  https(dialogue.textUrl);
  https(dialogue.roleUrl);
  assert(dialogue.quote.length < 90 && !/[\r\n]/.test(dialogue.quote), 'Expected short dialogue');
  const speakers = dialogue.speakers;
  if (speakers !== undefined) {
    assert(Array.isArray(speakers) && speakers.length > 0, 'Missing speaking roles');
    for (const name of speakers) assert(typeof name === 'string' && name.trim(), 'Missing role');
    assert.equal(
      new Set(speakers.map(name => name.trim().toLowerCase())).size,
      speakers.length,
      'Repeated speaker'
    );
  }
  return {
    ...link,
    originalTitle: link.title,
    title: `“${dialogue.quote}”`,
    activeSpeakers: speakers?.length,
  };
};

/** Validate the canonical index and project only public fields into portable consumers. */
export const buildSampleCatalog = (index, root) => {
  fields(
    index,
    'schemaVersion',
    'sources',
    'samples',
    'showDescriptions',
    'clips',
    'collections',
    'deferred'
  );
  const { schemaVersion, sources, samples, showDescriptions, clips, collections, deferred } = index;
  assert.equal(schemaVersion, 1);
  const seen = new Set();
  for (const entries of [sources, samples, clips, collections]) {
    assert(Array.isArray(entries), 'Expected a catalogue array');
    for (const { id } of entries) {
      assert.match(id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
      assert(!seen.has(id), `Duplicate ID: ${id}`);
      seen.add(id);
    }
  }
  for (const source of sources) {
    fields(source, 'id', 'title', 'description', 'credit', 'sourceUrl', 'collectionId', 'clock');
    text(source, 'title', 'description', 'credit', 'clock');
    https(source.sourceUrl);
    if (source.collectionId !== undefined) {
      assert(
        collections.some(item => item.id === source.collectionId),
        'Unknown collection'
      );
    }
  }
  const shows = [...new Set(clips.map(clip => clip.show))];
  assert(
    showDescriptions && typeof showDescriptions === 'object' && !Array.isArray(showDescriptions),
    'Expected show descriptions'
  );
  fields(showDescriptions, ...shows);
  text(showDescriptions, ...shows);
  assert(Array.isArray(deferred), 'Expected deferred sources');
  for (const item of deferred) {
    fields(item, 'source', 'shortlistIds', 'reason');
    text(item, 'source', 'reason');
    assert(Array.isArray(item.shortlistIds) && item.shortlistIds.length);
    for (const id of item.shortlistIds) {
      assert.match(id, /^[A-Z]\d+$/);
      assert(!seen.has(id), `Duplicate shortlist ID: ${id}`);
      seen.add(id);
    }
  }
  for (const link of collections) {
    fields(link, 'id', 'title', 'description', 'sourceUrl', 'focus');
    text(link, 'title', 'description', 'focus');
    https(link.sourceUrl);
  }
  const excerpts = samples.map(entry => {
    const { id, revision, sourceId, readiness, title, description } = entry;
    assert.match(revision, /^[1-9]\d*$/);
    const source = sources.find(source => source.id === sourceId);
    assert(source, `Unknown source: ${sourceId}`);
    assert(!entry.artifacts, 'Artifacts belong in the revision manifest');
    const keys = ['id', 'revision', 'sourceId', 'readiness'];
    if (readiness === 'published' || readiness === 'prepared') {
      fields(
        entry,
        ...keys,
        'titleCue',
        'titleExcerpt',
        'preparation',
        ...(readiness === 'published' ? ['manifestSha256', 'bundle'] : [])
      );
      return assembledSample(entry, source, root);
    }
    assert(['candidate', 'retired'].includes(readiness), `Unknown readiness: ${readiness}`);
    fields(entry, ...keys, 'title', 'description');
    text(entry, 'title', 'description');
    return { id, revision, sourceId, title, description, readiness };
  });
  return {
    schemaVersion,
    sources,
    samples: excerpts,
    showDescriptions,
    clips: clips.map(videoLink),
    collections,
  };
};
