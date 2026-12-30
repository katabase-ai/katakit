# Reproduce the first preparation batch

The nine AMI, Rice and Beijing cuts prepared together used
[`scripts/prepare-sample-batch-v1.py`](../../../scripts/prepare-sample-batch-v1.py).
The archived script was recovered by reversing the second-batch patch from the
preparation conversation. Its 15,016 bytes match the `scriptSha256` in all nine
prepared and published manifests. Keep both scripts under `scripts/`: each
locates the recipes relative to its parent directory and records its own hash.

From the repository root, check the files with `shasum -a 256`:

```text
57c2ec9e3b11e3fe0ace3ff25a6e476ec41863eac4cf6b0cef8dcf053966930e  scripts/prepare-sample-batch-v1.py
2c85c640d41af853d4778734eab49fc8166c9c59b261d5ab6e7d580a90978e73  scripts/prepare-sample-batch.py
d99f51c0037a080c317cac656fc088eb22dfcbbf7a83c23d47bee14be4aec129  resources/samples/preparation/batch.json
eff3f7b832bafa3345c0eaf7c17915eaaad70036066008ad03ca9b0dbfaac337  resources/samples/preparation/speech-cues.txt
ad23f0691ed56add17db20d573d9d1fdc17474e4cdd86a8ba4918cafe12c641c  resources/samples/preparation/ami-design-kickoff/1.json
```

`batch.json` matches all nine recipe pins. `speech-cues.txt` matches the six
speech reference pins. The AMI recipe hash above identifies the shared input
file in the preparation and consolidated trees. The three AMI cuts use its
input hashes and the manual annotations in `ami.zip`.

Use Python 3.14.6 and the original FFmpeg 8.0.1 build with ffprobe for byte
comparisons. Set `inputs` to the directory containing `ami.avi`, `ami.wav`,
`ami.zip`, `rice.webm` and `beijing.webm`. Set `a2` to the archived seven-file
`ami-design-kickoff/1` directory. That tenth cut is verified and copied intact.
Choose a fresh temporary directory outside Git. No command accesses the network.

```sh
work=$(mktemp -d)
python3 scripts/prepare-sample-batch-v1.py "$inputs" "$a2" "$work/original"
python3 scripts/check-sample-batch.py "$inputs" "$work/original"
```

For a complete comparison, run `diff -qr "$work/original" "$archived"` with
`archived` pointing to the original local review tree if available. To compare
the nine rebuilt cuts against the published file hashes in Git, run:

```sh
python3 - "$work/original" <<'PY'
import hashlib, json, pathlib, sys
root = pathlib.Path("resources/samples")
samples = {s["id"]: s for s in json.loads((root / "catalog.json").read_bytes())["samples"]}
for cut in json.loads((root / "preparation/batch.json").read_bytes())["cuts"]:
    if "publishedManifestSha256" in cut:
        continue  # A2 was copied intact.
    sample = samples[cut["id"]]
    for name in ("audio.mp3", "video.mp4", "captions.vtt", "reference.txt"):
        path = pathlib.Path(sys.argv[1]) / sample["id"] / sample["revision"] / name
        if hashlib.sha256(path.read_bytes()).hexdigest() != sample["files"][name]["sha256"]:
            sys.exit(f"Checksum mismatch: {path}")
PY
```

Publication retained the MP3, MP4, VTT and plain text hashes. It changed
`reference.json` and `sample.json`, which also changes the ZIP. Keep those
published versions separate from local preparation outputs.

For a new review using the expanded assembler, run:

```sh
python3 scripts/prepare-sample-batch.py "$inputs" "$a2" "$work/current"
python3 scripts/check-sample-batch.py "$inputs" "$work/current"
```

The expanded assembler writes its own `scriptSha256` and adds `handoff.json`.
Use the archived assembler for comparisons with first-batch prepared manifests
and bundles.
