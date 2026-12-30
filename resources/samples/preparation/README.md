# Local sample collection

Open `index.html` in the generated folder to play the cuts, turn captions on or off,
read the reference and inspect the source. Each recording has a separate page.
The local collection contains four passages from one design meeting, three from
Kennedy’s Rice speech and three from Clinton’s Beijing speech. See
[additional sources](expanded-sources.md) for the other seven excerpts.
All 17 are published. The [catalogue](../catalog.json) pins the final revisions;
the commands below create local review copies.

## Rebuild and check

Use Python 3.11 or later, FFmpeg with libmp3lame, libx264 and AAC, and ffprobe.
The reference build used Python 3.14.6 and FFmpeg 8.0.1. No command downloads
or publishes anything.

1. Keep the five source files outside the checkout. Use the file names and SHA-256
   values in [batch.json](batch.json) and [the AMI recipe](ami-design-kickoff/1.json).
2. Supply the archived seven-file public directory for `ami-design-kickoff/1`.
   The assembler pins its public manifest and bundle, checks the five referenced
   files and copies all seven unchanged. The original A2 preview script produces
   a different local manifest and cannot replace this input. To reconstruct
   the directory, use the [published manifest](https://katakit-samples.katabase.com/ami-design-kickoff/1/sample.json)
   and the five artifact files plus `ami-design-kickoff-1.zip` from its `baseUrl`.
3. From the repository root, give the assembler a new output directory outside Git:

```sh
python3 scripts/prepare-sample-batch-v1.py /path/to/inputs /path/to/public-a2 /path/to/collection
python3 scripts/check-sample-batch.py /path/to/inputs /path/to/collection
```

`collection.json` contains the samples in source order, deferred candidates and
relative paths. Resolve `directory` against the collection root and append a key
from `files`. Each `<id>/1/` holds MP3, MP4, WebVTT, plain text, timed JSON,
`sample.json` and a ZIP containing those six files under `<id>-1/`. Only A2 has
a `baseUrl`. The top-level HTML files are local review aids. The new entries’
`prepared` status describes local encoding; it confers no publication approval.

The assembler checks input hashes, cut order, cue bounds, overlaps within a
speaker, stream durations, full decoding, loudness, peaks and ZIP contents.
It stores the build version, applied audio filter and source intervals. The
second command checks the file inventory and compares decoded audio in thirds
against the original mix or speech at the same source offsets. Rebuild into a
second directory and compare with `diff -qr` to check reproducibility with the
same tools. A different encoder build may produce different bytes.

The recovered assembler matches the script hash in all nine first-batch
prepared and published manifests. A fresh rebuild matched all 82 original
review files byte for byte, including nine prepared ZIPs and the unchanged
A2 files copied from the archive. The independent checker passed. All 36 MP3,
MP4, WebVTT and plain text hashes matched the published files.

Keep generated review files outside Git. Run `pnpm samples:verify` from the
repository root to check the hosted manifests and references against the
catalogue and local preparation sources. This step requires network access.

See [Reproduce the first preparation batch](first-batch.md) for
the file hashes, comparison commands and use of the expanded assembler.
Keep the published metadata intact. See the [worklist](../content-worklist.md)
and [shortlist](../shortlist.md) for selection history.

## Editorial evidence

- AMI: the [corpus licence](https://groups.inf.ed.ac.uk/ami/corpus/license.shtml)
  covers audio, video and manual annotations under CC BY 4.0. The Corner view uses
  the [corrected Edinburgh clock](https://groups.inf.ed.ac.uk/ami/corpus/dataproblems.shtml).
  Sampled frames around the introductions, discussion of regions and final hand
  gestures provide a coarse cross-check. Faces are small. See [A2](ami-design-kickoff/README.md)
  for additional synchronization evidence. New reference cues use speaker-specific
  `words` XML from 1.6.2, retaining false starts and simultaneous speech. Acronym
  separators and nonverbal markers are omitted. Short replies can flash by.
  The A1 final word’s annotated tail extends beyond the audible energy into the
  pause; the caption ends at the media boundary.
- Rice: use the NASA video on Commons and its 240p VP9 clock. The JFK Library
  audio reel has a different timeline. The original selection pass reported an
  Opus packet warning on the full review copy. Each selected interval is decoded
  with FFmpeg’s `-xerror`; the original OGV has not been independently compared.
- Beijing: use the White House Television SATLink copy OA17926. The CNN edition
  has different restrictions. Preserve the library credit. For H3, the machine
  estimate began during applause. Sampled frames show the audience at 883 and
  885 seconds, then Clinton at 886.3 seconds. Speech energy rises around 886.
  The revised start at 885.4 leaves the end of the audience response intact.
- [Speech cues](speech-cues.txt) contain edited speech in source seconds, derived
  from local Whisper `base.en` estimates, checked against the Rice transcript
  and White House remarks linked in the recipe, and adjusted using signal levels.
  Examples include Kennedy’s “cart with wheels” and “last month”, and Clinton’s
  spoken “communities and nations do as well” where the prepared text differs.
  Repeated phrases, audience reactions and exact timing remain provisional.
  Add `sourceStartMs` to each segment time to recover its source position.

The new cuts have no full human listening or viewing pass or independent
word-by-word audit. Machine timing, sampled frames and signal checks cannot
establish those claims. Neither film had a local media copy or sufficient
edition and soundtrack evidence for a dialogue-only cut. All five film
candidates remain listed under `deferred`.
