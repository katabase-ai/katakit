# Preparing samples

The [Recordings](../sample-data/recordings.md),
[Video links](../sample-data/video-links.md) and
[Research collections](../sample-data/research-collections.md) pages share
their entries with the [gallery](gallery.md). Edit the canonical entries in
`resources/samples/catalog.json`. A missing file or unverified passage should
never appear as a public download.

From the repository root, regenerate both views after any catalogue edit:

```sh
node scripts/generate-sample-catalogues.mjs
```

Review and commit `gallery/shared/resources/catalog.generated.json` and the
three generated pages under `docs/pages/sample-data/` with the canonical
change: `recordings.md`, `video-links.md` and `research-collections.md`.
The generator copies the catalogue and renders Markdown. It does not fetch
or validate media. The overview and usage guide are authored separately;
update their availability notes when the first recordings are published.

## Classify the resource

- For an official **watch link**, check the channel, watch page and region
  restrictions. Describe a listening task. Leave the clip, thumbnail and
  transcript with the publisher.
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
node scripts/generate-sample-catalogues.mjs --check
pnpm -F @katakit/docs check
pnpm docs:export
pnpm -F @katakit/gallery test:ci
pnpm gallery:copy-check
```

Inspect the exported pages under `dist/docs/content/` and the copied
gallery. Verify the consuming website adopts the matching pinned revision.
These automated checks cannot establish media rights, alignment, live delivery
or recognition accuracy. Retire withdrawn entries and remove their actions.
