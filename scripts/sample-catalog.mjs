import assert from 'node:assert/strict';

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

const durationOf = ({ sourceStartMs, sourceEndMs }) => {
  assert(
    Number.isSafeInteger(sourceStartMs) &&
      sourceStartMs >= 0 &&
      Number.isSafeInteger(sourceEndMs) &&
      sourceEndMs > sourceStartMs,
    'Invalid cut bounds'
  );
  return sourceEndMs - sourceStartMs;
};

export const validateRevision = (manifest, reference) => {
  const { artifacts } = manifest;
  const duration = durationOf(manifest);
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

// URLs, content types and duration follow from the revision and its file pins.
const publishedSample = (entry, source) => {
  const {
    id,
    revision,
    sourceId,
    readiness,
    title,
    titleCue,
    activeSpeakers,
    originalTitle,
    description,
    sourceStartMs,
    sourceEndMs,
    files,
    bundle,
  } = entry;
  const { recording } = source;
  text(entry, 'title', 'titleCue', 'originalTitle', 'description');
  assert.match(title, /^“[^\r\n]+”$/, 'Expected a quoted title');
  if (entry.titleExcerpt !== undefined) text(entry, 'titleExcerpt');
  if (entry.review !== undefined) text(entry, 'review');
  if (entry.alignment !== undefined) text(entry, 'alignment');
  assert(Number.isSafeInteger(activeSpeakers) && activeSpeakers > 0, 'Invalid speaker count');
  checksum(entry.manifestSha256);
  fields(files, ...Object.keys(kinds));
  for (const name of ['audio.mp3', 'reference.txt', 'reference.json', 'captions.vtt']) {
    assert(Object.hasOwn(files, name), `Missing ${name}`);
  }
  const baseUrl = `https://katakit-samples.katabase.com/${id}/${revision}/`;
  const artifacts = Object.entries(files).map(([name, file]) => {
    fields(file, 'bytes', 'sha256');
    size(file);
    return {
      kind: kinds[name][0],
      url: baseUrl + name,
      bytes: file.bytes,
      mimeType: kinds[name][1],
      sha256: file.sha256,
    };
  });
  fields(bundle, 'bytes', 'sha256');
  size(bundle);
  artifacts.push({
    kind: 'bundle',
    url: `${baseUrl}${id}-${revision}.zip`,
    bytes: bundle.bytes,
    mimeType: 'application/zip',
    sha256: bundle.sha256,
  });
  return {
    id,
    revision,
    sourceId,
    readiness,
    title,
    titleCue,
    activeSpeakers,
    originalTitle,
    description,
    language: recording.language,
    credit: recording.credit ?? source.credit,
    review: entry.review ?? recording.review,
    alignment: entry.alignment ?? recording.alignment,
    licenseEvidence: recording.licenseEvidence,
    referenceEvidence: recording.referenceEvidence,
    audioOnly: !Object.hasOwn(files, 'video.mp4'),
    sourceStartMs,
    sourceEndMs,
    durationMs: durationOf(entry),
    manifestUrl: baseUrl + 'sample.json',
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
export const buildSampleCatalog = index => {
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
    fields(
      source,
      'id',
      'title',
      'description',
      'credit',
      'sourceUrl',
      'collectionId',
      'clock',
      'recording'
    );
    const { recording } = source;
    if (recording !== undefined) {
      fields(
        recording,
        'language',
        'credit',
        'alignment',
        'review',
        'licenseEvidence',
        'referenceEvidence'
      );
      text(recording, 'language', 'alignment', 'review');
      if (recording.credit !== undefined) text(recording, 'credit');
      https(recording.licenseEvidence);
      if (recording.referenceEvidence !== undefined) https(recording.referenceEvidence);
    }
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
    const keys = ['id', 'revision', 'sourceId', 'readiness', 'title', 'description'];
    if (readiness === 'published') {
      fields(
        entry,
        ...keys,
        'titleCue',
        'titleExcerpt',
        'activeSpeakers',
        'originalTitle',
        'sourceStartMs',
        'sourceEndMs',
        'alignment',
        'review',
        'manifestSha256',
        'files',
        'bundle'
      );
      assert(source.recording, `Missing recording metadata: ${sourceId}`);
      return publishedSample(entry, source);
    }
    assert(
      ['candidate', 'prepared', 'retired'].includes(readiness),
      `Unknown readiness: ${readiness}`
    );
    fields(entry, ...keys);
    text(entry, 'title', 'description');
    return { id, revision, sourceId, title, description, readiness };
  });
  return {
    schemaVersion,
    sources: sources.map(({ recording: _recording, ...source }) => source),
    samples: excerpts,
    showDescriptions,
    clips: clips.map(videoLink),
    collections,
  };
};
