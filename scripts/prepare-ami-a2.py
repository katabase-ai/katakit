"""Build one local review cut from hash-pinned AMI files. No network access."""

import argparse
import hashlib
import json
import subprocess
import xml.etree.ElementTree as ET
from html import escape
from pathlib import Path
from zipfile import ZipFile


ROOT = Path(__file__).resolve().parents[1]
RECIPE = ROOT / "resources/samples/preparation/ami-design-kickoff/1.json"
SAMPLE = json.loads(RECIPE.read_text(encoding="utf-8"))
START = SAMPLE["sourceStartMs"]
END = SAMPLE["sourceEndMs"]
DURATION = END - START
FILTER = "volume=21dB,alimiter=limit=0.75:level=false:latency=true"


def digest(path):
    with path.open("rb") as source:
        return hashlib.file_digest(source, "sha256").hexdigest()


def read_cues(archive):
    cues = []
    for speaker in "ABCD":
        words = ET.fromstring(archive.read(f"words/ES2002a.{speaker}.words.xml"))
        ends = SAMPLE["cueEndWordIds"].get(speaker, [])
        text = ""
        seen = []
        for word in words:
            start = round(float(word.attrib["starttime"]) * 1000)
            end = round(float(word.attrib["endtime"]) * 1000)
            if end <= START or start >= END:
                continue
            if not START <= start <= end <= END:
                raise ValueError(f"Cut crosses a word: {word.attrib}")
            number = int(word.attrib["{http://nite.sourceforge.net/}id"].split("words")[-1])
            if not text:
                first, onset = number, start
            if word.tag == "disfmarker":
                text += " —"
            elif word.tag == "w":
                if text and word.get("punc") != "true":
                    text += " "
                text += word.text + ("-" if word.get("trunc") == "true" else "")
            else:
                raise ValueError(f"Check non-word annotation: {word.tag}")
            if number in ends:
                if onset >= end:
                    raise ValueError("Empty cue")
                seen.append(number)
                cues.append({
                    "id": f"{speaker}-{first}-{number}", "speaker": speaker,
                    "startMs": onset - START, "endMs": end - START, "text": text,
                })
                text = ""
        if text or seen != ends:
            raise ValueError(f"Incomplete cue plan for {speaker}")
    return sorted(cues, key=lambda cue: cue["startMs"])


def timestamp(ms):
    return f"00:{ms // 60000:02}:{ms // 1000 % 60:02}.{ms % 1000:03}"


def write_reference(out, cues):
    text = ""
    captions = "WEBVTT\n\n"
    for cue in cues:
        line = f"{cue['speaker']}: {cue['text']}"
        text += line + "\n"
        captions += (f"{cue['id']}\n{timestamp(cue['startMs'])} --> "
                     f"{timestamp(cue['endMs'])}\n{escape(line, quote=False)}\n\n")
    (out / "reference.txt").write_text(text, encoding="utf-8")
    (out / "captions.vtt").write_text(captions, encoding="utf-8")
    reference = {
        "sourceId": SAMPLE["sourceId"], "sourceStartMs": START, "sourceEndMs": END,
        "alignment": "Clip-relative milliseconds from AMI words; IDs: speaker-first-last (inclusive).",
        "review": SAMPLE["review"], "segments": cues,
    }
    (out / "reference.json").write_text(json.dumps(reference, ensure_ascii=False, indent=2) + "\n",
                                        encoding="utf-8")
    # Inline the VTT for file:// review, where browsers can block sibling track files.
    page = f"""<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>{escape(SAMPLE['title'])}</title>
<style>
body {{max-width:42rem;margin:2rem auto;padding:0 1rem;font:1rem/1.5 system-ui}}
video {{display:block;width:100%;max-width:30rem;background:black}}
video::cue {{font-size:75%}}
pre {{white-space:pre-wrap;font:inherit}}
</style>
<main>
AMI ES2002a · A2 · 07:45.2–08:50.8
<h1>{escape(SAMPLE['title'])}</h1>
<video controls playsinline src="video.mp4"><track default kind="captions" srclang="en"></video>
<p><a href="audio.mp3">Audio only</a> · <a href="reference.txt">Text</a> ·
<a href="captions.vtt">Captions</a> · <a href="sample.json">Source and file details</a></p>
<p>{escape(SAMPLE['description'])}</p>
<p>{escape(SAMPLE['review'])}</p>
<details><summary>Read along · B (project manager) and D (marketing)</summary>
<pre>{escape(text)}</pre></details>
<p><small>{escape(SAMPLE['credit'])} <a href="{SAMPLE['license']}">Licence</a> ·
<a href="{SAMPLE['licenseEvidence']}">Corpus terms</a></small></p>
</main>
<script>
const captions = {json.dumps(captions)};
document.querySelector('track').src = URL.createObjectURL(new Blob([captions], {{type:'text/vtt'}}));
</script></html>
"""
    (out / "review.html").write_text(page, encoding="utf-8")


def encode(source, out):
    # Bound inputs independently on the AMI clock. Preserve every internal pause.
    bounds = ["-ss", f"{START / 1000:.3f}", "-t", f"{DURATION / 1000:.3f}", "-i"]
    mix = [*bounds, source / "ami.wav"]
    common = ["ffmpeg", "-v", "error", "-xerror", "-nostdin", "-n"]
    audio = ["-af", FILTER, "-metadata", f"title={SAMPLE['title']}",
             "-metadata", f"comment={SAMPLE['credit']} {SAMPLE['license']}"]
    subprocess.run([*common, *mix, *audio, "-c:a", "libmp3lame", "-b:a", "64k",
                    out / "audio.mp3"], check=True)
    subprocess.run([*common, *bounds, source / "ami.avi", *mix, *audio,
                    "-c:v", "libx264", "-threads:v", "1", "-crf", "19", "-pix_fmt", "yuv420p",
                    "-c:a", "aac", "-b:a", "64k", "-movflags", "+faststart",
                    out / "video.mp4"], check=True)


def inspect_media(path):
    probe = subprocess.check_output([
        "ffprobe", "-v", "error", "-show_entries",
        "stream=codec_name,width,height,r_frame_rate,sample_rate,channels,duration,start_time",
        "-of", "json", path,
    ])
    streams = json.loads(probe)["streams"]
    # At 16 kHz MPEG-2 Layer III packets include encoder delay and padding.
    pcm = subprocess.check_output(["ffmpeg", "-v", "error", "-xerror", "-i", path,
                                   "-map", "0:a", "-f", "s16le", "-"])
    if len(pcm) != DURATION * 16 * 2:
        raise ValueError(f"Unexpected decoded sample count for {path}: {len(pcm) // 2}")
    if path.suffix == ".mp4":
        frames = subprocess.check_output(["ffmpeg", "-v", "error", "-xerror", "-i", path,
                                          "-map", "0:v", "-f", "framehash", "-"])
        if sum(line.startswith(b"0,") for line in frames.splitlines()) != DURATION // 40:
            raise ValueError("Unexpected decoded frame count")
    return {"durationMs": DURATION, "streams": streams}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    out = args.output.resolve()
    if out.is_relative_to(ROOT):
        parser.error("Choose a new output directory outside the checkout")
    for name, item in SAMPLE["inputs"].items():
        if digest(args.source / name) != item["sha256"]:
            parser.error(f"Unexpected source hash: {name}")
    with ZipFile(args.source / "ami.zip") as archive:
        cues = read_cues(archive)
    out.mkdir(parents=True)
    write_reference(out, cues)
    encode(args.source, out)
    artifacts = {}
    for name, mime in [("audio.mp3", "audio/mpeg"), ("video.mp4", "video/mp4"),
                       ("reference.txt", "text/plain"), ("reference.json", "application/json"),
                       ("captions.vtt", "text/vtt"), ("review.html", "text/html")]:
        path = out / name
        item = {"mime": mime, "bytes": path.stat().st_size, "sha256": digest(path)}
        if mime.startswith(("audio/", "video/")):
            item.update(inspect_media(path))
        artifacts[name] = item
    manifest = {
        **SAMPLE, "artifacts": artifacts, "audioFilter": FILTER,
        "encoder": subprocess.check_output(["ffmpeg", "-version"], text=True).splitlines()[0],
        "scriptSha256": digest(Path(__file__)),
    }
    (out / "sample.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
                                     encoding="utf-8")
    print(out)


if __name__ == "__main__":
    main()
