import Phaser from 'phaser';
import { readBest, saveBest } from './best';
import birdsUrl from './birds.png?url';
import { lightAt, mixColors, Sky } from './daylight';
import { createEnding, endingAt, endingMessage, HOME, panAt, type Ending, type EndingStage } from './ending';
import { CLUMPS } from './hazards';
import { FRIENDS, JOURNEY_LENGTH, START_HEIGHT, TUNING } from './journey';
import { Press } from './press';
import { addGlow, addLandscape, Woods } from './scenery';
import { addPuff, ClumpView, GustView, Snowfall } from './weather';
import { createWorld, flockPositions, stepWorld, waitingPosition, type World } from './world';

// Keep these the same as width and height in game.json.
export const GAME_WIDTH = 750;
export const GAME_HEIGHT = 500;
/** The canvas is drawn at twice the game's size so it looks sharp when scaled up. */
export const SHARPNESS = 2;

const BIRD_SCALE = 0.3;
const FEET = 77 * BIRD_SCALE; // from the middle of a bird down to its feet
const LEADER_X = { alone: 230, perFollower: 18 };
const RESTART_DELAY = 1.2; // seconds after everyone is asleep
const FONT = 'Iowan Old Style, Palatino, Georgia, serif';
const TURN_SHIFT = 49 * BIRD_SCALE; // the body is off-centre in its frame, so turning around needs a nudge
const TEXT_COLOR = { day: '#33415a', night: '#f3f6fc' };
const BIRD_GLOW = 0.55; // how much of the evening light the birds ignore, so they stay easy to see

const ANIMATIONS = [
  { key: 'idle', frames: [0, 1, 0, 3, 0, 1, 2, 0], frameRate: 3 },
  { key: 'walk', frames: [4, 5, 6, 7], frameRate: 8 },
  { key: 'glide', frames: [13, 13, 13, 12, 13, 14], frameRate: 7 },
  { key: 'flap', frames: [12, 13, 14, 15], frameRate: 18 },
  { key: 'sleep', frames: [16], frameRate: 1 },
] as const;
type AnimationKey = (typeof ANIMATIONS)[number]['key'];

export interface Status {
  phase: World['phase'] | EndingStage;
  flock: number;
  message: string; // the words on screen, for people who can't see them
}

export class HuddleScene extends Phaser.Scene {
  private world: World;
  private sky!: Sky;
  private landscape: ReturnType<typeof addLandscape> = [];
  private woods!: Woods;
  private layer!: Phaser.GameObjects.Container; // birds and falling things
  private gusts!: GustView;
  private clumps: ClumpView[] = [];
  private snowfall!: Snowfall;
  private leader!: Phaser.GameObjects.Sprite;
  private friends: Phaser.GameObjects.Sprite[] = [];
  private glow!: Phaser.GameObjects.Image;
  private message!: Phaser.GameObjects.Text;
  private hint!: Phaser.GameObjects.Text;
  private press?: Press; // set once the scene is ready to play
  private leaderX = LEADER_X.alone;
  private ending?: { plan: Ending; seconds: number; stage: EndingStage; pan: number };
  private waitForRelease = false;
  private readonly calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(
    private readonly onStatus: (status: Status) => void,
    private readonly onLoaded: (error?: Error) => void,
    private readonly startX = 0,
  ) {
    super('huddle');
    this.world = createWorld(startX);
  }

  preload(): void {
    this.load.spritesheet('birds', birdsUrl, { frameWidth: 208, frameHeight: 176 });
  }

  create(): void {
    if (!this.textures.exists('birds')) {
      this.onLoaded(new Error('The bird pictures could not be loaded'));
      return;
    }
    this.cameras.main.setZoom(SHARPNESS).centerOn(GAME_WIDTH / 2, GAME_HEIGHT / 2);
    ANIMATIONS.forEach(({ key, frames, frameRate }) => {
      if (this.anims.exists(key)) return;
      this.anims.create({ key, frameRate, repeat: -1, frames: this.anims.generateFrameNumbers('birds', { frames: [...frames] }) });
    });

    this.drawWoods();
    this.friends = FRIENDS.map((friend) => this.createBird(friend.x, friend.y, friend.id));
    this.leader = this.createBird(0, START_HEIGHT, 0);
    this.snowfall = new Snowfall(this, GAME_WIDTH, GAME_HEIGHT, this.calm);

    this.message = this.addText(84, 25);
    this.hint = this.addText(124, 17);
    this.press = new Press(this);
    this.begin();
    this.onLoaded();
  }

  update(_time: number, delta: number): void {
    if (!this.press) return;
    const holding = this.press.read();
    if (!holding) this.waitForRelease = false;
    const pressing = holding && !this.waitForRelease;
    const seconds = Math.min(delta, 50) / 1000;

    if (this.ending) this.continueEnding(this.ending, pressing, seconds);
    else this.fly(pressing, delta);
    this.draw(holding, seconds);
  }

  private fly(pressing: boolean, delta: number): void {
    const before = this.world;
    this.world = stepWorld(before, pressing, delta);
    const { flock, bumps, phase } = this.world;
    if (flock.length > before.flock.length) this.greet(flock[flock.length - 1].id);
    if (bumps.length > before.bumps.length) this.startle();
    if (phase !== before.phase) {
      if (phase === 'flying') this.tweens.add({ targets: this.message, alpha: 0, duration: 900, delay: 1200 });
      else this.startEnding();
    }
    if (phase !== before.phase || flock.length !== before.flock.length) this.report();
  }

  private begin(): void {
    this.world = createWorld(this.startX);
    this.ending = undefined;
    this.waitForRelease = true;
    this.leaderX = LEADER_X.alone + LEADER_X.perFollower * this.world.flock.length;
    this.clumps.forEach((view) => view.reset(view.clump.x < this.startX));
    [...this.friends, this.leader].forEach((bird) => {
      bird.setFlipX(false).setScale(BIRD_SCALE);
      this.layer.bringToTop(bird);
    });
    this.tweens.killTweensOf([this.message, this.hint, this.glow]);
    this.glow.setAlpha(0);
    this.hint.setAlpha(0);
    this.message.setColor(TEXT_COLOR.day).setText('Hold to flutter up\nLet go to glide').setAlpha(1);
    this.report();
  }

  private startEnding(): void {
    const plan = createEnding(this.world);
    this.ending = { plan, seconds: 0, stage: 'landing', pan: this.leaderX - this.world.x - (GAME_WIDTH / 2 - HOME.x) };
    this.waitForRelease = true; // still holding from the flight is not a wish to fly again
    this.tweens.killTweensOf([this.message, ...this.friends]);
    this.message.setAlpha(0);
    // Birds nearer the middle sit behind, so every face in the row can be seen.
    this.endingSprites()
      .map((bird, i) => ({ bird, place: Math.abs(plan.arrivals[i].place) }))
      .toSorted((a, b) => a.place - b.place)
      .forEach(({ bird }) => this.layer.bringToTop(bird));
  }

  private continueEnding(ending: NonNullable<typeof this.ending>, pressing: boolean, seconds: number): void {
    ending = { ...ending, seconds: ending.seconds + seconds };
    if (pressing && ending.seconds > ending.plan.sleepsAt + RESTART_DELAY) {
      this.begin();
      return;
    }
    const { stage } = endingAt(ending.plan, ending.seconds);
    const changed = stage !== ending.stage;
    this.ending = { ...ending, stage };
    if (!changed) return;
    if (stage === 'settling') this.tweens.add({ targets: this.glow, alpha: 1, duration: 1800 });
    if (stage === 'asleep') this.sayGoodnight();
    this.report();
  }

  private sayGoodnight(): void {
    const birds = this.world.flock.length + 1;
    const { title, note } = endingMessage(birds, readBest());
    saveBest(birds);
    this.message.setColor(TEXT_COLOR.night).setText(title).setAlpha(0);
    this.hint.setColor(TEXT_COLOR.night).setText([note, 'Press to fly again'].filter(Boolean).join('\n'));
    this.tweens.add({ targets: this.message, alpha: 1, duration: 900 });
    this.tweens.add({ targets: this.hint, alpha: 0.85, duration: 900, delay: RESTART_DELAY * 1000 });
  }

  /** The leader, then the flock in line order, matching the order of arrivals. */
  private endingSprites(): Phaser.GameObjects.Sprite[] {
    return [this.leader, ...this.world.flock.map(({ id }) => this.friends[id])];
  }

  private report(): void {
    const { phase, flock } = this.world;
    const message = this.ending && this.ending.stage !== 'asleep' ? '' : [this.message.text, this.ending ? this.hint.text : ''].join('\n').trim();
    this.onStatus({ phase: this.ending?.stage ?? phase, flock: flock.length, message });
  }

  private addText(y: number, size: number): Phaser.GameObjects.Text {
    return this.add
      .text(GAME_WIDTH / 2, y, '', { fontFamily: FONT, fontSize: `${size}px`, color: TEXT_COLOR.day, align: 'center', lineSpacing: 6 })
      .setOrigin(0.5, size > 20 ? 0.5 : 0)
      .setResolution(SHARPNESS);
  }

  private createBird(x: number, y: number, seed: number): Phaser.GameObjects.Sprite {
    const bird = this.add.sprite(x, y, 'birds').setScale(BIRD_SCALE);
    this.layer.add(bird);
    // Start each bird at a different moment so the flock never moves in step.
    bird.play({ key: 'idle', startFrame: (seed * 3) % 8 });
    return bird;
  }

  private pose(bird: Phaser.GameObjects.Sprite, key: AnimationKey): void {
    if (bird.anims.getName() !== key) bird.play({ key, startFrame: key === 'sleep' ? 0 : Phaser.Math.Between(0, 3) });
  }

  /** A new friend puffs up for a moment as it joins. */
  private greet(id: number): void {
    this.tweens.add({ targets: this.friends[id], scale: BIRD_SCALE * 1.25, duration: 160, yoyo: true, ease: 'Sine.easeOut' });
  }

  /** Something knocked the line: a puff of snow, and a wobble for the leader. */
  private startle(): void {
    addPuff(this, this.layer, { x: this.world.x, y: this.world.bird.y - 12 });
    if (!this.calm) this.cameras.main.shake(160, 0.0025);
  }

  private draw(holding: boolean, seconds: number): void {
    const { world, ending } = this;
    const pan = ending ? panAt(ending.pan, ending.seconds) : 0;
    if (!ending) {
      // The leader moves across the screen as the line grows, to keep everyone in view.
      const wantedX = LEADER_X.alone + LEADER_X.perFollower * world.flock.length;
      this.leaderX = Phaser.Math.Linear(this.leaderX, wantedX, 1 - Math.exp(-1.2 * seconds));
    }
    this.layer.x = this.leaderX - world.x - pan;
    this.woods.object.x = this.layer.x;
    this.landscape.forEach(({ sprite, pace }) => {
      sprite.tilePositionX = (world.x + pan) * pace * 2;
    });
    this.drawWeather(seconds);

    world.waiting.forEach((bird) => {
      const { x, y } = waitingPosition(bird, world.time);
      this.place(bird.id, x, y, x === bird.perch.x ? 'idle' : 'flap');
    });
    if (ending) this.drawEnding(ending.plan, ending.seconds);
    else this.drawFlight(holding);
  }

  private drawFlight(holding: boolean): void {
    const { world } = this;
    this.leader.setPosition(world.x, world.bird.y);
    this.leader.setRotation(world.phase === 'flying' ? Phaser.Math.Clamp(world.bird.vy / 700, -0.22, 0.2) : 0);
    this.pose(this.leader, this.leaderPose(holding));

    const line = flockPositions(world);
    world.flock.forEach(({ id }, index) => {
      const { x, y } = line[index];
      const climbing = y < this.friends[id].y - 0.4;
      const walking = y >= TUNING.ground - 1;
      this.place(id, x, y, world.phase !== 'flying' ? 'idle' : walking ? 'walk' : climbing ? 'flap' : 'glide');
    });
  }

  private drawEnding(plan: Ending, seconds: number): void {
    const { birds, stage } = endingAt(plan, seconds);
    const sprites = this.endingSprites();
    birds.forEach(({ x, y, pose, facesLeft, puff }, i) => {
      const breath = stage === 'asleep' && !this.calm ? Math.sin(seconds * 1.7 + i * 0.9) * 0.014 : 0;
      const scale = BIRD_SCALE * puff;
      sprites[i]
        .setRotation(0)
        .setFlipX(facesLeft)
        .setScale(scale, scale * (1 + breath))
        // Growing from the feet, not the middle, keeps everyone standing on the branch.
        .setPosition(x + (facesLeft ? TURN_SHIFT : 0), y - FEET * (puff * (1 + breath) - 1));
      this.pose(sprites[i], pose);
    });
  }

  private place(id: number, x: number, y: number, pose: AnimationKey): void {
    this.friends[id].setPosition(x, y);
    this.pose(this.friends[id], pose);
  }

  private drawWeather(seconds: number): void {
    const { world } = this;
    const progress = Phaser.Math.Clamp(world.x / JOURNEY_LENGTH, 0, 1);
    const light = lightAt(progress);
    this.sky.update(progress);
    this.landscape.forEach(({ sprite }) => sprite.setTint(light));
    this.woods.update(-this.layer.x, GAME_WIDTH - this.layer.x, light);
    const birdLight = mixColors(light, 0xffffff, BIRD_GLOW);
    [this.leader, ...this.friends].forEach((bird) => bird.setTint(birdLight));

    this.gusts.update(world.x, GAME_WIDTH, this.time.now);
    this.clumps.forEach((view) => {
      const burst = view.update(world.x, world.bumps.includes(view.clump.id));
      if (burst) addPuff(this, this.layer, burst);
    });
    this.snowfall.update(progress, world.phase === 'flying', seconds);
  }

  private leaderPose(holding: boolean): AnimationKey {
    if (this.world.phase !== 'flying') return 'idle';
    if (this.world.bird.y >= TUNING.ground) return 'walk';
    return holding ? 'flap' : 'glide';
  }

  /** Everything behind the birds, from the sky forward. */
  private drawWoods(): void {
    this.sky = new Sky(this, GAME_WIDTH, GAME_HEIGHT);
    this.landscape = addLandscape(this, GAME_WIDTH, GAME_HEIGHT);
    this.woods = new Woods(this, this.startX, FEET, TUNING.ground + FEET);

    this.gusts = new GustView(this);
    this.clumps = CLUMPS.map((clump) => new ClumpView(this, clump));
    this.glow = addGlow(this, HOME);
    this.layer = this.add.container(0, 0, [this.glow, this.gusts.object, ...this.clumps.map((view) => view.object)]);
  }
}
