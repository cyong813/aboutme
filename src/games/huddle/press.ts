import type Phaser from 'phaser';

/** Whether the player is pressing: a finger, the main mouse button, or the space bar. */
export class Press {
  private readonly space?: Phaser.Input.Keyboard.Key;
  private tapped = false; // catches a tap that starts and ends between two frames

  constructor(private readonly scene: Phaser.Scene) {
    const noteTap = () => {
      this.tapped = true;
    };
    const notePointer = (pointer: Phaser.Input.Pointer) => {
      if (this.isOnGame(pointer)) noteTap();
    };
    this.space = scene.input.keyboard?.addKey('SPACE');
    this.space?.on('down', noteTap);
    scene.input.on('pointerdown', notePointer);
    // The edges around the picture in fullscreen count too.
    scene.input.on('pointerdownoutside', notePointer);
  }

  /** Call once per frame. */
  read(): boolean {
    const pressing = this.tapped || this.isOnGame(this.scene.input.activePointer) || Boolean(this.space?.isDown);
    this.tapped = false;
    return pressing;
  }

  /** Phaser hears presses on the whole page, including links and the mute button. */
  private isOnGame({ primaryDown, downElement }: Phaser.Input.Pointer): boolean {
    if (!primaryDown || !(downElement instanceof Element)) return false;
    const stage = this.scene.game.canvas.parentElement;
    return Boolean(stage?.contains(downElement)) && !downElement.closest('button');
  }
}
