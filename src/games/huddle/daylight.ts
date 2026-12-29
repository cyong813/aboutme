import type Phaser from 'phaser';
import { paint } from './paint';

/** Afternoon, dusk, night: the sky from top to bottom, and the light that falls on the snow. */
const HOURS = [
  { key: 'huddle-afternoon', at: 0.25, sky: ['#8fa9c4', '#b4c6d8', '#dde6ee'], light: 0xffffff },
  { key: 'huddle-dusk', at: 0.62, sky: ['#6a74ad', '#ab93bf', '#f0c0b2'], light: 0xcfc3e4 },
  { key: 'huddle-night', at: 0.95, sky: ['#1f2f6b', '#33498f', '#5670b0'], light: 0x7488bd },
] as const;

const STARS = 46;

/** How strongly each hour shows at this point in the journey. The first is always solid underneath. */
export function hourStrengths(progress: number): number[] {
  return HOURS.map(({ at }, i) => {
    if (i === 0) return 1;
    const previous = HOURS[i - 1].at;
    return Math.min(1, Math.max(0, (progress - previous) / (at - previous)));
  });
}

export function mixColors(from: number, to: number, amount: number): number {
  return [16, 8, 0].reduce((color, shift) => {
    const a = (from >> shift) & 255;
    const b = (to >> shift) & 255;
    return color | (Math.round(a + (b - a) * amount) << shift);
  }, 0);
}

/** What a surface of this color looks like under the given light. */
export function litBy(light: number, color: number): number {
  return [16, 8, 0].reduce(
    (lit, shift) => lit | (Math.round((((color >> shift) & 255) * ((light >> shift) & 255)) / 255) << shift),
    0,
  );
}

export function lightAt(progress: number): number {
  const [, dusk, night] = hourStrengths(progress);
  return mixColors(mixColors(HOURS[0].light, HOURS[1].light, dusk), HOURS[2].light, night);
}

/** The sky behind everything. */
export class Sky {
  private readonly skies: Phaser.GameObjects.Image[];
  private readonly nightLights: Phaser.GameObjects.Container;

  constructor(scene: Phaser.Scene, width: number, height: number) {
    this.skies = HOURS.map(({ key, sky }) => {
      paint(scene, key, width, height, (ctx) => {
        const gradient = ctx.createLinearGradient(0, 0, 0, height * 0.8);
        sky.forEach((color, i) => gradient.addColorStop(i / (sky.length - 1), color));
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, width, height);
      });
      return scene.add.image(0, 0, key).setOrigin(0).setScale(0.5);
    });

    const stars = Array.from({ length: STARS }, (_, i) =>
      scene.add.circle((i * 163) % width, (i * 71) % 230, 0.7 + (i % 3) * 0.45, 0xffffff, 0.5 + (i % 4) * 0.12),
    );
    const moon = [
      scene.add.circle(640, 88, 58, 0xfff6dc, 0.1),
      scene.add.circle(640, 88, 42, 0xfff6dc, 0.16),
      scene.add.circle(640, 88, 28, 0xfff6dc),
    ];
    this.nightLights = scene.add.container(0, 0, [...stars, ...moon]);
  }

  update(progress: number): void {
    const strengths = hourStrengths(progress);
    this.skies.forEach((sky, i) => sky.setAlpha(strengths[i]));
    this.nightLights.setAlpha(strengths[2]);
  }
}
