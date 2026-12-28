import Phaser from 'phaser';

// Keep these the same as width and height in game.json.
export const GAME_WIDTH = 750;
export const GAME_HEIGHT = 500;

const MARGIN = 60;
const CATCH_DISTANCE = 34;
const FOLLOW_SPEED = 0.006;
const KEY_SPEED = 0.35;
const COLORS = { hillBack: 0x48604f, hillFront: 0x394d40, moon: 0xf3e6c4, light: 0xf6d98b, wing: 0xf7efe0, body: 0xc9b494 };

/** A deliberately small game: move the moth, touch the light, the light moves on. */
export class LanternMothScene extends Phaser.Scene {
  private moth!: Phaser.GameObjects.Container;
  private light!: Phaser.GameObjects.Container;
  private scoreText!: Phaser.GameObjects.Text;
  private keys?: Record<'up' | 'down' | 'left' | 'right', Phaser.Input.Keyboard.Key>;
  private target = new Phaser.Math.Vector2(GAME_WIDTH / 4, GAME_HEIGHT / 2);
  private score = 0;

  constructor(private readonly onScore: (score: number) => void) {
    super('lantern-moth');
  }

  create(): void {
    this.drawBackground();
    this.light = this.createLight(GAME_WIDTH / 2, GAME_HEIGHT / 2);
    this.moth = this.createMoth(this.target.x, this.target.y);
    this.scoreText = this.add
      .text(GAME_WIDTH - 24, 20, '0', { fontFamily: 'Georgia, serif', fontSize: '30px', color: '#f7efe0' })
      .setOrigin(1, 0);

    this.keys = this.input.keyboard?.addKeys({ up: 'UP', down: 'DOWN', left: 'LEFT', right: 'RIGHT' }) as typeof this.keys;
    const follow = (pointer: Phaser.Input.Pointer) => this.target.set(pointer.x, pointer.y);
    this.input.on('pointermove', follow);
    this.input.on('pointerdown', follow);
    this.onScore(this.score);
  }

  update(_time: number, delta: number): void {
    this.applyKeys(delta);

    const ease = 1 - Math.exp(-FOLLOW_SPEED * delta);
    const x = Phaser.Math.Linear(this.moth.x, this.target.x, ease);
    const y = Phaser.Math.Linear(this.moth.y, this.target.y, ease);
    this.moth.setPosition(x, y).setRotation(Phaser.Math.Clamp((this.target.x - x) / 300, -0.5, 0.5));

    if (Phaser.Math.Distance.BetweenPoints(this.moth, this.light) < CATCH_DISTANCE) this.catchLight();
  }

  private applyKeys(delta: number): void {
    if (!this.keys) return;
    const step = KEY_SPEED * delta;
    const dx = Number(this.keys.right.isDown) - Number(this.keys.left.isDown);
    const dy = Number(this.keys.down.isDown) - Number(this.keys.up.isDown);
    this.target.set(
      Phaser.Math.Clamp(this.target.x + dx * step, 0, GAME_WIDTH),
      Phaser.Math.Clamp(this.target.y + dy * step, 0, GAME_HEIGHT),
    );
  }

  private catchLight(): void {
    this.score += 1;
    this.scoreText.setText(String(this.score));
    this.onScore(this.score);
    this.light.setPosition(
      Phaser.Math.Between(MARGIN, GAME_WIDTH - MARGIN),
      Phaser.Math.Between(MARGIN, GAME_HEIGHT - MARGIN * 2),
    );
  }

  private drawBackground(): void {
    this.add.circle(590, 105, 46, COLORS.moon);
    this.add.ellipse(220, 520, 900, 270, COLORS.hillBack);
    this.add.ellipse(620, 540, 800, 240, COLORS.hillFront);
  }

  private createLight(x: number, y: number): Phaser.GameObjects.Container {
    const glow = this.add.circle(0, 0, 24, COLORS.light, 0.2);
    const light = this.add.container(x, y, [glow, this.add.circle(0, 0, 9, COLORS.light)]);
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.tweens.add({ targets: glow, scale: 1.4, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
    return light;
  }

  private createMoth(x: number, y: number): Phaser.GameObjects.Container {
    const left = this.add.ellipse(-18, -6, 42, 26, COLORS.wing).setRotation(0.45);
    const right = this.add.ellipse(18, -6, 42, 26, COLORS.wing).setRotation(-0.45);
    const body = this.add.ellipse(0, 0, 9, 32, COLORS.body);
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.tweens.add({ targets: [left, right], scaleX: 0.6, duration: 130, yoyo: true, repeat: -1 });
    }
    return this.add.container(x, y, [left, right, body]);
  }
}
