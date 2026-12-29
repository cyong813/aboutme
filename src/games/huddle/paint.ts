import type Phaser from 'phaser';

/** Draws a texture once at double size, so it stays sharp on high-resolution screens. */
export function paint(
  scene: Phaser.Scene,
  key: string,
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
): void {
  if (scene.textures.exists(key)) return;
  const texture = scene.textures.createCanvas(key, width * 2, height * 2);
  if (!texture) throw new Error(`Could not create the "${key}" texture`);
  const ctx = texture.getContext();
  ctx.scale(2, 2);
  draw(ctx);
  texture.refresh();
}
