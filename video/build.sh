#!/usr/bin/env bash
# Builds video/fren-demo.mp4 from clips/, vo/ and the title/end cards.
# Re-run after swapping VO files (vo/s1.mp3..s7.mp3 + s<N>.srt): scene holds
# stretch automatically to fit the new VO lengths.
#   ./build.sh            full build
#   SKIP_CARDS=1 ./build.sh   reuse build/title.png + build/end.png
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p build review

if [[ "${SKIP_CARDS:-0}" != "1" || ! -f build/title.png ]]; then
  (cd rec && node cards.mjs ../build)
fi

python3 - <<'PY'
import json, os, re, subprocess

FPS = 30
XF = 0.3          # crossfade between segments (s)
TAIL = 0.9        # min. silence after each VO before the next crossfade (s)
B = 'build'

def run(cmd):
    subprocess.run(cmd, check=True)

def dur(path):
    return float(subprocess.check_output(
        ['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path]).decode())

VO = {i: dur(f'vo/s{i}.mp3') for i in range(1, 8)}

# ---------------------------------------------------------------- pieces
# A piece = (clip, in, out, speed, z0, z1, fx, fy, hold, cover_label)
#   z0->z1 eased Ken Burns, focus (fx, fy) in source pixels, hold = frozen
#   last frame in seconds (zoom keeps moving during the hold).
def P(clip, a, b, speed=1.0, z0=1.0, z1=1.0, fx=960, fy=540, hold=0.0, cover=False, label=None, shift=0):
    # shift = move the picture down N px (filled with the page colour) so a row near
    # the top edge can be centred by the zoom
    return dict(clip=clip, a=a, b=b, speed=speed, z0=z0, z1=z1, fx=fx, fy=fy,
                hold=hold, cover=cover, label=label, shift=shift)

C = 'clips/'
# Segments in timeline order. vo = (scene number, offset of VO inside the segment)
SEGS = [
    dict(name='title', image=f'{B}/title.png', base=4.0, vo=(1, 0.5), fit=False),
    dict(name='s1', pieces=[P(C+'s1-landing.mp4', 0, 6.0, z0=1.0, z1=1.08)]),
    # S2: wallet connect -> form (sped up) -> checkbox + create -> signature -> funded 0.1 SOL
    dict(name='s2', vo=(2, 0.6), proof=1.0, pieces=[
        P(C+'s2-create.mp4', 2.3, 4.3, z0=1.15, z1=1.2, label='Owner'),
        P(C+'s2-create.mp4', 4.5, 14.0, speed=1.6, z0=1.2, z1=1.2, label='Owner'),
        P(C+'s2-create.mp4', 18.3, 20.6, z0=1.2, z1=1.2, label='Owner'),
        P(C+'s2-create.mp4', 20.6, 23.0, z0=1.2, z1=1.3, fy=520, label='Owner'),
        P(C+'s2-create.mp4', 25.8, 27.8, z0=1.25, z1=1.45, fx=960, fy=300, label='Owner')]),
    dict(name='s3', vo=(3, 0.5), pieces=[
        P(C+'s3-request.mp4', 0.0, 7.0, speed=1.5, z0=1.2, z1=1.24, fy=560, cover=True,
          label='Simulated attacker'),
        P(C+'s3-request.mp4', 7.0, 13.5, z0=1.24, z1=1.34, fy=560, hold=1.9, cover=True,
          label='Simulated attacker')]),
    dict(name='s4', vo=(4, 0.5), proof=2.5, pieces=[
        P(C+'s4-blocked.mp4', 0.0, 5.2, z0=1.2, z1=1.45, fy=600, hold=0.6,
          label='Early withdrawal · simulation'),
        P(C+'s4-explorer.mp4', 1.6, 3.4, z0=1.0, z1=1.04, label='Separate failed devnet transaction'),
        # quick push-in to the NotYetUnlocked (6000) log line, then hold on it
        P(C+'s4-explorer.mp4', 4.0, 5.0, z0=1.0, z1=1.9, fx=1433, fy=630, label='Separate failed devnet transaction'),
        P(C+'s4-explorer.mp4', 5.0, 6.0, z0=1.9, z1=1.95, fx=1433, fy=630, label='Separate failed devnet transaction')]),
    # S5: button (aligned to "or rescue everything") -> signature sheet -> "Rescue confirmed"
    dict(name='s5', vo=(5, 0.5), caption='side', pieces=[
        P(C+'s5-guardian-mobile.mp4', 0.0, 1.95, speed=0.6, z0=1.0, z1=1.12, fy=430, hold=1.75,
          label='Guardian · phone'),
        P(C+'s5-guardian-mobile.mp4', 1.95, 3.95, z0=1.12, z1=1.15, fy=430, label='Guardian · phone'),
        P(C+'s5-guardian-mobile.mp4', 3.95, 7.5, z0=1.0, z1=1.12, fy=900, label='Guardian · phone')]),
    # S6: owner 0 SOL -> rescue tx o4a7…bUQ6 (Success) -> centred +0.1 SOL recovery line
    dict(name='s6', vo=(6, 0.5), caption='side', proof=2.5, pieces=[
        P(C+'s6-result.mp4', 0.0, 1.5, z0=1.25, z1=1.3, fy=300, label='Owner · vault 0 SOL'),
        P(C+'s6-result.mp4', 4.9, 6.0, z0=1.5, z1=1.55, fx=960, fy=330, label='Rescue tx o4a7…bUQ6 · Success'),
        P(C+'s6-result.mp4', 7.0, 8.0, z0=1.0, z1=1.9, fx=960, fy=368, shift=150, label='Recovery wallet received +0.1 SOL'),
        P(C+'s6-result.mp4', 8.0, 8.5, z0=1.9, z1=1.95, fx=960, fy=368, shift=150, label='Recovery wallet received +0.1 SOL')]),
    dict(name='end', image=f'{B}/end.png', base=8.0, vo=(7, 0.4), end=True),
]

# S1: VO starts on the title card and runs into the landing segment.
def piece_len(p):
    return (p['b'] - p['a']) / p['speed'] + p['hold']

for s in SEGS:
    if 'pieces' in s:
        s['base'] = sum(piece_len(p) for p in s['pieces'])
# required lengths (VO must end TAIL before the next crossfade)
for i, s in enumerate(SEGS):
    need = s['base']
    if s.get('vo') and s.get('fit', True):
        n, off = s['vo']
        need = max(need, off + VO[n] + TAIL + (0 if s.get('end') else XF))
        if s.get('end'):
            need = max(need, off + VO[n] + 1.4)
    need += s.get('proof', 0.0)   # deliberate hold on the on-chain proof after the VO
    s['dur'] = need
title, s1 = SEGS[0], SEGS[1]
s1['dur'] = max(s1['dur'], title['vo'][1] + VO[1] - (title['dur'] - XF) + TAIL + XF)
for s in SEGS:
    if 'pieces' in s:   # stretch the last piece's hold to fill the segment
        extra = s['dur'] - s['base']
        if extra > 1e-6:
            s['pieces'][-1]['hold'] += extra
    s['dur'] = round(s['dur'] * FPS) / FPS

# ---------------------------------------------------------------- render segments
def zoom_filter(p, frames):
    n = max(frames - 1, 1)
    e = f"(1-cos(PI*min(on/{n},1)))/2"          # ease in-out
    z = f"{p['z0']}+({p['z1']}-{p['z0']})*{e}"
    fx, fy = p['fx'] / 1920, p['fy'] / 1080
    x = f"max(0,min(iw-iw/zoom,{fx}*iw-iw/zoom/2))"
    y = f"max(0,min(ih-ih/zoom,{fy}*ih-ih/zoom/2))"
    # 2x upscale first so the zoom moves smoothly instead of in whole pixels
    return (f"scale=3840:2160:flags=lanczos,"
            f"zoompan=z='{z}':x='{x}':y='{y}':d=1:s=1920x1080:fps={FPS}")

ENC = ['-c:v', 'libx264', '-preset', 'medium', '-crf', '14', '-pix_fmt', 'yuv420p', '-r', str(FPS), '-an']

def render_piece(p, out):
    frames = round(piece_len(p) * FPS)
    vf = [f"setpts=(PTS-STARTPTS)/{p['speed']}", f"fps={FPS}"]
    if p['cover']:   # hide the label burned into the raw S3 capture (we draw our own)
        vf.append("drawbox=x=60:y=95:w=330:h=70:color=0x060c1d:t=fill")
    if p['shift']:
        vf.append(f"crop=1920:{1080 - p['shift']}:0:0,pad=1920:1080:0:{p['shift']}:color=0x141918")
    if p['hold'] > 0:
        vf.append(f"tpad=stop_mode=clone:stop_duration={p['hold']:.3f}")
    vf.append(zoom_filter(p, frames))
    vf.append("setsar=1,format=yuv420p")
    run(['ffmpeg', '-v', 'error', '-y', '-ss', str(p['a']), '-to', str(p['b']), '-i', p['clip'],
         '-vf', ','.join(vf), '-frames:v', str(frames)] + ENC + [out])

for s in SEGS:
    out = f"{B}/seg-{s['name']}.mp4"
    frames = round(s['dur'] * FPS)
    if 'image' in s:
        p = dict(z0=1.0, z1=1.04, fx=960, fy=540)
        run(['ffmpeg', '-v', 'error', '-y', '-loop', '1', '-framerate', str(FPS), '-i', s['image'],
             '-vf', zoom_filter(p, frames) + ',setsar=1,format=yuv420p', '-frames:v', str(frames)] + ENC + [out])
    else:
        parts = []
        for k, p in enumerate(s['pieces']):
            po = f"{B}/seg-{s['name']}-{k}.mp4"
            render_piece(p, po)
            parts.append(po)
        lst = f"{B}/seg-{s['name']}.txt"
        open(lst, 'w').write(''.join(f"file '{os.path.basename(x)}'\n" for x in parts))
        run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', lst, '-c', 'copy', out])
    s['file'] = out

# ---------------------------------------------------------------- timeline
t = 0.0
for i, s in enumerate(SEGS):
    s['start'] = t
    t += s['dur'] - (XF if i < len(SEGS) - 1 else 0)
TOTAL = t

# ---------------------------------------------------------------- captions + labels (ASS)
def srt(path):
    out = []
    for blk in re.split(r'\n\s*\n', open(path, encoding='utf-8').read().strip()):
        ln = blk.strip().splitlines()
        if len(ln) < 3: continue
        a, b = [sum(float(x) * m for x, m in zip(re.split('[:,]', ts)[:3], (3600, 60, 1)))
                + int(re.split('[:,]', ts)[3]) / 1000 for ts in ln[1].split(' --> ')]
        out.append([a, b, ' '.join(ln[2:]).strip()])
    return out

def merge(cues, maxlen):
    res = []
    for c in cues:
        if res:
            p = res[-1]
            if (not re.search(r'[.!?]$', p[2]) and len(p[2]) + 1 + len(c[2]) <= maxlen
                    and c[0] - p[1] < 0.35):
                p[1] = c[1]; p[2] = p[2] + ('' if p[2].endswith('—') else ' ') + c[2]
                continue
        res.append(list(c))
    return res

def ts(x):
    x = max(0, x); h = int(x // 3600); m = int(x % 3600 // 60); sec = x % 60
    return f"{h}:{m:02d}:{sec:05.2f}"

def esc(s):
    return s.replace('{', '(').replace('}', ')')

ass = ["[Script Info]", "ScriptType: v4.00+", "PlayResX: 1920", "PlayResY: 1080", "WrapStyle: 0",
       "ScaledBorderAndShadow: yes", "",
       "[V4+ Styles]",
       "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
       # BorderStyle 3 = opaque box (box colour = OutlineColour), ~30% transparent black
       "Style: Cap,Lato,50,&H00FFFFFF,&H00FFFFFF,&H4A000000,&H4A000000,1,0,0,0,100,100,0,0,3,14,0,2,380,380,56,1",
       "Style: CapSide,Lato,44,&H00FFFFFF,&H00FFFFFF,&H4A000000,&H4A000000,1,0,0,0,100,100,0,0,3,12,0,1,60,1250,90,1",
       "Style: Label,Lato,34,&H00FFFFFF,&H00FFFFFF,&H30140B0B,&H30140B0B,1,0,0,0,100,100,1,0,3,12,0,7,56,0,48,1",
       "", "[Events]", "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text"]

for s in SEGS:
    if not s.get('vo'): continue
    n, off = s['vo']
    t0 = s['start'] + off
    side = s.get('caption') == 'side'
    cues = merge(srt(f'vo/s{n}.srt'), 46 if side else 66)
    for k, (a, b, txt) in enumerate(cues):
        end = b + 0.12
        if k + 1 < len(cues):   # never overlap the next caption (stacked lines)
            end = min(end, cues[k + 1][0] - 0.01)
        ass.append(f"Dialogue: 1,{ts(t0 + a)},{ts(t0 + end)},{'CapSide' if side else 'Cap'},,0,0,0,,{esc(txt)}")

for s in SEGS:
    if 'pieces' not in s: continue
    t0 = s['start']; runs = []
    for p in s['pieces']:
        L = piece_len(p)
        if p['label'] and runs and runs[-1][2] == p['label'] and abs(runs[-1][1] - t0) < 1e-6:
            runs[-1][1] = t0 + L
        elif p['label']:
            runs.append([t0, t0 + L, p['label']])
        t0 += L
    for a, b, lab in runs:
        a2 = a + (0.35 if abs(a - s['start']) < 1e-6 else 0)
        b2 = min(b, s['start'] + s['dur'] - XF)
        ass.append(f"Dialogue: 2,{ts(a2)},{ts(b2)},Label,,0,0,0,,{{\\fad(250,200)}}{lab}")
open(f'{B}/overlay.ass', 'w', encoding='utf-8').write('\n'.join(ass) + '\n')

# ---------------------------------------------------------------- audio (VO only, -16 LUFS)
ins, flt = [], []
for k, s in enumerate(x for x in SEGS if x.get('vo')):
    n, off = s['vo']
    ins += ['-i', f'vo/s{n}.mp3']
    ms = int(round((s['start'] + off) * 1000))
    flt.append(f"[{k}:a]aresample=48000,aformat=channel_layouts=stereo,adelay={ms}|{ms}[a{k}]")
k = len(flt)
mix = ''.join(f'[a{i}]' for i in range(k)) + f"amix=inputs={k}:normalize=0:dropout_transition=0,apad,atrim=0:{TOTAL:.3f}[mix]"
run(['ffmpeg', '-v', 'error', '-y'] + ins + ['-filter_complex', ';'.join(flt + [mix]), '-map', '[mix]',
     '-c:a', 'pcm_s16le', f'{B}/vo-mix.wav'])
LN = "loudnorm=I=-16:TP=-1.5:LRA=11"
st = subprocess.run(['ffmpeg', '-hide_banner', '-i', f'{B}/vo-mix.wav', '-af', LN + ':print_format=json',
                     '-f', 'null', '-'], capture_output=True, text=True).stderr
m = json.loads(st[st.rfind('{'):st.rfind('}') + 1])
ln2 = (f"{LN}:measured_I={m['input_i']}:measured_TP={m['input_tp']}:measured_LRA={m['input_lra']}"
       f":measured_thresh={m['input_thresh']}:offset={m['target_offset']}:linear=true")
run(['ffmpeg', '-v', 'error', '-y', '-i', f'{B}/vo-mix.wav', '-af', ln2 + ',aresample=48000',
     '-c:a', 'pcm_s16le', f'{B}/vo-norm.wav'])

# ---------------------------------------------------------------- final
ins, fc = [], []
for s in SEGS:
    ins += ['-i', s['file']]
prev = '0:v'
acc = SEGS[0]['dur']
for i in range(1, len(SEGS)):
    off = acc - XF
    fc.append(f"[{prev}][{i}:v]xfade=transition=fade:duration={XF}:offset={off:.3f}[x{i}]")
    prev = f'x{i}'
    acc = off + SEGS[i]['dur']
fc.append(f"[{prev}]fade=t=in:st=0:d=0.5,fade=t=out:st={TOTAL - 0.8:.3f}:d=0.8,"
          f"ass={B}/overlay.ass,format=yuv420p[v]")
na = len(SEGS)
fc.append(f"[{na}:a]afade=t=out:st={TOTAL - 0.8:.3f}:d=0.8[a]")
run(['ffmpeg', '-v', 'error', '-y'] + ins + ['-i', f'{B}/vo-norm.wav', '-filter_complex', ';'.join(fc),
     '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'slow', '-crf', '18',
     '-pix_fmt', 'yuv420p', '-r', str(FPS), '-c:a', 'aac', '-b:a', '192k', '-ar', '48000',
     '-movflags', '+faststart', '-t', f'{TOTAL:.3f}', 'fren-demo.mp4'])

# ---------------------------------------------------------------- poster + review frames
def grab(t, out):
    run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{t:.3f}', '-i', 'fren-demo.mp4', '-frames:v', '1', out])
seg = {s['name']: s for s in SEGS}
s4 = seg['s4']; blk = s4['pieces'][0]
run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{piece_len(blk) - 0.6:.3f}', '-i', s4['file'], '-frames:v', '1', 'fren-demo-poster.png'])
pl = lambda name, k: sum(piece_len(p) for p in seg[name]['pieces'][:k])
picks = [('s1', 'title', 2.0), ('s2', 's2', pl('s2', 4) + 1.2), ('s3', 's3', 11.5),
         ('s4', 's4', pl('s4', 3) + 1.5), ('s5', 's5', pl('s5', 2) + 1.5), ('s6', 's6', pl('s6', 3) + 2.0),
         ('s2-sign', 's2', pl('s2', 3) + 1.0), ('s5-button', 's5', 4.8), ('s5-sign', 's5', pl('s5', 1) + 1.0),
         ('s6-tx', 's6', pl('s6', 1) + 0.6), ('s4-blocked', 's4', 4.0)]
for tag, name, off in picks:
    grab(seg[name]['start'] + off, f'review/{tag}.png')

info = dict(total=round(TOTAL, 2), segments={s['name']: dict(start=round(s['start'], 2), dur=round(s['dur'], 2)) for s in SEGS})
json.dump(info, open(f'{B}/timeline.json', 'w'), indent=1)
print(json.dumps(info, indent=1))
PY
ls -la fren-demo.mp4 fren-demo-poster.png review/
