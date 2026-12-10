"""Demo reel (3 shots). Uses only the placeholder art from tools/make_placeholders.py.
Run:  python tools/make_reel.py examples/demo/spec.py --stills     (quick look at key frames)
      python tools/make_reel.py examples/demo/spec.py              (full render, voice, sound effects, mix)
"""
import os
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "out")
SLUG = "demo"
# Any edge-tts voice works. List them with:  edge-tts --list-voices
VOICES = {"hero": {"voice": "en-US-AndrewNeural", "rate": "+8%"}}
# Sprite order in every cutout folder: 0 front 1 three-quarter 2 side 3 back | 4-11 expressions | 12-19 poses
DAY, NIGHT = "assets/loc/room-day.jpeg", "assets/loc/room-night.jpeg"

SHOTS = [
 {"bg": DAY, "lead": 0.2, "tail": 0.5, "zoom": [1.0, 1.1],
  "hud": {"label": "DEADLINE", "days": 10, "unit": "DAYS", "chip": "SCORE 4/10", "chipBad": True},
  "lines": [
   {"who": "hero", "say": "Hello! This is a demo reel.", "show": "!Hello! This is a !demo reel."},
   {"who": "hero", "say": "Stamps, papers and cards all come from the same engine.", "show": "!Stamps, papers and !cards."}],
  "actors": [{"who": "hero", "sprite": 12, "x": 540, "y": 1500, "sc": 1.5, "enter": "pop", "sw": [["L1", 13]]}],
  "items": [
   {"kind": "title", "from": 0.1, "to": "L0.end", "text": "DEMO", "y": 700},
   {"kind": "paper", "from": "L1", "x": 300, "y": 1000, "w": 420, "hgt": 540, "score": "4/10", "title": "TEST", "size": 140},
   {"kind": "stamp", "from": "L1+1.0", "x": 540, "y": 900, "text": "FAIL", "size": 150}],
  "sfx": [{"at": 0.1, "kind": "whoosh"}, {"at": "L1+1.0", "kind": "slam"}]},
 {"bg": NIGHT, "lead": 0.2, "tail": 3.3, "dim": 0.3,
  "hud": {"label": "DEADLINE", "days": 10, "unit": "DAYS"},
  "lines": [{"who": "hero", "say": "A countdown ring gives viewers three seconds to answer.", "show": "A !countdown ring. !Three seconds."}],
  "actors": [{"who": "hero", "sprite": 17, "x": 200, "y": 1500, "sc": 1.3}],
  "items": [
   {"kind": "sum", "from": 0.1, "x": 540, "y": 760, "nums": [[0.1, "5"]], "title": "WHAT IS THE TOTAL?"},
   {"kind": "ring", "from": "L0.end+0.1", "x": 540, "y": 1250, "secs": 3}],
  "sfx": [{"at": "L0.end+0.1", "kind": "tick", "n": 3, "gap": 1.0}]},
 {"bg": DAY, "lead": 0.2, "tail": 1.0, "zoom": [1.0, 1.08],
  "hud": {"hide": True},
  "lines": [{"who": "hero", "say": "Pick one and comment below.", "show": "Pick one and !comment."}],
  "actors": [],
  "items": [
   {"kind": "cards", "slot": 0, "n": 2, "y": 800, "from": "L0", "card": {"letter": "A", "title": "OPTION ONE", "sub": "The first choice", "color": "#3b82f6"}},
   {"kind": "cards", "slot": 1, "n": 2, "y": 800, "from": "L0+0.6", "card": {"letter": "B", "title": "OPTION TWO", "sub": "The second choice", "color": "#16a34a"}}],
  "sfx": [{"at": "L0", "kind": "whoosh"}, {"at": "L0+0.6", "kind": "whoosh"}]},
]
