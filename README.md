# Cartoon Reel Kit

Make vertical (1080 x 1920) cartoon story reels from a short Python spec. You describe shots (a background, a few
cut-out characters, stamps, papers, cards, a countdown ring and captions), and the kit speaks the lines, times every
shot to the voice, adds sound effects, renders the video with [Remotion](https://www.remotion.dev) and mixes the audio.

- Voices: free text-to-speech through `edge-tts` (no API key).
- No music. Sound effects are generated noise and tones.
- Captions: 2 to 3 words at a time, key words in yellow (mark them with `!`).
- Characters are cut-out sprites on painted backgrounds. Bring your own art, or start with the generated placeholders.
- The kit renders a file on disk. It does not upload or post anywhere.

## Requirements
Node 20+, Python 3.10+, [ffmpeg](https://ffmpeg.org) on your PATH, and Chrome or Chromium (Remotion downloads one on first render).

```bash
pip install -r requirements.txt
cd engine && npm install && cd ..
python tools/make_placeholders.py                       # draws placeholder art into engine/public/assets
python tools/make_reel.py examples/demo/spec.py --stills   # key frames to examples/demo/out/stills
python tools/make_reel.py examples/demo/spec.py            # full render: examples/demo/out/demo.mp4
```
Rendering uses one browser thread by default to be gentle on 8 GB machines. One render at a time.

## How a spec works
A spec is a Python file (see `examples/demo/spec.py`) that defines `OUT`, `SLUG`, `VOICES` and `SHOTS`.

```python
SHOTS = [{
  "bg": "assets/loc/room-day.jpeg",        # file under engine/public
  "lead": 0.2, "tail": 0.5,                # silence before and after the voice lines (seconds)
  "zoom": [1.0, 1.1], "pan": [0, -30],     # slow camera move over the shot
  "dim": 0.3, "tint": "rgba(255,0,0,.3)",  # optional darkening or colour wash
  "hud": {"label": "DEADLINE", "days": 10, "unit": "DAYS", "chip": "SCORE 4/10", "chipBad": True, "rule": "..."},
  "lines": [{"who": "hero", "say": "Spoken text.", "show": "!Shown text with !key words."}],
  "actors": [{"who": "hero", "sprite": 12, "x": 540, "y": 1500, "sc": 3.0, "enter": "left", "sw": [["L1", 17]]}],
  "items": [{"kind": "stamp", "from": "L0+0.5", "x": 540, "y": 900, "text": "FAIL"}],
  "sfx": [{"at": "L0", "kind": "slam"}],
}]
```
**Times** are seconds from the shot start, or `"L2"` (line 2 starts), `"L2.end"`, `"L2+0.4"`, `"L2.end-0.3"`.

**Actors:** `sprite` is the number of a PNG in `engine/public/assets/cutouts/<who>/NN.png`. `sc` is pixels per sprite
pixel, so the body stays the same size when you swap poses with `sw` (a list of `[time, sprite]`). `enter` can be
`left`, `right`, `up`, `pop` or `fade`. Other options: `flip`, `bob`, `shake`, `to`, `from`, `top` (draw above items), `shadow`.

**Items:** `stamp`, `paper`, `title`, `banner`, `bubble`, `note`, `label`, `tick`, `calendar`, `ring` (countdown),
`sum` (a changing-number puzzle card), `code` (a small code card), `trace` (a table that fills row by row) and
`cards` (option cards, one per `slot`).

**Sound effects:** `slam`, `thud`, `pop`, `whoosh`, `paper`, `scratch`, `tick`, `ding`, `buzz`.
Voices are cached in `voice_cache/`, so re-rendering does not call the voice service again.

## Bring your own art
The kit expects one folder of 20 transparent PNGs per character, in this order:
`0 front, 1 three-quarter, 2 side, 3 back, 4 to 11 eight expressions, 12 to 19 eight poses`.
If you have a character sheet (sprites on a plain light background), split it with:

```bash
python tools/cutout.py my-sheet.png engine/public/assets/cutouts/hero
```
`tools/cutout.py` flood-fills the background, splits the sprites, numbers them top to bottom and left to right, and
writes `contact.png` so you can check the result. Backgrounds are 9:16 images under `engine/public/assets/loc/`.
Only use art you made or have the right to use.

## Notes
- The font is the system font `Bahnschrift` (Windows). Change the `F` constant at the top of
  `engine/src/reel/ReelEp.tsx` for another font.
- To add your own overlay, add a component in `ReelEp.tsx` and register it in the `ITEMS` map.
- `engine/stills.mjs` renders chosen frames fast for quality checks.

## Licence
MIT. See `LICENSE`.
