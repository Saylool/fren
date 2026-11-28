"""Trim the Playwright footage and export the seven edit-ready clips."""
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import subprocess
import sys


VIDEO = Path(__file__).resolve().parents[1]
WORK = VIDEO / "rec" / ".work"
CLIPS = VIDEO / "clips"
DATA = json.loads((WORK / "capture.json").read_text())
CUT = DATA["cuts"]
OWNER = WORK / "owner-full.webm"


def ffmpeg(*args):
    subprocess.run(
        ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
         "-filter_threads", "2", "-filter_complex_threads", "2", *map(str, args)],
        check=True,
    )


def vp9():
    return ["-an", "-c:v", "libvpx-vp9", "-threads", "4", "-row-mt", "1",
            "-deadline", "good", "-cpu-used", "5", "-crf", "20", "-b:v", "0"]


def trim(source, output, first, last, treatment=None):
    filters = "fps=30"
    if treatment == "attacker":
        filters += (
            ",drawtext=text='Simulated attacker':"
            "fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf:fontsize=25:"
            "fontcolor=white:box=1:boxcolor=0x2f1d26:boxborderw=12:x=88:y=120"
        )
    if treatment == "phone":
        # Chromium supplies a CSS-pixel screencast inside the requested HiDPI canvas.
        filters += ",crop=375:812:0:0:exact=1,scale=750:1624:flags=lanczos,setsar=1"
    ffmpeg("-ss", f"{max(first, 0):.3f}", "-i", source, "-t", f"{last - first:.3f}",
           "-vf", filters, *vp9(), output)


def build(name):
    webm = CLIPS / f"{name}.webm"
    if name == "s2-create":
        trim(OWNER, webm, CUT["s2Start"], CUT["s3Start"])
    elif name == "s3-request":
        trim(OWNER, webm, CUT["s3Start"], CUT["s4Start"], "attacker")
    elif name == "s4-blocked":
        trim(OWNER, webm, CUT["s4Start"], CUT["s4End"])
    elif name == "s5-guardian-mobile":
        trim(WORK / "guardian-full.webm", webm, CUT["s5Start"] - 0.3, CUT["s5End"], "phone")
    elif name == "s6-result":
        ffmpeg(
            "-ss", f'{CUT["s6VaultStart"]:.3f}', "-t", f'{CUT["s6VaultEnd"] - CUT["s6VaultStart"]:.3f}',
            "-i", OWNER, "-ss", str(DATA.get("rescueExplorerStart", 0)), "-i", WORK / "rescue-explorer.webm",
            "-filter_complex", "[0:v]fps=30,setsar=1[vault];[1:v]fps=30,setsar=1[explorer];"
            "[vault][explorer]concat=n=2:v=1:a=0[v]", "-map", "[v]", *vp9(), webm,
        )
    filters = "fps=30,setsar=1"
    if name == "s5-guardian-mobile":
        filters += ",scale=-2:1080:flags=lanczos,pad=1920:1080:(ow-iw)/2:0:0x0b1430,setsar=1"
    ffmpeg("-i", webm, "-vf", filters, "-an", "-c:v", "libx264", "-threads", "4",
           "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p",
           "-movflags", "+faststart", CLIPS / f"{name}.mp4")
    print(name, flush=True)


if __name__ == "__main__":
    names = ("s1-landing", "s2-create", "s3-request", "s4-blocked",
             "s4-explorer", "s5-guardian-mobile", "s6-result")
    selected = sys.argv[1:] or names
    if not all(name in names for name in selected):
        raise SystemExit(f"Expected a clip name from {', '.join(names)}")
    with ThreadPoolExecutor(max_workers=3) as pool:
        list(pool.map(build, selected))
