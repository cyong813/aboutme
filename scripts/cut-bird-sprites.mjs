// Turns the bird drawing (a 4x4 sheet on a near-white background) into a transparent,
// evenly spaced sprite sheet for the Huddle game.
//
//   node scripts/cut-bird-sprites.mjs "path/to/sheet.png" src/games/huddle/birds.png
//
// Rows: idle, walk, hop, fly.
import sharp from 'sharp';

const GRID = 4;
const CELL = { width: 208, height: 176 };
const FOOT_GAP = 10; // empty space under the feet in every cell
const EYE_IN_FLIGHT = { x: 152, y: 72 }; // keeps the body still while the wings move
const PAPER = 254;
const PAPER_CUTOFF = 249; // the darkest channel of a pixel that still counts as background
const EDGE = 2; // soft pixels around each bird

const [input, output] = process.argv.slice(2);
if (!input || !output) {
  console.error('Usage: node scripts/cut-bird-sprites.mjs <sheet.png> <output.png>');
  process.exit(1);
}

const { data, info } = await sharp(input).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const { width, height } = info;
const darkest = (i) => Math.min(data[i * 3], data[i * 3 + 1], data[i * 3 + 2]);

/** Everything connected to the sheet's border is background; the white belly is not. */
function findBackground() {
  const background = new Uint8Array(width * height);
  const queue = [0];
  background[0] = 1;
  while (queue.length > 0) {
    const i = queue.pop();
    const x = i % width;
    for (const [next, inside] of [[i - 1, x > 0], [i + 1, x < width - 1], [i - width, i >= width], [i + width, i < width * (height - 1)]]) {
      if (inside && !background[next] && darkest(next) >= PAPER_CUTOFF) {
        background[next] = 1;
        queue.push(next);
      }
    }
  }
  return background;
}

/** Repeatedly grows the background inward, giving each pixel its distance from the edge. */
function edgeDistance(background) {
  const distance = Uint8Array.from(background, (isPaper) => (isPaper ? 0 : 255));
  for (let step = 1; step <= EDGE + 1; step++) {
    for (let i = width; i < distance.length - width; i++) {
      if (distance[i] !== 255) continue;
      if ([i - 1, i + 1, i - width, i + width].some((n) => distance[n] === step - 1)) distance[i] = step;
    }
  }
  return distance;
}

/** Splits soft edge pixels into bird color and transparency, so no white halo is left. */
function cutOut() {
  const distance = edgeDistance(findBackground());
  const pixels = Buffer.alloc(width * height * 4);
  for (let i = 0; i < distance.length; i++) {
    if (distance[i] === 0) continue;
    let source = i;
    let alpha = 1;
    if (distance[i] <= EDGE) {
      const reach = EDGE + 1;
      let nearest = Infinity;
      for (let dy = -reach; dy <= reach; dy++) {
        for (let dx = -reach; dx <= reach; dx++) {
          const n = i + dy * width + dx;
          if (distance[n] > EDGE && dx * dx + dy * dy < nearest) {
            nearest = dx * dx + dy * dy;
            source = n;
          }
        }
      }
      if (nearest === Infinity) continue; // a stray speck, not part of a bird
      const solid = PAPER - darkest(source);
      alpha = Math.min(1, Math.max(0, (PAPER - darkest(i)) / Math.max(1, solid)));
    }
    data.copy(pixels, i * 4, source * 3, source * 3 + 3);
    pixels[i * 4 + 3] = Math.round(alpha * 255);
  }
  return pixels;
}

function measure(pixels, column, row) {
  const cell = width / GRID;
  const box = { left: width, top: height, right: 0, bottom: 0 };
  const eye = { x: 0, y: 0, count: 0 };
  for (let y = Math.floor(row * cell); y < Math.floor((row + 1) * cell); y++) {
    for (let x = Math.floor(column * cell); x < Math.floor((column + 1) * cell); x++) {
      const i = (y * width + x) * 4;
      if (pixels[i + 3] < 128) continue;
      box.left = Math.min(box.left, x);
      box.right = Math.max(box.right, x);
      box.top = Math.min(box.top, y);
      box.bottom = Math.max(box.bottom, y);
      if (Math.max(pixels[i], pixels[i + 1], pixels[i + 2]) < 50) {
        eye.x += x;
        eye.y += y;
        eye.count += 1;
      }
    }
  }
  return { box, eye: { x: Math.round(eye.x / eye.count), y: Math.round(eye.y / eye.count) } };
}

const pixels = cutOut();
const cutout = await sharp(pixels, { raw: { width, height, channels: 4 } }).png().toBuffer();
const frames = await Promise.all(
  Array.from({ length: GRID * GRID }, async (_, index) => {
    const column = index % GRID;
    const row = Math.floor(index / GRID);
    const { box, eye } = measure(pixels, column, row);
    const size = { width: box.right - box.left + 3, height: box.bottom - box.top + 3 };
    const flying = row === GRID - 1;
    const left = flying ? EYE_IN_FLIGHT.x - (eye.x - box.left) : Math.round((CELL.width - size.width) / 2);
    const top = flying ? EYE_IN_FLIGHT.y - (eye.y - box.top) : CELL.height - FOOT_GAP - size.height;
    if (left < 0 || top < 0 || left + size.width > CELL.width || top + size.height > CELL.height) {
      throw new Error(`Frame ${index} does not fit its cell: ${JSON.stringify({ left, top, ...size })}`);
    }
    const image = await sharp(cutout).extract({ left: box.left - 1, top: box.top - 1, ...size }).toBuffer();
    return { input: image, left: column * CELL.width + left, top: row * CELL.height + top };
  }),
);

await sharp({ create: { width: CELL.width * GRID, height: CELL.height * GRID, channels: 4, background: '#0000' } })
  .composite(frames)
  .png({ compressionLevel: 9 })
  .toFile(output);
console.log(`Wrote ${output}: ${frames.length} frames of ${CELL.width}x${CELL.height}`);
