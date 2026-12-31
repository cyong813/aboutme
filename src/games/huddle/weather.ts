import Phaser from 'phaser';
import { CLUMP_START, clumpHeight, gustLeft, GUSTS, isShaking, type Clump, type Gust } from './hazards';
import { TUNING, type Point } from './journey';

const FLAKES = 150;
const LIGHT_SNOW = 0.3; // share of the flakes falling at the start of the journey
const STREAKS = 36;
const STREAK_SPEED = 330;

/** Snow in the air. It thickens as the journey goes on. */
export class Snowfall {
  private readonly flakes: { dot: Phaser.GameObjects.Arc; depth: number }[];

  constructor(scene: Phaser.Scene, private readonly width: number, private readonly height: number, calm: boolean) {
    this.flakes = Array.from({ length: calm ? FLAKES / 3 : FLAKES }, () => {
      const depth = Phaser.Math.FloatBetween(0.35, 1);
      const dot = scene.add.circle(Math.random() * width, Math.random() * height, depth * 2.6, 0xffffff, 0.35 + depth * 0.5);
      return { dot, depth };
    });
  }

  update(progress: number, flying: boolean, seconds: number): void {
    const falling = this.flakes.length * (LIGHT_SNOW + (1 - LIGHT_SNOW) * progress);
    const drift = flying ? TUNING.speed : 12;
    this.flakes.forEach(({ dot, depth }, i) => {
      dot.x = Phaser.Math.Wrap(dot.x - drift * depth * seconds, -5, this.width + 5);
      dot.y = Phaser.Math.Wrap(dot.y + (42 + progress * 26) * depth * seconds, -5, this.height + 5);
      // Flakes start or stop only while off the top, so none pop in or out.
      if (dot.y < 0) dot.setVisible(i < falling);
      else if (i >= falling && progress === 0) dot.setVisible(false);
    });
  }
}

/** Curling lines that show where the wind is blowing. */
export class GustView {
  private readonly graphics: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene) {
    this.graphics = scene.add.graphics();
  }

  get object(): Phaser.GameObjects.Graphics {
    return this.graphics;
  }

  update(leaderX: number, screenWidth: number, time: number): void {
    this.graphics.clear();
    GUSTS.map((gust) => ({ gust, start: gustLeft(gust, leaderX) }))
      .filter(({ gust, start }) => start < leaderX + screenWidth && start + gust.length > leaderX - screenWidth)
      .forEach(({ gust, start }) => this.drawGust(gust, start, time));
  }

  private drawGust(gust: Gust, start: number, time: number): void {
    const g = this.graphics;
    // A few overlapping layers give the ribbon a soft edge.
    [1, 0.8, 0.6, 0.4].forEach((size) => {
      g.fillStyle(0xffffff, 0.035).fillEllipse(start + gust.length / 2, gust.y, gust.length * (0.7 + size * 0.4), gust.height * size);
    });
    for (let i = 0; i < STREAKS; i++) {
      const length = 46 + ((i * 37) % 60);
      const room = gust.length - length;
      const travelled = (time / 1000) * STREAK_SPEED * (0.75 + (i % 5) * 0.12) + i * 97;
      const along = (travelled % room) / room;
      const left = start + room * (1 - along);
      const y = gust.y + (((i * 0.618) % 1) - 0.5) * gust.height * 0.86;
      const slope = Math.sign(gust.push) * 9;
      g.lineStyle(i % 3 === 0 ? 3 : 2, 0xffffff, 0.75 * Math.sin(along * Math.PI));
      g.beginPath();
      for (let step = 0; step <= 8; step++) {
        const t = step / 8;
        const px = left + length * t;
        const py = y + slope * (0.5 - t) * 2 + Math.sin(t * Math.PI * 2 + i) * 4;
        if (step === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.strokePath();
    }
  }
}

/** One lump of snow: resting, shaking, falling, then gone in a puff. */
export class ClumpView {
  readonly object: Phaser.GameObjects.Container;

  constructor(private readonly scene: Phaser.Scene, readonly clump: Clump) {
    const lump = scene.add.graphics();
    lump.fillStyle(0xd3dfea).fillEllipse(0, 5, 56, 24);
    lump.fillStyle(0xfbfdff).fillEllipse(-11, 0, 34, 24).fillEllipse(10, -2, 38, 28).fillEllipse(0, 3, 50, 18);
    this.object = scene.add.container(clump.x, CLUMP_START, lump);
  }

  reset(gone: boolean): void {
    this.object.setVisible(!gone).setPosition(this.clump.x, CLUMP_START);
  }

  /** Returns where the snow burst, on the frame that it does. */
  update(leaderX: number, hit: boolean): Point | undefined {
    if (!this.object.visible) return undefined;
    const y = clumpHeight(this.clump, leaderX);
    const shake = isShaking(this.clump, leaderX) ? Math.sin(this.scene.time.now / 28) * 2.6 : 0;
    this.object.setPosition(this.clump.x + shake, y);
    if (!hit && y < TUNING.ground + 24) return undefined;
    this.object.setVisible(false);
    return { x: this.clump.x, y };
  }
}

/** A soft burst of snow. */
export function addPuff(scene: Phaser.Scene, parent: Phaser.GameObjects.Container, { x, y }: Point, count = 14): void {
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + Math.random();
    const distance = Phaser.Math.Between(16, 46);
    const dot = scene.add.circle(x, y, Phaser.Math.FloatBetween(2, 5), 0xffffff, 0.95);
    parent.add(dot);
    scene.tweens.add({
      targets: dot,
      x: x + Math.cos(angle) * distance,
      y: y + Math.sin(angle) * distance * 0.7 + 12,
      alpha: 0,
      scale: 0.4,
      duration: Phaser.Math.Between(420, 760),
      ease: 'Cubic.easeOut',
      onComplete: () => dot.destroy(),
    });
  }
}
