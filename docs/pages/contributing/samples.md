# Preparing samples

The [Recordings](../sample-data/recordings.md),
[Video links](../sample-data/video-links.md) and
[Research collections](../sample-data/research-collections.md) pages share
their entries with the [gallery](gallery.md). Edit the canonical entries in
`resources/samples/catalog.json`. A missing file or unverified passage should
never appear as a public download.

See the [preparation guide](https://github.com/katabase-ai/katakit/tree/main/resources/samples/preparation)
for local encoding and verification commands. The
[content worklist](https://github.com/katabase-ai/katakit/blob/main/resources/samples/content-worklist.md)
tracks selected editions, published excerpts and unresolved rights questions.
Preserve the exact bytes of preparation plans and cue files: revision
manifests pin their checksums.

From the repository root, regenerate both views after any catalogue edit:

```sh
node scripts/generate-sample-catalogues.mjs
```

Review and commit `gallery/shared/resources/catalog.generated.json` and the
three generated indexes under `docs/pages/sample-data/` with the canonical
change: `recordings.md`, `video-links.md` and `research-collections.md`.
Include the detail pages in their same-named directories. Keep each ID stable:
it determines the page URL. Retire a withdrawn recording to preserve its URL.

Select a single spoken reference cue for each excerpt’s `titleCue`. For a
long cue, `titleExcerpt` may select a contiguous phrase from it. The
generator quotes that cue and counts distinct speakers with spoken lines.
Applause, laughter and audience reactions do not count. Resolve missing
speaker labels against source evidence before publishing. The original
manifest title stays with the immutable revision and its old index anchor.
The generator validates local metadata and renders a portable snapshot and
Markdown. It never fetches media. Keep the separately authored overview
and usage guide consistent with the published files.

For a prepared excerpt, save the local `sample.json` as `prepared.json`
and `reference.json` as `prepared-reference.json` under
`resources/samples/revisions/<id>/<revision>/`.
Pin the local manifest checksum and ZIP size and checksum in `preparation`
on the catalogue entry. Preserve these pins when publishing: adding delivery
metadata changes the manifest and its enclosing ZIP. Updating the review
note also changes the reference checksum. The generator checks that the
reference text, cue timing and other artifact metadata are unchanged.

For a published excerpt, store the exact public `sample.json` and `reference.json`
bytes under `resources/samples/revisions/<id>/<revision>/`. The catalogue
entry pins `id`, `sourceId`, `revision`, `readiness` and `manifestSha256`.
For an optional `<id>-<revision>.zip`, add `bundle` with its `bytes` and
`sha256` measured separately. Keep media and archives out of the repository.
See `ami-design-kickoff` for a complete example. The generator checks
the reference checksum, source offsets and cue bounds against the manifest.
It derives inline URLs from `baseUrl`; downloads add `?download=1`.

## Classify the resource

- For an official **watch link**, check the channel, watch page and region
  restrictions. Describe a listening task. Leave the clip, thumbnail and
  transcript with the publisher. Keep the old `title` for fragment aliases
  and the exact `publisherTitle` for attribution. For a short spoken title,
  record the video ID, quote, location, text and role sources, and selection
  rationale in `dialogue`. Match the actual edit to speaker turns, including
  other scenes in the upload. A cast list or inferred labels alone cannot
  establish a count. Omit `speakers` when uncertain and omit `dialogue`
  altogether when the quote cannot be verified.
- For a **collection**, link to the dataset and explain the language,
  meeting style, available formats, access terms and licence. Check which
  recordings and annotations the licence covers. A text benchmark can point
  to recordings with separate terms.
- For an **excerpt**, identify the exact recording and edition. Record its
  creator, source URL, credit and rights evidence, including jurisdiction.
  Check the audio, video, transcript and any music separately. For the Beijing
  speech, verify the government copy OA17926; the CNN copy has different
  restrictions. Keep the sample a candidate while any checks are outstanding.

## Choose and document the cut

1. Listen to the recording. Find a self-contained exchange or passage with a
   natural beginning and ending. Preserve pauses and complete turns. If a long
   silence is part of the test, explain why. Otherwise choose a shorter scene.
2. Give each contiguous passage its own sample ID and revision. Reuse the
   recording's source ID for further passages. Never join distant scenes into
   one excerpt. Record start and end offsets on the original source timeline.
3. Keep originals outside Git. Record the source checksum, tool versions and
   exact conversion commands. Derive every audio and video variant from the
   same interval. Check the actual duration, file size, codec, sample rate,
   channels and checksum of each output. Watch for drift at both ends.
4. Trim the reference to the same words. Subtract the cut start from source
   timestamps to place cues on the excerpt timeline. Review boundary cues
   against the audio. Preserve overlapping speakers and mark unknown speakers
   honestly. Document edits, human or machine review and alignment precision.
   Export captions only where the timing supports them.
5. Verify all cue bounds against the decoded duration and listen through the
   entire result. Check the bundle contains the matching files, credit, licence
   and derivation notes. Mark the excerpt prepared after review.

## Before publication

Publish immutable revisions to the configured Cloudflare R2 destination only
after approval. A change to the bytes needs a new revision. Check the public
URL, MIME type, byte ranges, cache policy and checksum. Test download links
from another origin: browsers can ignore the `download` attribute for such
links, so verify the server's `Content-Disposition` behavior as well.

Fetch, seek and decode under the gallery's actual isolation headers. Confirm
CORS and cross-origin resource policy allow the gallery and a separate
application to use the files. Test Preview independently, then test normal-speed
recognition in a compatible demo. Compare the resulting text with the reference.
Record browser and model details separately from build results.

Mark only verified public files as published. Regenerate the gallery snapshot
and catalogue pages, then run these checks from the repository root:

```sh
pnpm samples:check
pnpm -F @katakit/docs check
pnpm docs:export
pnpm -F @katakit/gallery test:ci
pnpm gallery:copy-check
```

Inspect the exported pages under `dist/docs/content/` and the copied
gallery. Verify the consuming website adopts the matching pinned revision.
These automated checks cannot establish media rights, alignment, live delivery
or recognition accuracy. Retire withdrawn entries and remove their actions.
