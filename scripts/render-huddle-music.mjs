// Renders each layer of music/huddle.strudel.js to an MP3 for the game.
//
//   node scripts/render-huddle-music.mjs [folder for WAV copies]
//
// Strudel (AGPL) and the MP3 encoder run in a temporary browser page, loaded from a CDN.
// They are tools here: neither becomes part of the website.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from '@playwright/test';

const STRUDEL = 'https://unpkg.com/@strudel/web@1.4.0/dist/index.mjs';
const ENCODER = 'https://unpkg.com/@breezystack/lamejs@1.2.7/dist/lamejs.iife.js';
const SCORE = 'music/huddle.strudel.js';
const OUTPUT = 'src/games/huddle/music';

const LAYERS = ['box', 'waltz', 'warmth', 'whistle', 'snowlight'];
const CYCLES_PER_SECOND = 0.5; // the same as setcps in the score
const BARS = 16;
const LOOP_SECONDS = BARS / CYCLES_PER_SECOND;
const SPARE_SECONDS = 0.5; // extra music after the loop, so MP3 padding never reaches a loop point
const SAMPLE_RATE = 44100;
const KBPS = 96; // at 64 this encoder writes silence
const MAX_LEVEL_CHANGE_DB = 2;

const score = await readFile(SCORE, 'utf8');
const FINAL_STACK = /stack\([\w\s,]+\)\s*$/;
if (!FINAL_STACK.test(score)) throw new Error(`${SCORE} must end with stack(...) of all the layers`);
const wavFolder = process.argv[2];
await mkdir(OUTPUT, { recursive: true });
if (wavFolder) await mkdir(wavFolder, { recursive: true });

async function renderWav(browser, layer) {
  const page = await browser.newPage();
  const problems = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  await page.route('https://render.invalid/', (route) => route.fulfill({ contentType: 'text/html', body: '<p>Rendering</p>' }));
  await page.goto('https://render.invalid/');
  const download = page.waitForEvent('download', { timeout: 120_000 });
  download.catch(() => {}); // if rendering fails, that error is the useful one
  await page.evaluate(
    async ({ strudelUrl, code, cps, cycles, sampleRate }) => {
      const strudel = await import(strudelUrl);
      await strudel.initStrudel();
      const pattern = await strudel.evaluate(code, false);
      strudel.setDefaultAudioContext(); // Strudel 1.4.0 closes its own context on startup
      await strudel.renderPatternAudio(pattern, cps, 0, cycles, sampleRate, 128, false, 'layer');
    },
    {
      strudelUrl: STRUDEL,
      code: score.replace(FINAL_STACK, layer),
      cps: CYCLES_PER_SECOND,
      cycles: BARS * 2 + 2,
      sampleRate: SAMPLE_RATE,
    },
  );
  const wav = await readFile(await (await download).path());
  await page.close();
  if (problems.length > 0) throw new Error(`${layer}: ${problems.join('; ')}`);
  return wav;
}

/** Reads the samples out of a 16-bit or 32-bit float WAV file. */
function parseWav(wav) {
  let offset = 12;
  let format;
  while (offset < wav.length) {
    const id = wav.toString('latin1', offset, offset + 4);
    const size = wav.readUInt32LE(offset + 4);
    const start = offset + 8;
    if (id === 'fmt ') format = { type: wav.readUInt16LE(start), channels: wav.readUInt16LE(start + 2), bits: wav.readUInt16LE(start + 14) };
    if (id === 'data') {
      const bytes = format.bits / 8;
      const read = format.type === 3 ? (at) => wav.readFloatLE(at) : (at) => wav.readInt16LE(at) / 32768;
      const frames = Math.floor(Math.min(size, wav.length - start) / bytes / format.channels);
      return Array.from({ length: format.channels }, (_, c) =>
        Float32Array.from({ length: frames }, (_, i) => read(start + (i * format.channels + c) * bytes)),
      );
    }
    offset = start + size + (size % 2);
  }
  throw new Error('No audio found in the WAV file');
}

/** Keeps the second time round, which already contains the echoes of the first. */
function cutLoop(channels) {
  const start = LOOP_SECONDS * SAMPLE_RATE;
  return channels.map((samples) => samples.slice(start, start + (LOOP_SECONDS + SPARE_SECONDS) * SAMPLE_RATE));
}

async function encodeMp3(browser, channels) {
  const page = await browser.newPage();
  await page.addScriptTag({ url: ENCODER });
  const base64 = await page.evaluate(
    ({ left, right, sampleRate, kbps }) => {
      const toSamples = (text) => new Int16Array(Uint8Array.from(atob(text), (c) => c.charCodeAt(0)).buffer);
      const encoder = new lamejs.Mp3Encoder(2, sampleRate, kbps);
      const [l, r] = [toSamples(left), toSamples(right)];
      const parts = [];
      for (let i = 0; i < l.length; i += 1152) parts.push(encoder.encodeBuffer(l.subarray(i, i + 1152), r.subarray(i, i + 1152)));
      parts.push(encoder.flush());
      return parts.map((part) => Array.from(new Uint8Array(part.buffer ?? part, part.byteOffset ?? 0, part.byteLength ?? part.length), (b) => String.fromCharCode(b)).join('')).map(btoa);
    },
    { left: toInt16(channels[0]), right: toInt16(channels[1]), sampleRate: SAMPLE_RATE, kbps: KBPS },
  );
  await page.close();
  return Buffer.concat(base64.map((part) => Buffer.from(part, 'base64')));
}

const loudnessDb = (samples) => 10 * Math.log10(samples.reduce((sum, value) => sum + value * value, 0) / samples.length + 1e-12);

/** Plays the MP3 back to make sure it still holds the music. */
async function checkMp3(browser, layer, mp3, original) {
  const page = await browser.newPage();
  const decoded = await page.evaluate(async (base64) => {
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const audio = await new OfflineAudioContext(2, 1, 44100).decodeAudioData(bytes.buffer);
    return audio.getChannelData(0).reduce((sum, value) => sum + value * value, 0) / audio.length;
  }, mp3.toString('base64'));
  await page.close();
  const change = 10 * Math.log10(decoded + 1e-12) - loudnessDb(original);
  if (Math.abs(change) > MAX_LEVEL_CHANGE_DB) throw new Error(`${layer}: the MP3 is ${change.toFixed(1)} dB away from the recording`);
}

function toInt16(samples) {
  const pcm = Int16Array.from(samples, (value) => Math.round(Math.max(-1, Math.min(1, value)) * 32767));
  return Buffer.from(pcm.buffer).toString('base64');
}

const browser = await chromium.launch();
try {
  await Promise.all(
    LAYERS.map(async (layer) => {
      const channels = cutLoop(parseWav(await renderWav(browser, layer)));
      if (wavFolder) await writeFile(path.join(wavFolder, `${layer}.f32`), Buffer.concat(channels.map((c) => Buffer.from(c.buffer))));
      const mp3 = await encodeMp3(browser, channels);
      await checkMp3(browser, layer, mp3, channels[0]);
      await writeFile(path.join(OUTPUT, `${layer}.mp3`), mp3);
      const peak = channels[0].reduce((max, value) => Math.max(max, Math.abs(value)), 0);
      console.log(`${layer}: ${(mp3.length / 1024).toFixed(0)} KB, peak ${peak.toFixed(2)}, ${(channels[0].length / SAMPLE_RATE).toFixed(2)}s`);
    }),
  );
} finally {
  await browser.close();
}
