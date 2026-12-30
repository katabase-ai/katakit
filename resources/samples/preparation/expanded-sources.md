# Additional meeting and speech samples

These are separate local batches. Keep the original ten published directories
unchanged. Each plan has exact source links, credits, hashes, intervals and
editorial notes. Its paired cue file uses source seconds with exclusive end times.

- [ICSI Bmr001](icsi.json): an authentic three-person meeting, 2 February 2000.
  The [Edinburgh distribution](https://groups.inf.ed.ac.uk/ami/icsi/) was offline
  during preparation. The indexed distributor terms and
  [pinned mirror](https://huggingface.co/datasets/aaronyee/icsi-meeting-corpus/tree/ea358f7db63cd68c59b22d7990918f326480215f)
  support CC BY 4.0. Keep the original authors’ citation from the
  [published credit](https://katakit-samples.katabase.com/icsi-action-items/1/sample.json) with any reuse.
  The inputs come from an immutable revision of a mirror of
  release 1.0. Its `Bmr001.mrt` v2 contains the original turns and warns about
  imperfect channel synchronization. [I1 and I2](icsi-cues.txt) use the mixed
  recording and the NXT speaker files to split longer turns. The transcript
  preserves interruptions and restarts, including the unresolved question of
  in-house versus external transcription. The second cut stops before the
  spoken-digit exercise. No camera track is available.
- [Kennedy and Reagan](addresses.json): each audio-only sample uses the speech
  recording linked in its plan. The Kennedy recording starts after the oath.
  The separate inauguration film lists opening music and was excluded. Reagan's
  recording comes from the Miller Center via Commons. The library's WHTV 439
  video has a documented gap and a different clock. [The reference](addresses-cues.txt)
  uses the government texts and local speech recognition estimates. R1 keeps the
  repeated phrase about human liberty and the full audience response between
  the two appeals. A separate recognition pass over seconds 744–752 confirmed
  the words after the crowd; the first pass placed them several seconds early.
- [Michelle Obama](farewell.json): the White House labels this recording public
  domain. Only its MP4 index and the byte interval covering the selected part of
  the closing speech were acquired. M1 and M2 use the original MP4 clock.
  The [reference](farewell-cues.txt) follows the White House remarks. A short
  recognition pass from 1179.65 s recovered M2's opening after applause. The
  cut ends before the acknowledgements. The two excerpts are independent.

## Local preparation

Use the Python and FFmpeg tools in [the preparation guide](README.md). Place
each plan's inputs under their exact keys in a source directory outside Git.
For `michelle.mp4`, follow `indexedRange` in the plan: use HTTP ranges
`0-630754` and `659497472-846715391` only. Check both 206 responses and payload
hashes. In a new empty binary file, write the index and `struct.pack(">I4s",
879614882 - 630755, b"mdat")`, seek to byte 659497472, and write the second
payload. This sparse cache is for indexed extraction only. Probing from the
beginning encounters the absent opening packets. The encoder skips that scan,
seeks to the selected material and treats decode errors there as fatal.

Run once per plan, substituting `icsi`, `addresses` or `farewell` and choosing a
new output folder each time. The `-` occupies the unused published-A2 argument.

```sh
python3 scripts/prepare-sample-batch.py /path/to/inputs - /path/to/output --plan resources/samples/preparation/icsi.json
python3 scripts/check-sample-batch.py /path/to/inputs /path/to/output
```

Open the output `index.html` and use Play. The `collection.json` entries contain
the full local manifests. `handoff.json` maps IDs to relative directories and
file metadata. Resolve file keys against those directories. No hosted URLs are
assigned by the assembler. Each ZIP contains `sample.json`, MP3, reference text,
timed reference JSON, WebVTT and, for M1 and M2, MP4.

The source clocks, signal levels, captions, local Whisper `base.en` estimates
and sampled frames support editorial decisions. The assembled references are
edited, with approximate timing. Full human listening, viewing and independent
transcript audit remain separate from the automated checks.
