"""Builds one vertical cartoon reel: voice (edge-tts, cached), shot timing from the voice, props.json for the Remotion
composition "Reel", sound effects, render and final mix.

usage: python tools/make_reel.py <spec.py> [--no-render] [--stills] [--keep-voice]
The spec is a Python file that defines OUT (folder), SLUG, VOICES, SHOTS. Time expressions inside a shot:
a number (seconds from the shot start) or "L2", "L2.end", "L2+0.4", "L2.end-0.3" (line 2 of the shot).
"""
import asyncio, hashlib, json, os, re, subprocess, sys, importlib.util
import numpy as np, soundfile as sf
from PIL import Image
import edge_tts

SR = 48000
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROOT, "tools", "voice_cache")


def decode(mp3):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", "pipe:0", "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"], input=mp3, capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).copy()


async def speak(text, voice, rate, pitch):
    key = hashlib.sha1(f"{voice}|{rate}|{pitch}|{text}".encode()).hexdigest()[:16]
    os.makedirs(CACHE, exist_ok=True)
    cp, cj = os.path.join(CACHE, key + ".mp3"), os.path.join(CACHE, key + ".json")
    if os.path.exists(cp) and os.path.exists(cj):
        return decode(open(cp, "rb").read()), json.load(open(cj))
    audio, words = b"", []
    for attempt in range(3):
        try:
            audio, words = b"", []
            comm = edge_tts.Communicate(text, voice, rate=rate, pitch=pitch, boundary="WordBoundary")
            async for ch in comm.stream():
                if ch["type"] == "audio":
                    audio += ch["data"]
                elif ch["type"] == "WordBoundary":
                    words.append((ch["text"], ch["offset"] / 1e7, (ch["offset"] + ch["duration"]) / 1e7))
            if audio:
                break
        except Exception as e:
            print("voice retry", attempt, e)
    open(cp, "wb").write(audio)
    json.dump(words, open(cj, "w"))
    return decode(audio), words


def trim(a):
    idx = np.where(np.abs(a) > 0.01)[0]
    if len(idx) == 0:
        return a, 0.0
    s = max(0, idx[0] - int(0.03 * SR))
    e = min(len(a), idx[-1] + int(0.08 * SR))
    return a[s:e], s / SR


def noise(dur, lo, hi, level, seed, decay=6):
    rng = np.random.default_rng(seed)
    n = int(dur * SR)
    x = rng.standard_normal(n).astype(np.float32)
    spec = np.fft.rfft(x)
    f = np.fft.rfftfreq(n, 1 / SR)
    spec[(f < lo) | (f > hi)] = 0
    y = np.fft.irfft(spec, n).astype(np.float32)
    y /= (np.max(np.abs(y)) + 1e-6)
    return y * np.exp(-np.linspace(0, decay, n)) * level


def thump(level=0.6, f=70, dec=26):
    t = np.arange(int(0.22 * SR)) / SR
    return (np.sin(2 * np.pi * f * t) * np.exp(-t * dec) * level).astype(np.float32)


def ding(f=1500, level=0.3):
    t = np.arange(int(0.5 * SR)) / SR
    return ((np.sin(2 * np.pi * f * t) + 0.5 * np.sin(2 * np.pi * f * 2.01 * t)) * np.exp(-t * 9) * level).astype(np.float32)


def tick(level=0.4):
    t = np.arange(int(0.05 * SR)) / SR
    return (np.sin(2 * np.pi * 1800 * t) * np.exp(-t * 90) * level).astype(np.float32)


SFX = {
    "slam": lambda s: thump(0.9) + noise(0.22, 300, 3000, 0.5, 3 + s, 14),
    "thud": lambda s: thump(0.6, 60),
    "pop": lambda s: (np.sin(2 * np.pi * (500 + 900 * np.linspace(0, 1, int(0.12 * SR))) * np.arange(int(0.12 * SR)) / SR) * np.exp(-np.arange(int(0.12 * SR)) / SR * 30) * 0.35).astype(np.float32),
    "whoosh": lambda s: noise(0.35, 400, 5000, 0.35, 11 + s, 3.5),
    "paper": lambda s: noise(0.4, 1500, 6500, 0.35, 5 + s),
    "scratch": lambda s: noise(0.14, 2500, 8000, 0.28, 30 + s, 8),
    "tick": lambda s: tick(),
    "ding": lambda s: ding(),
    "buzz": lambda s: (np.sin(2 * np.pi * 150 * np.arange(int(0.5 * SR)) / SR) * 0.25 * np.exp(-np.arange(int(0.5 * SR)) / SR * 3)).astype(np.float32),
}


def place(mix, clip, at, gain=1.0):
    s = int(at * SR)
    if s < 0 or s >= len(mix):
        return
    e = min(len(mix), s + len(clip))
    mix[s:e] += clip[: e - s] * gain


def load_spec(path):
    sp = importlib.util.spec_from_file_location("reel_spec", path)
    m = importlib.util.module_from_spec(sp)
    sp.loader.exec_module(m)
    return m


def resolve(expr, starts, ends):
    if isinstance(expr, (int, float)):
        return float(expr)
    m = re.fullmatch(r"L(\d+)(\.end)?([+-][0-9.]+)?", expr.strip())
    if not m:
        raise ValueError("bad time expression " + str(expr))
    i = int(m.group(1))
    base = ends[i] if m.group(2) else starts[i]
    return base + (float(m.group(3)) if m.group(3) else 0.0)


def chunk_words(show_tokens, wtimes, line_start):
    """Align shown tokens to the spoken words, then group them into 2-3 word captions."""
    n, m = len(wtimes), len(show_tokens)
    timed = []
    for i, tok in enumerate(show_tokens):
        a = wtimes[min(n - 1, int(i * n / m))][1]
        b = wtimes[min(n - 1, int((i + 1) * n / m - 1e-9))][2]
        timed.append((tok, line_start + a, line_start + max(b, a + 0.1)))
    chunks, cur = [], []
    for tok, a, b in timed:
        plain = tok.lstrip("!")
        if cur and sum(len(c[0].lstrip("!")) + 1 for c in cur) + len(plain) > 19:
            chunks.append(cur); cur = []
        cur.append((tok, a, b))
        if len(cur) >= 3 or plain.endswith((".", "?", "!", ",")) and len(cur) >= 2 or False:
            chunks.append(cur); cur = []
    if cur:
        if chunks and len(cur) == 1 and len(chunks[-1]) < 3:
            chunks[-1].extend(cur)
        else:
            chunks.append(cur)
    out = []
    for i, c in enumerate(chunks):
        start = c[0][1]
        end = chunks[i + 1][0][1] if i + 1 < len(chunks) else c[-1][2] + 0.25
        out.append({"start": round(start, 3), "end": round(min(end, c[-1][2] + 0.6), 3), "text": " ".join(t for t, _, _ in c)})
    return out


async def build(spec):
    voices = spec.VOICES
    t0 = 0.0
    shots_out, subs, voice_clips, sfx_events = [], [], [], []
    for si, sh in enumerate(spec.SHOTS):
        lead = sh.get("lead", 0.25)
        cur = lead
        starts, ends, lines_data = [], [], []
        for ln in sh.get("lines", []):
            v = voices[ln["who"]]
            audio, words = await speak(ln["say"], v["voice"], v.get("rate", "+0%"), v.get("pitch", "+0Hz"))
            audio, off = trim(audio)
            words = [(w, max(0.0, a - off), max(0.0, b - off)) for (w, a, b) in words]
            dur = len(audio) / SR
            starts.append(cur); ends.append(cur + dur)
            lines_data.append((ln, audio, words))
            cur += dur + ln.get("gap", 0.22)
        dur_shot = max(cur - (lines_data and 0.22 or 0), lead) + sh.get("tail", 0.4)
        if "min" in sh:
            dur_shot = max(dur_shot, sh["min"])
        R = lambda e: resolve(e, starts, ends)
        for (ln, audio, words), st in zip(lines_data, starts):
            voice_clips.append((t0 + st, audio))
            toks = ln.get("show", ln["say"]).split()
            subs.extend(chunk_words(toks, words, t0 + st) if not ln.get("nosub") else [])
        actors = []
        for a in sh.get("actors", []):
            a = dict(a)
            if "from" in a: a["from"] = R(a["from"])
            if "to" in a: a["to"] = R(a["to"])
            if "sw" in a: a["sw"] = [[R(x), y] for x, y in a["sw"]]
            if "sc" in a:  # px per sprite pixel: keeps the body size steady when poses swap
                used = {a["sprite"]} | {y for _, y in a.get("sw", [])}
                a["hmap"] = {}
                for idx in used:
                    fp = os.path.join(ROOT, "engine", "public", "assets", "cutouts", a["who"], "%02d.png" % idx)
                    a["hmap"][str(idx)] = round(Image.open(fp).height * a["sc"])
                a["h"] = a["hmap"][str(a["sprite"])]
            actors.append(a)
        items = []
        for it in sh.get("items", []):
            it = dict(it)
            f = R(it["from"])
            it["from"] = f
            if "to" in it: it["to"] = R(it["to"])
            if "nums" in it: it["nums"] = [[R(x) - f, y] for x, y in it["nums"]]
            if "hint" in it: it["hint"] = [R(it["hint"][0]) - f, R(it["hint"][1]) - f]
            items.append(it)
        for ev in sh.get("sfx", []):
            sfx_events.append((t0 + R(ev["at"]), ev["kind"], ev.get("n", 1), ev.get("gap", 0.5), ev.get("gain", 1.0)))
        o = {"start": round(t0, 3), "end": round(t0 + dur_shot, 3), "bg": sh["bg"], "actors": actors, "items": items}
        for k in ("zoom", "pan", "tint", "dim", "hud"):
            if k in sh: o[k] = sh[k]
        shots_out.append(o)
        t0 += dur_shot
    duration = round(t0 + 0.2, 2)
    n = int(duration * SR)
    vtrack = np.zeros(n, np.float32)
    for st, a in voice_clips:
        place(vtrack, a, st)
    stk = np.zeros(n, np.float32)
    for at, kind, cnt, gap, gain in sfx_events:
        for j in range(int(cnt)):
            place(stk, SFX[kind](j), at + j * gap, gain)
    mix = np.clip(vtrack + stk, -1, 1)
    os.makedirs(spec.OUT, exist_ok=True)
    wav = os.path.join(spec.OUT, spec.SLUG + ".wav")
    sf.write(wav, mix, SR)
    props = {"duration": duration, "shots": shots_out, "subs": subs}
    pj = os.path.join(spec.OUT, spec.SLUG + ".props.json")
    json.dump(props, open(pj, "w", encoding="utf-8"), indent=1)
    return wav, pj, duration, shots_out


def main():
    a = sys.argv[1:]
    spec = load_spec(a[0])
    wav, pj, duration, shots = asyncio.run(build(spec))
    print("props:", pj, "%.1f s" % duration, "shots:", [(round(s["start"], 1), round(s["end"], 1)) for s in shots])
    if "--no-render" in a:
        return
    eng = os.path.join(ROOT, "engine")
    npx = "npx.cmd" if os.name == "nt" else "npx"
    if "--stills" in a:
        frames = []
        for s in shots:
            mid = (s["start"] + s["end"]) / 2
            for f in (s["start"] + 0.6, mid, s["end"] - 0.3):
                frames.append(str(int(f * 30)))
        sd = os.path.join(spec.OUT, "stills")
        subprocess.run(["node", "stills.mjs", pj, sd] + frames, cwd=eng, env=dict(os.environ, COMP="Reel"), check=True)
        print("stills in", sd)
        return
    silent = os.path.join(spec.OUT, spec.SLUG + "_silent.mp4")
    subprocess.run([npx, "remotion", "render", "src/index.ts", "Reel", silent, "--props=" + pj, "--concurrency=1"], cwd=eng, check=True)
    final = os.path.join(spec.OUT, spec.SLUG + ".mp4")
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", silent, "-i", wav, "-af", "loudnorm=I=-14:TP=-1.5:LRA=11", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", final], check=True)
    os.remove(silent)
    print("wrote", final, "%.1f s" % duration)


if __name__ == "__main__":
    main()
