# Sample data: published material and deferred film research

Five film excerpts are saved for later: three from _Night of the Living Dead_ and two from _Animal Crackers_. No source files are requested for this release. The two additional speech proposals and four singing proposals were dropped from the worklist.

## Published first batch

The revision-1 handoff and assembled catalogue agree on these IDs. Each published manifest lives at `https://katakit-samples.katabase.com/<id>/1/sample.json`. For reproduction use its source bounds and derivation, especially where preparation refined the [original shortlist](shortlist.md). A1, A4 and H3 changed boundaries.

| Recording and clock                                                                                                                   | Published IDs in shortlist order                                                                     |
| ------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| [AMI ES2002a](https://groups.inf.ed.ac.uk/ami/AMICorpusMirror/amicorpus/ES2002a/), headset mix with Corner camera                     | A1 `ami-team-roles`, A2 `ami-design-kickoff`, A3 `ami-international-design`, A4 `ami-another-remote` |
| [JFK at Rice](https://commons.wikimedia.org/wiki/File:President_Kennedy%27s_Speech_at_Rice_University.ogv), NASA 240p VP9 video clock | J1 `jfk-fifty-years`, J2 `jfk-moon`, J3 `jfk-weekly-cost`                                            |
| [Clinton in Beijing](https://commons.wikimedia.org/wiki/Special:Redirect/page/51868297), original SATLink OA17926 WebM                | H1 `hillary-families`, H2 `hillary-encounters`, H3 `hillary-beijing`                                 |

Local evidence: `$TMPDIR/opencode/sample-collection-public-v1/` contains `collection.json`, `handoff.json`, 70 staged files across ten revisions, `network.json` and `playback.json`. The ten source intervals total 830.64 seconds. Delivery checks covered 20 media variants, 328 cues and ten bundles. A2 passed the user preview. The nine additional clips still need full listening/viewing and independent reference review; automated delivery checks cannot establish those results.

## Published second batch

Seven additional revision-1 excerpts total 598.94 seconds and 184 cues. See the
[preparation notes](preparation/expanded-sources.md) for the selected editions,
rights evidence and timing checks. The two batches together contain 17 excerpts,
1,429.58 seconds and 512 cues. Full human review remains outstanding.

- ICSI Bmr001: `icsi-transcription-pilot`, `icsi-action-items` (audio).
- Kennedy inaugural: `jfk-negotiation`, `jfk-call-to-service` (audio).
- Reagan in Berlin: `reagan-open-this-gate` (audio).
- Michelle Obama: `michelle-power-of-hope`, `michelle-message-to-students` (audio and video).

## Deferred film research

The [film preparation check](shortlist.md#film-preparation-check) records exact paths, parent hashes and analysis windows. `$TMPDIR/opencode/clip-review.9dV08q/` held captions, estimated words, energy measurements and stills only. No moving film or film audio was saved.

- **[Night of the Living Dead](https://archive.org/details/night_of_the_living_dead_dvd), N1–N3.** `Night.mp4` from the uploader-modified `Night.iso`. Library score and no verified cue boundaries. Check the cellar debate N2 first, then television audio in N3 and the encounter transition in N1.
- **[Animal Crackers](https://archive.org/details/marx_brothers_202101), C1–C2.** The [Duke film list](https://cspd.law.duke.edu/publicdomainday/2026#filmanchor) links the exact 1930 MP4 used for timing. Its music coverage remains unverified. Check the letter readback C2 before the introduction in C1.

Use user-supplied material or an authorized local/connected library with documented edition and reuse rights. Verify dialogue-only intervals and transitions throughout; re-time if the edition differs. Do not retrieve scored films from the web to remove music. Preserve all five IDs until prepared or explicitly dispositioned in the combined review.

## Catalogue coverage outside prepared clips

The [catalogue](catalog.json) includes these eight publisher links and four collections. Keep them in the combined review; verify destinations and descriptions before release. A watch URL cannot itself supply recognizer audio.

- SNL: [More Cowbell](https://www.youtube.com/watch?v=cVsQLlk-T0s), [Matt Foley](https://www.youtube.com/watch?v=Xv2VIEY9-A8), [Debbie Downer: Disney World](https://www.youtube.com/watch?v=TfE93xON8jk), [Close Encounter](https://www.youtube.com/watch?v=PfPdYYsEfAE).
- Friends: [Pivot](https://www.youtube.com/watch?v=UJHa8Bjjy1k), [Unagi](https://www.youtube.com/watch?v=A2ijjjk2kEQ), [Rachel’s trifle](https://www.youtube.com/watch?v=ky3KiiUK_D0), [Chandler’s job](https://www.youtube.com/watch?v=fXpVEwEhamw).
- [AMI](https://groups.inf.ed.ac.uk/ami/corpus/) has four published excerpts. [ICSI](https://groups.inf.ed.ac.uk/ami/icsi/) has two. [AliMeeting](https://openslr.org/119) remains link-first pending Mandarin recognition and share-alike packaging checks. [QMSum](https://github.com/Yale-LILY/QMSum) is a text benchmark; preserve underlying provenance.
- [ELITR](https://aclanthology.org/2022.lrec-1.340/) stays optional further reading without public recordings. _It’s a Wonderful Life_ remains excluded for underlying story and music rights.

## If film preparation resumes

1. Match each supplied or authorized copy to the shortlisted edition. Record its checksum, source clock and permissions for excerpting, captioning and redistribution.
2. Review the full passages and surrounding transitions for music and dialogue boundaries, starting with N2 and C2. Adjust offsets for the available edition. Keep any unresolved cuts unavailable.
3. For each cleared passage, prepare the media, transcript and captions. Verify alignment, credits, hashes and bundle contents before updating the catalogue and checking delivery.

Website adoption and release work can proceed independently of film access.
