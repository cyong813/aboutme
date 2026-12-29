import type Phaser from 'phaser';
import { litBy } from './daylight';
import { HOME } from './ending';
import { CLUMP_START, CLUMPS, type Clump } from './hazards';
import { FRIENDS, SPARE_PERCHES, START_HEIGHT, type Point } from './journey';
import { paint } from './paint';

type TreeColors = Record<'trunk' | 'branch' | 'snow' | 'berry', number>;
const TREE_WIDTH = 160; // furthest a tree reaches from its perch
const TREE: TreeColors = { trunk: 0x5b6379, branch: 0x656d84, snow: 0xf7fafd, berry: 0xd0655c };

interface Layer {
  sprite: Phaser.GameObjects.TileSprite;
  pace: number; // 1 moves with the ground, 0 stands still
}

interface HillStyle {
  key: string;
  pace: number;
  top: number; // height of the snow line on screen
  color: string;
  sway: number;
  trees?: { color: string; snow?: string; size: number; gap: number };
}

const HILLS: readonly HillStyle[] = [
  { key: 'huddle-far', pace: 0.1, top: 318, color: '#cbd8e5', sway: 16, trees: { color: '#a9bbce', size: 24, gap: 29 } },
  { key: 'huddle-middle', pace: 0.24, top: 366, color: '#dbe5ee', sway: 12, trees: { color: '#8b9fb7', snow: '#d5e0ea', size: 46, gap: 62 } },
  { key: 'huddle-front', pace: 0.5, top: 412, color: '#e8eff5', sway: 7, trees: { color: '#73869f', snow: '#edf3f8', size: 84, gap: 187 } },
  { key: 'huddle-ground', pace: 1, top: 439, color: '#f5f9fc', sway: 3 },
];

function drawFir(ctx: CanvasRenderingContext2D, x: number, base: number, size: number, color: string, snow?: string) {
  const tiers = 3;
  for (let tier = 0; tier < tiers; tier++) {
    const bottom = base - (size * tier) / (tiers + 0.6);
    const half = size * (0.32 - tier * 0.075);
    const top = bottom - size * 0.48;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x + half, bottom);
    ctx.lineTo(x - half, bottom);
    ctx.fill();
    if (!snow) continue;
    ctx.fillStyle = snow;
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x + half * 0.62, bottom - size * 0.18);
    ctx.quadraticCurveTo(x + half * 0.2, bottom - size * 0.24, x, bottom - size * 0.14);
    ctx.quadraticCurveTo(x - half * 0.3, bottom - size * 0.25, x - half * 0.62, bottom - size * 0.18);
    ctx.fill();
  }
}

/** Mountains and rolling snow. Each layer repeats without a visible seam. */
export function addLandscape(scene: Phaser.Scene, width: number, height: number): Layer[] {
  paint(scene, 'huddle-mountains', width, 200, (ctx) => {
    const peaks = [[0, 150], [95, 82], [170, 122], [290, 34], [410, 118], [500, 74], [610, 132], [690, 104], [750, 150]];
    ctx.fillStyle = '#b3c4d6';
    ctx.beginPath();
    ctx.moveTo(0, 200);
    peaks.forEach(([x, y]) => ctx.lineTo(x, y));
    ctx.lineTo(width, 200);
    ctx.fill();
    ctx.fillStyle = '#dce6ef';
    [[95, 82, 26], [290, 34, 46], [500, 74, 28]].forEach(([x, y, drop]) => {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + drop * 1.3, y + drop * 0.92);
      ctx.lineTo(x + drop * 0.35, y + drop * 0.7);
      ctx.lineTo(x - drop * 0.1, y + drop);
      ctx.lineTo(x - drop * 1.05, y + drop * 0.86);
      ctx.fill();
    });
  });
  const mountains = scene.add.tileSprite(0, 190, width, 200, 'huddle-mountains').setOrigin(0).setTileScale(0.5);

  const hills = HILLS.map(({ key, pace, top, color, sway, trees }) => {
    const headroom = (trees?.size ?? 0) * 1.5 + sway * 1.4;
    const layerHeight = height - top + headroom;
    const ridge = (x: number) => {
      const turn = (x / width) * Math.PI * 2;
      return headroom + Math.sin(turn) * sway + Math.sin(turn * 3 + 1) * sway * 0.35;
    };
    paint(scene, key, width, layerHeight, (ctx) => {
      if (trees) {
        const margin = trees.size * 0.4;
        for (let x = margin; x < width - margin; x += trees.gap) {
          const size = trees.size * (0.75 + ((x * 7) % 10) / 20);
          drawFir(ctx, x, ridge(x) + 5, size, trees.color, trees.snow);
        }
      }
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, layerHeight);
      for (let x = 0; x <= width; x += 5) ctx.lineTo(x, ridge(x));
      ctx.lineTo(width, layerHeight);
      ctx.fill();
    });
    const sprite = scene.add.tileSprite(0, top - headroom, width, layerHeight, key).setOrigin(0).setTileScale(0.5);
    return { sprite, pace };
  });
  return [{ sprite: mountains, pace: 0.03 }, ...hills];
}

/** A bare tree with one snowy branch for a bird to sit on. The branch top is at the given point. */
function drawPerch(g: Phaser.GameObjects.Graphics, { x, y }: Point, ground: number, berries: boolean, colors: TreeColors): void {
  const trunk = x + 78;
  g.fillStyle(colors.trunk).fillTriangle(trunk - 9, ground + 14, trunk + 9, ground + 14, trunk, y - 150);
  g.lineStyle(4, colors.trunk).lineBetween(trunk, y - 60, trunk + 42, y - 96);
  g.lineStyle(3, colors.trunk).lineBetween(trunk, y - 86, trunk - 30, y - 116);
  g.lineStyle(2, colors.trunk).lineBetween(trunk + 22, y - 79, trunk + 48, y - 78);
  g.lineStyle(7, colors.branch).lineBetween(trunk, y + 8, x - 46, y + 3);
  g.fillStyle(colors.snow).fillRoundedRect(x - 44, y - 3, 108, 6, 3);
  g.lineStyle(3, colors.snow).lineBetween(trunk + 6, y - 68, trunk + 40, y - 97).lineBetween(trunk - 6, y - 95, trunk - 29, y - 118);
  g.fillEllipse(trunk, ground + 16, 58, 14);
  if (berries) {
    [[trunk + 40, y - 86], [trunk + 48, y - 72], [trunk - 28, y - 106]].forEach(([bx, by]) => {
      g.fillStyle(colors.berry).fillCircle(bx, by, 3.6).fillCircle(bx + 6, by + 2, 3.6).fillCircle(bx + 2, by + 7, 3.6);
      g.fillStyle(colors.snow).fillEllipse(bx + 3, by - 3, 12, 5);
    });
  }
}

/** A tall tree leaning over the path, holding a lump of snow that is about to slide off. */
function drawClumpTree(g: Phaser.GameObjects.Graphics, { x }: Clump, ground: number, colors: TreeColors): void {
  const trunk = x + 96;
  const branch = CLUMP_START + 14;
  g.fillStyle(colors.trunk).fillTriangle(trunk - 13, ground + 14, trunk + 13, ground + 14, trunk, -120);
  g.lineStyle(8, colors.branch).lineBetween(trunk, branch + 14, x + 20, branch + 1);
  g.lineStyle(5, colors.branch).lineBetween(x + 24, branch + 2, x - 34, branch - 2);
  g.lineStyle(3, colors.trunk).lineBetween(trunk, 150, trunk + 40, 118);
  g.fillStyle(colors.snow).fillEllipse(trunk, ground + 16, 74, 16);
}

/** Warm light around the sleeping flock, fading out evenly in every direction. */
export function addGlow(scene: Phaser.Scene, { x, y }: Point): Phaser.GameObjects.Image {
  const size = 256;
  paint(scene, 'huddle-glow', size, size, (ctx) => {
    const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    gradient.addColorStop(0, 'rgba(255, 214, 158, 0.42)');
    gradient.addColorStop(0.45, 'rgba(255, 214, 158, 0.2)');
    gradient.addColorStop(1, 'rgba(255, 214, 158, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
  });
  return scene.add.image(x, y, 'huddle-glow').setDisplaySize(720, 290);
}

/** The old tree at the end of the journey, with a branch long enough for everyone. */
function drawHomeTree(g: Phaser.GameObjects.Graphics, y: number, ground: number, colors: TreeColors): void {
  const trunk = HOME.x + 318;
  const tip = HOME.x - 300;
  g.fillStyle(colors.trunk).fillTriangle(trunk - 34, ground + 14, trunk + 34, ground + 14, trunk + 6, -260);
  g.fillStyle(colors.branch).fillTriangle(trunk, y - 2, trunk, y + 26, tip, y + 5);
  g.lineStyle(5, colors.branch).lineBetween(tip, y + 4, trunk, y + 5);
  g.lineStyle(4, colors.branch).lineBetween(tip + 70, y + 8, tip + 28, y + 34);
  g.fillStyle(colors.snow).fillRoundedRect(tip - 2, y - 3, trunk - tip - 6, 7, 3.5);
  g.fillEllipse(trunk, ground + 16, 150, 20);
}

/** The trees along the path. Only the few on screen are drawn, in the current light. */
export class Woods {
  readonly object: Phaser.GameObjects.Graphics;
  private readonly perches: readonly Point[];

  constructor(scene: Phaser.Scene, startX: number, private readonly feet: number, private readonly ground: number) {
    this.object = scene.add.graphics();
    this.perches = [{ x: startX, y: START_HEIGHT }, ...FRIENDS, ...SPARE_PERCHES];
  }

  update(left: number, right: number, light: number): void {
    const g = this.object.clear();
    const colors: TreeColors = {
      trunk: litBy(light, TREE.trunk),
      branch: litBy(light, TREE.branch),
      snow: litBy(light, TREE.snow),
      berry: litBy(light, TREE.berry),
    };
    const onScreen = ({ x }: { x: number }) => x > left - TREE_WIDTH && x < right + TREE_WIDTH;
    CLUMPS.filter(onScreen).forEach((clump) => drawClumpTree(g, clump, this.ground, colors));
    if (right > HOME.x - 330) drawHomeTree(g, HOME.y + this.feet, this.ground, colors);
    this.perches.forEach((perch, i) => {
      if (onScreen(perch)) drawPerch(g, { x: perch.x, y: perch.y + this.feet }, this.ground, i % 3 === 1, colors);
    });
  }
}
