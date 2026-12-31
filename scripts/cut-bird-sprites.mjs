// Turns the bird drawing (a 4x4 sheet on a near-white background) into a transparent,
// evenly spaced sprite sheet for the Huddle game.
//
//   node scripts/cut-bird-sprites.mjs "path/to/sheet.png" src/games/huddle/birds.png
//
// Rows: idle, walk, hop, fly, then one extra frame: asleep.
// Blinking eyes are turned from an "n" into a "u". The sleeping bird keeps the drawn eye.
import sharp from 'sharp';

const GRID = 4;
const CELL = { width: 208, height: 176 };
const FOOT_GAP = 10; // empty space under the feet in every cell
const EYE_IN_FLIGHT = { x: 152, y: 72 }; // keeps the body still while the wings move
const PAPER = 254;
const PAPER_CUTOFF = 249; // the darkest channel of a pixel that still counts as background
const EDGE = 2; // soft pixels around each bird
const BLINKS = [2, 6]; // frames with a closed eye
const ASLEEP = 2; // the frame to copy, before its eye is changed
const EYE_MARGIN = 5; // enough to take in the soft edge of the eye's line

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
  const eyeBox = { left: width, top: height, right: 0, bottom: 0 };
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
        eyeBox.left = Math.min(eyeBox.left, x);
        eyeBox.right = Math.max(eyeBox.right, x);
        eyeBox.top = Math.min(eyeBox.top, y);
        eyeBox.bottom = Math.max(eyeBox.bottom, y);
      }
    }
  }
  return { box, eyeBox, eye: { x: Math.round(eye.x / eye.count), y: Math.round(eye.y / eye.count) } };
}

/** Turns a closed eye upside down where it is, leaving the feathers around it alone. */
function flipEye(pixels, frame) {
  const { eyeBox } = measure(pixels, frame % GRID, Math.floor(frame / GRID));
  const [left, right] = [eyeBox.left - EYE_MARGIN, eyeBox.right + EYE_MARGIN];
  const [top, bottom] = [eyeBox.top - EYE_MARGIN, eyeBox.bottom + EYE_MARGIN];
  const at = (x, y, channel) => pixels[(y * width + x) * 4 + channel];
  // The feathers under the eye, guessed by blending from one side of the box to the other.
  const feather = (x, y, channel) => {
    const t = (x - left) / (right - left);
    return at(left, y, channel) * (1 - t) + at(right, y, channel) * t;
  };
  const strokeAt = (x, y) => (feather(x, y, 0) - at(x, y, 0)) / feather(x, y, 0);
  const rows = Array.from({ length: bottom - top + 1 }, (_, row) => top + row);
  const columns = Array.from({ length: right - left + 1 }, (_, column) => left + column);
  const strongest = Math.max(...rows.flatMap((y) => columns.map((x) => strokeAt(x, y))));
  const [inkX, inkY] = rows.flatMap((y) => columns.map((x) => [x, y])).find(([x, y]) => strokeAt(x, y) === strongest);

  const flipped = Buffer.from(pixels);
  rows.forEach((y, row) => {
    columns.forEach((x) => {
      const stroke = Math.min(1, Math.max(0, strokeAt(x, rows[rows.length - 1 - row]) / strongest));
      [0, 1, 2].forEach((channel) => {
        flipped[(y * width + x) * 4 + channel] = Math.round(feather(x, y, channel) * (1 - stroke) + at(inkX, inkY, channel) * stroke);
      });
    });
  });
  return flipped;
}

/** Cuts out one bird and works out where it goes in its cell. */
async function cutFrame(pixels, index, cell = index) {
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
  const image = await sharp(pixels, { raw: { width, height, channels: 4 } })
    .extract({ left: box.left - 1, top: box.top - 1, ...size })
    .png()
    .toBuffer();
  return { input: image, left: (cell % GRID) * CELL.width + left, top: Math.floor(cell / GRID) * CELL.height + top };
}

const drawn = cutOut();
const blinking = BLINKS.reduce(flipEye, drawn);
const frames = await Promise.all([
  ...Array.from({ length: GRID * GRID }, (_, index) => cutFrame(blinking, index)),
  cutFrame(drawn, ASLEEP, GRID * GRID),
]);

await sharp({ create: { width: CELL.width * GRID, height: CELL.height * (GRID + 1), channels: 4, background: '#0000' } })
  .composite(frames)
  .png({ compressionLevel: 9 })
  .toFile(output);
console.log(`Wrote ${output}: ${frames.length} frames of ${CELL.width}x${CELL.height}`);
