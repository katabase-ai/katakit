"""Assemble the first local collection. Inputs and published A2 are read-only."""

import argparse
import hashlib
import json
import re
import shutil
import subprocess
import xml.etree.ElementTree as ET
from fractions import Fraction
from html import escape
from pathlib import Path
from zipfile import ZipFile, ZipInfo


ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "resources/samples/preparation"
PLAN = DATA / "batch.json"
SPEECH = DATA / "speech-cues.txt"
ENCODER = subprocess.check_output(["ffmpeg", "-version"], text=True).splitlines()[0]


def read(path):
    return json.loads(path.read_text(encoding="utf8"))


def write(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf8")


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def verify(path, expected):
    if digest(path) != expected:
        raise ValueError(f"Input changed: {path}")


def ms(seconds):
    return round(float(seconds) * 1000)


def clock(t):
    return f"00:{t // 60000:02}:{t // 1000 % 60:02}.{t % 1000:03}"


def ami_cues(source, cut):
    """Group AMI words per speaker, preserving overlap between different speakers."""
    start, end = cut["sourceStartMs"], cut["sourceEndMs"]
    # Editorial breaks before specific AMI words keep names and phrases together.
    breaks = {
        "A": {21},
        "B": {23, 90, 139, 164, 212, 1087, 1099, 1139},
        "C": set(),
        "D": {10, 423, 437, 447, 577, 587, 592, 601, 641, 653, 660, 678, 686,
              714, 741, 754, 842},
    }
    cues = []
    with ZipFile(source / "ami.zip") as archive:
        for speaker in "ABCD":
            words = ET.fromstring(archive.read(f"words/ES2002a.{speaker}.words.xml"))
            current = None
            for word in words:
                a, b = ms(word.attrib["starttime"]), ms(word.attrib["endtime"])
                if b <= start or a >= end or word.tag == "vocalsound":
                    continue
                if b > end and cut["shortlistId"] == "A1" and word.text == "times":
                    b = end
                if a < start or b > end:
                    raise ValueError(f"Partial word: {word.attrib}")
                num = word.attrib["{http://nite.sourceforge.net/}id"].split("words")[-1]
                if word.tag == "disfmarker" or word.get("punc") == "true":
                    current["text"] += " —" if word.tag == "disfmarker" else word.text
                    if word.text in (".", "?", "!"):
                        current = None
                    continue
                if word.tag != "w":
                    raise ValueError(word.tag)
                text = word.text.replace("_", "") + ("-" if word.get("trunc") else "")
                if (not current or int(num) in breaks[speaker]
                        or a - start - current["endMs"] >= 1300
                        or b - start - current["startMs"] > 5400
                        or len(current["text"]) + len(text) > 69):
                    current = {"id": f"{speaker}-{num}", "speaker": speaker,
                               "startMs": a - start, "text": ""}
                    cues.append(current)
                current["endMs"] = b - start
                current["text"] = (current["text"] + " " + text).strip()
                if b == end and cut["shortlistId"] == "A1":
                    current["text"] += "."
    return sorted(cues, key=lambda c: c["startMs"])


def speech_cues(cut):
    key = cut["shortlistId"]
    path = DATA / cut["cueFile"] if "cueFile" in cut else SPEECH
    lines = path.read_text(encoding="utf8").split(f"[{key}]\n")[1].split("\n\n")[0]
    cues = []
    for line in lines.splitlines():
        start, end, text = line.split(" ", 2)
        cue = {"id": f"{key}-{len(cues) + 1}", "text": text,
               "startMs": ms(start) - cut["sourceStartMs"],
               "endMs": ms(end) - cut["sourceStartMs"]}
        if "speakers" in cut:
            speaker, cue["text"] = text.split(": ", 1)
            if speaker not in cut["speakers"]:
                raise ValueError(speaker)
            cue["speaker"] = speaker
        elif not text.startswith("["):
            cue["speaker"] = cut["speaker"]
        cues.append(cue)
    return cues


def reference(out, sample, cues):
    duration = sample["sourceEndMs"] - sample["sourceStartMs"]
    if not cues or len({c["id"] for c in cues}) != len(cues):
        raise ValueError("Missing or duplicate cues")
    plain, vtt = [], ["WEBVTT"]
    previous = {}
    for cue in cues:
        a, b, speaker = cue["startMs"], cue["endMs"], cue.get("speaker")
        if not previous.get(speaker, 0) <= a < b <= duration:
            raise ValueError(cue)
        previous[speaker] = b
        text = (f"{speaker}: " if speaker and len(speaker) == 1 else "") + cue["text"]
        plain.append(text)
        vtt.append(f"{cue['id']}\n{clock(a)} --> {clock(b)}\n{escape(text, quote=False)}")
    (out / "reference.txt").write_text("\n".join(plain) + "\n", encoding="utf8")
    (out / "captions.vtt").write_text("\n\n".join(vtt) + "\n\n", encoding="utf8")
    keys = ("sourceId", "sourceStartMs", "sourceEndMs", "alignment", "review")
    write(out / "reference.json", {**{k: sample[k] for k in keys}, "segments": cues})


def encode(source, out, sample):
    start = sample["sourceStartMs"]
    duration = sample["sourceEndMs"] - start
    interval = ["-ss", f"{start / 1000:.3f}", "-t", f"{duration / 1000:.3f}", "-i"]
    if "ami.wav" in sample["inputs"]:
        video, audio = "ami.avi", "ami.wav"
        rate = 16000
    elif sample.get("mediaFile"):
        video = audio = sample["mediaFile"]
        rate = sample["outputRate"]
    else:
        video = audio = next(iter(sample["inputs"]))
        rate = 48000
    # Leave a margin for WebM packet boundaries, then trim to the exact sample count.
    # Reframe after the lookahead limiter so the AAC end timestamp reflects the PCM.
    audio_interval = ["-ss", f"{start / 1000:.3f}", "-t", f"{duration / 1000 + .1:.3f}", "-i"]
    sample["audioFilter"] = (f"aformat=channel_layouts=mono:sample_rates={rate},"
                             f"atrim=end_sample={duration * rate // 1000},"
                             f"volume={sample['gainDb']}dB,alimiter=limit=0.75:level=false:latency=true,"
                             "asetnsamples=n=1024:p=0,asetpts=N/SR/TB")
    sample["encoding"] = ("Contiguous source interval, end exclusive. MP3 libmp3lame and MP4 AAC "
                          "at 96 kb/s. Video libx264, one thread, CRF 19, yuv420p, fast start. "
                          "First included frame at zero; duration rounded to source frame rate.")
    common = ["ffmpeg", "-v", "error", "-xerror", "-nostdin", "-n"]
    attrs = ["-metadata", f"title={sample['title']}", "-metadata",
             f"comment={sample['credit']} {sample['sourcePage']}", "-b:a", "96k"]
    if sample.get("audioOnly"):
        sample["encoding"] = "Contiguous source interval, end exclusive. Mono libmp3lame, 96 kb/s."
        subprocess.run([*common, *audio_interval, source / audio, "-vn", "-af",
                        sample["audioFilter"], "-c:a", "libmp3lame", *attrs,
                        out / "audio.mp3"], check=True)
        return
    if sample.get("indexedRange"):
        interval.insert(0, "-nofind_stream_info")
        audio_interval.insert(0, "-nofind_stream_info")
    subprocess.run([*common, *interval, source / video, *audio_interval, source / audio,
                    "-filter_complex", f"[1:a]{sample['audioFilter']},asplit[mp3][aac]",
                    "-map", "[mp3]", "-c:a", "libmp3lame", *attrs, out / "audio.mp3",
                    "-map", "0:v", "-map", "[aac]", "-vf", "setpts=PTS-STARTPTS",
                    "-t", f"{duration / 1000:.3f}", "-c:v", "libx264", "-threads:v", "1",
                    "-crf", "19", "-pix_fmt", "yuv420p", "-c:a", "aac", *attrs,
                    "-movflags", "+faststart", out / "video.mp4"], check=True)


def inspect(path, duration):
    streams = json.loads(subprocess.check_output([
        "ffprobe", "-v", "error", "-show_entries",
        "stream=codec_name,width,height,r_frame_rate,sample_rate,channels,duration,start_time",
        "-of", "json", path]))["streams"]
    if path.suffix == ".mp4":
        video, audio = streams
        frame = 1000 / float(Fraction(video["r_frame_rate"]))
        if abs(ms(video["duration"]) - duration) > frame + 1 or ms(video["start_time"]) != 0:
            raise ValueError((path, video))
    else:
        audio, = streams
    if abs(ms(audio["duration"]) - duration) > 2 or audio["channels"] != 1:
        raise ValueError((path, audio))
    result = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-xerror", "-i", path,
                             "-af", "ebur128=peak=true:framelog=verbose", "-f", "null", "-"],
                            check=True, capture_output=True, text=True)
    report = result.stderr.split("Summary:")[-1]
    loudness = float(re.search(r"I:\s+(-?[\d.]+) LUFS", report)[1])
    peak = float(re.search(r"Peak:\s+(-?[\d.]+) dBFS", report)[1])
    if peak >= 0 or not -26 <= loudness <= -17:
        raise ValueError((path, loudness, peak))
    return {"durationMs": duration, "streams": streams, "integratedLUFS": loudness,
            "truePeakDbfs": peak}


MIME = {"video.mp4": "video/mp4", "audio.mp3": "audio/mpeg", "captions.vtt": "text/vtt",
        "reference.txt": "text/plain", "reference.json": "application/json",
        "sample.json": "application/json"}


def file_info(path):
    return {"mime": MIME.get(path.name, "application/zip"), "bytes": path.stat().st_size,
            "sha256": digest(path)}


def assemble(source, published, out, cut, metadata, plan_path=PLAN):
    bundle = out / f"{cut['id']}-1.zip"
    names = [n for n in MIME if not (metadata.get("audioOnly") and n == "video.mp4")]
    if "publishedManifestSha256" in cut:
        verify(published / "sample.json", cut["publishedManifestSha256"])
        verify(published / bundle.name, cut["publishedBundleSha256"])
        sample = read(published / "sample.json")
        for name, info in sample["artifacts"].items():
            verify(published / name, info["sha256"])
        for name in [*MIME, bundle.name]:
            shutil.copyfile(published / name, out / name)
    else:
        sample = {**metadata, **cut, "revision": "1", "language": "en", "readiness": "prepared",
                  "encoder": ENCODER, "scriptSha256": digest(Path(__file__)),
                  "recipeSha256": digest(plan_path),
                  "review": "Local preparation and automated checks. Full listening, viewing and independent transcript review pending."}
        if "cueFile" in sample:
            sample["referenceSourceSha256"] = digest(DATA / sample["cueFile"])
            sample["review"] = ("Source and machine checks only. Full listening and independent "
                                "transcript review pending." if sample.get("audioOnly") else sample["review"])
            cues = speech_cues(sample)
        elif "ami.zip" in sample["inputs"]:
            cues = ami_cues(source, sample)
            sample["alignment"] = ("AMI manual words grouped by speaker; clip-relative ms. "
                                   "IDs identify speaker and first word. Nonverbal marks omitted.")
        else:
            sample["licenseEvidence"] = sample["sourcePage"]
            sample["referenceSha256"] = digest(SPEECH)
            sample["alignment"] = ("Edited speech cues, clip-relative ms estimated from Whisper "
                                   "base.en, audio levels and transcript comparison. Approximate.")
            cues = speech_cues(sample)
        reference(out, sample, cues)
        encode(source, out, sample)
        sample["artifacts"] = {name: file_info(out / name) for name in names if name != "sample.json"}
        for name in ("audio.mp3",) if sample.get("audioOnly") else ("audio.mp3", "video.mp4"):
            sample["artifacts"][name].update(inspect(out / name, sample["sourceEndMs"] - sample["sourceStartMs"]))
        write(out / "sample.json", sample)
        with ZipFile(bundle, "x") as archive:
            for name in names:
                archive.writestr(ZipInfo(f"{bundle.stem}/{name}"), (out / name).read_bytes())
    with ZipFile(bundle) as archive:
        if sorted(archive.namelist()) != sorted(f"{bundle.stem}/{name}" for name in names):
            raise ValueError(archive.namelist())
        for name in names:
            if archive.read(f"{bundle.stem}/{name}") != (out / name).read_bytes():
                raise ValueError(name)
    return {**sample, "directory": f"{cut['id']}/1/",
            "files": {**sample["artifacts"], "sample.json": file_info(out / "sample.json"),
                      bundle.name: file_info(bundle)}}


def preview(out, samples):
    links = []
    for s in samples:
        path = out / s["directory"]
        title = escape(s["shortlistId"] + " · " + s["title"])
        bounds = "–".join(clock(s[k])[3:] for k in ("sourceStartMs", "sourceEndMs"))
        links.append(f'<li><a href="{s["id"]}.html">{title}</a> · {bounds}</li>')
        vtt = json.dumps((path / "captions.vtt").read_text(encoding="utf8"))
        text = escape((path / "reference.txt").read_text(encoding="utf8"))
        files = " · ".join(f'<a href="{s["directory"]}{name}">{name}</a>' for name in s["files"])
        tag, media = ("audio", "audio.mp3") if s.get("audioOnly") else ("video", "video.mp4")
        page = f"""<a href="index.html">All recordings</a>
<h1>{title}</h1><p>{escape(s['clock'])} · {bounds}</p>
<{tag} controls playsinline src="{s['directory']}{media}"><track default kind="captions" srclang="en"></{tag}>
<p id="captions"></p>
<p>{escape(s['description'])}</p><p>{files}</p>
<details><summary>Read the reference</summary><pre>{text}</pre></details>
<p>{escape(s['review'])}</p><p>{escape(s['credit'])} <a href="{s['sourcePage']}">Source</a></p>
<script>
const track=document.querySelector('track');
track.src=URL.createObjectURL(new Blob([{vtt}],{{type:'text/vtt'}}));
if(document.querySelector('audio')){{
  track.track.mode='hidden';
  track.track.oncuechange=()=>document.querySelector('#captions').textContent=
    Array.from(track.track.activeCues, cue=>cue.text).join(' / ');
}}
</script>"""
        html(out / f"{s['id']}.html", title, page)
    html(out / "index.html", "Sample recordings", "<h1>Sample recordings</h1>"
         "<p>Play each excerpt with captions. Times refer to the source recording. "
         "References are provisional unless otherwise indicated.</p>"
         f"<ol>{''.join(links)}</ol>"
         '<a href="collection.json">Collection manifest</a>')


def html(path, title, content):
    path.write_text(f"""<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width"><title>{title}</title>
<style>body{{max-width:48rem;margin:2rem auto;padding:0 1rem;font:1rem/1.6 system-ui}}
li{{margin:.6rem 0}}video{{width:100%;max-height:55vh;background:black}}
pre{{white-space:pre-wrap;font:inherit}}a{{overflow-wrap:anywhere}}</style>
<main>{content}</main></html>""", encoding="utf8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ("source", "published", "output"):
        parser.add_argument(name, type=Path)
    parser.add_argument("--plan", type=Path, default=PLAN)
    args = parser.parse_args()
    if args.output.resolve().is_relative_to(ROOT):
        parser.error("Choose a new directory outside the checkout")
    plan = read(args.plan)
    for source in plan["sources"].values():
        if "recipe" in source:
            recipe = read(DATA / source.pop("recipe"))
            for key in ("clock", "inputs", "credit", "license", "licenseEvidence", "syncEvidence", "roleEvidence"):
                source[key] = recipe[key]
        for name, item in source["inputs"].items():
            verify(args.source / name, item["sha256"])
    args.output.mkdir(parents=True)
    samples = []
    last = {}
    for cut in plan["cuts"]:
        out = args.output / cut["id"] / "1"
        out.mkdir(parents=True)
        sample = assemble(args.source, args.published, out, cut, plan["sources"][cut["sourceId"]], args.plan)
        if sample["sourceStartMs"] < last.get(sample["sourceId"], 0):
            raise ValueError(f"Overlapping cut: {cut['id']}")
        last[sample["sourceId"]] = sample["sourceEndMs"]
        samples.append(sample)
        print(cut["id"], flush=True)
    write(args.output / "collection.json", {"samples": samples, "deferred": plan.get("deferred", [])})
    write(args.output / "handoff.json", {
        s["id"]: {"directory": s["directory"], "files": s["files"]} for s in samples
    })
    preview(args.output, samples)


if __name__ == "__main__":
    main()
