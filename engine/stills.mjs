// Render many still frames with one browser (fast QA before a long render).
// Usage: node stills.mjs <props.json> <out dir> <frame> [<frame> ...]
//        node stills.mjs <props.json> <out dir> --bundle-only <bundle dir>
import {bundle} from '@remotion/bundler';
import {openBrowser, renderStill, selectComposition, renderMedia} from '@remotion/renderer';
import fs from 'node:fs';
import path from 'node:path';

const [, , propsPath, outDir, ...rest] = process.argv;
const inputProps = JSON.parse(fs.readFileSync(propsPath, 'utf8'));
fs.mkdirSync(outDir, {recursive: true});
const serveUrl = await bundle({entryPoint: path.resolve('src/index.ts')});
const browser = await openBrowser('chrome');
const composition = await selectComposition({serveUrl, id: process.env.COMP || 'Reel', inputProps, puppeteerInstance: browser});

if (rest[0] === '--range') {
  // node stills.mjs props.json outDir --range a b : one clip (preview)
  await renderMedia({serveUrl, composition, inputProps, codec: 'h264', outputLocation: path.join(outDir, 'preview-silent.mp4'),
    frameRange: [Number(rest[1]), Number(rest[2])], concurrency: 2, puppeteerInstance: browser, crf: 18, logLevel: 'error', timeoutInMilliseconds: 180000});
  console.log('preview rendered');
} else if (rest[0] === '--chunks') {
  // node stills.mjs props.json outDir --chunks <chunkFrames>: render missing chunk files, resumable.
  const size = Number(rest[1] || 1800);
  const total = composition.durationInFrames;
  for (let a = 0, i = 0; a < total; a += size, i++) {
    const out = path.join(outDir, `chunk-${String(i).padStart(3, '0')}.mp4`);
    if (fs.existsSync(out + '.done')) continue;
    const b = Math.min(total - 1, a + size - 1);
    const t0 = Date.now();
    await renderMedia({
      serveUrl, composition, inputProps, codec: 'h264', outputLocation: out, frameRange: [a, b],
      concurrency: 2, puppeteerInstance: browser, crf: 18, logLevel: 'error',
    });
    fs.writeFileSync(out + '.done', '');
    console.log(`chunk ${i}: frames ${a}-${b} in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  }
} else {
  for (const f of rest) {
    const frame = Math.min(composition.durationInFrames - 1, Number(f));
    await renderStill({serveUrl, composition, inputProps, frame, output: path.join(outDir, `f${String(frame).padStart(6, '0')}.png`), puppeteerInstance: browser});
  }
  console.log(`stills: ${rest.length}`);
}
await browser.close({silent: true});
