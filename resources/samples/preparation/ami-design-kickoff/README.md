# A2 · Whose price is €25?

Open `review.html` in the generated directory. Play the whole exchange with captions
and check the audio-only version. Listen for the distinction between the €25 selling
price and the €12.50 cost ceiling. Does the ending convey that the retail price is
still uncertain? Check the volume of each voice, the short acknowledgements over
other speech and whether the final “Um” sounds natural at the cut.

## Reproduce this local preview

Use Python 3.11+ and FFmpeg with ffprobe, libmp3lame and libx264. The first build
used Python 3.14.6 and FFmpeg 8.0.1. Place the three files linked under `inputs` in
[the recipe](1.json) together as `ami.wav`, `ami.avi` and `ami.zip`. Keep the originals
and generated directory outside Git. From the repository root, supply the source
directory and a new output path:

```sh
python3 scripts/prepare-ami-a2.py /path/to/inputs /path/to/review
```

The script verifies SHA-256 before reading the annotations, checks cue coverage
and bounds, encodes both variants, then counts decoded samples and frames.
`sample.json` records the build, file sizes, streams and hashes. Other encoder
builds can produce different bytes. Keep this candidate local until review.

## How the boundaries and timing were chosen

- The interval includes source millisecond 465200 and excludes 530800. The previous
  utterance ends at 462.97 s. B opens the finance discussion at 465.51 s. The last
  “Um” ends at 530.20 s, before D's “Alright” at 531.58 s and the next question.
  The cut keeps 310 ms before speech and 600 ms after it. No internal pauses were removed.
- [AMI reports synchronized Edinburgh video](https://groups.inf.ed.ac.uk/ami/corpus/dataproblems.shtml).
  Corner frames sampled around D's gestures agree with `handGesture/ES2002a.D.hand.xml`:
  the raised hand during the pricing recap (497.72–502.92 s) and the gesture during
  “Our sale” (518.32–520.52 s). Use the same timestamps for both tracks. Their
  different total lengths provide no basis for shifting or stretching this excerpt.
  The wide view limits visual precision. A full playback check is still pending.
- The original mix measured −42.4 LUFS with a −16 dBFS peak. Both variants use
  +21 dB gain and a latency-compensated limiter to protect peaks. AMI reports
  headset placement issues for participant 1 in this meeting.
- `reference.json` and `captions.vtt` preserve overlapping cues. For example,
  `B-624-635` spans `ES2002a.B.words624` through `ES2002a.B.words635` in
  `words/ES2002a.B.words.xml`. Add `sourceStartMs` to each timestamp to recover
  source time. The reference preserves fillers, shows truncated words with a
  hyphen and renders disfluency markers as dashes. Timing follows the corpus
  annotations; individual cue edges may include pauses. Review against the audio
  before treating this as an independently checked transcript.

Credit: [AMI Meeting Corpus](https://groups.inf.ed.ac.uk/ami/corpus/), ES2002a,
Mix-Headset, Corner and manual annotations 1.6.2. The [corpus licence](https://groups.inf.ed.ac.uk/ami/corpus/license.shtml)
covers recordings and annotations under [CC BY 4.0 International](https://creativecommons.org/licenses/by/4.0/).
See the recipe for source URLs, modifications and hashes.
