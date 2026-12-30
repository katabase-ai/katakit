"""Independent checks for the local collection, including source audio alignment."""

import argparse
import array
import hashlib
import json
import statistics
import subprocess
from pathlib import Path


def pcm(path, start, duration):
    samples = array.array("h")
    samples.frombytes(subprocess.check_output([
        "ffmpeg", "-v", "error", "-xerror", *(["-nofind_stream_info"] if start and path.suffix == ".mp4" else []),
        "-ss", f"{start / 1000:.3f}",
        "-t", f"{duration / 1000:.3f}", "-i", path, "-vn",
        "-ac", "1", "-ar", "16000", "-f", "s16le", "-",
    ]))
    if abs(len(samples) - duration * 16) > 16:
        raise ValueError(f"Unexpected sample count for {path}: {len(samples)}")
    return samples


def check(sample, source, directory):
    name = sample["id"]
    for filename, metadata in sample["files"].items():
        file = directory / filename
        with file.open("rb") as stream:
            digest = hashlib.file_digest(stream, "sha256").hexdigest()
        if digest != metadata["sha256"] or file.stat().st_size != metadata["bytes"]:
            raise ValueError(file)
    reference = json.loads((directory / "reference.json").read_text(encoding="utf8"))
    start = sample["sourceStartMs"]
    duration = sample["sourceEndMs"] - start
    if (reference["sourceStartMs"], reference["sourceEndMs"]) != (start, start + duration):
        raise ValueError(f"Wrong reference interval: {name}")
    for cue in reference["segments"]:
        if not 0 <= cue["startMs"] < cue["endMs"] <= duration:
            raise ValueError(cue)
    original = sample.get("mediaFile") or next(key for key in sample["inputs"] if key.endswith((".wav", ".webm")))
    raw = pcm(source / original, start, duration)
    # Compare the same timestamps without searching for a best-fit offset. Downsample
    # the observations to limit memory use while checking the whole cut in thirds.
    scores = []
    for media in ("audio.mp3",) if sample.get("audioOnly") else ("audio.mp3", "video.mp4"):
        decoded = pcm(directory / media, 0, duration)
        n = min(len(raw), len(decoded))
        for third in range(3):
            span = slice(third * n // 3, (third + 1) * n // 3, 17)
            scores.append(statistics.correlation(raw[span], decoded[span]))
    print(name, len(reference["segments"]), "cues, min correlation", round(min(scores), 4))
    if min(scores) < 0.90:
        raise ValueError(f"Check source alignment: {name}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("collection", type=Path)
    args = parser.parse_args()
    collection = json.loads((args.collection / "collection.json").read_text(encoding="utf8"))
    for item in collection["samples"]:
        check(item, args.source, args.collection / item["directory"])
