import { chirpPitch, LAYERS, layerLevels, type Moment } from './mix';
import boxUrl from './music/box.mp3?url';
import snowlightUrl from './music/snowlight.mp3?url';
import waltzUrl from './music/waltz.mp3?url';
import warmthUrl from './music/warmth.mp3?url';
import whistleUrl from './music/whistle.mp3?url';

const URLS: Record<(typeof LAYERS)[number], string> = {
  box: boxUrl,
  waltz: waltzUrl,
  warmth: warmthUrl,
  whistle: whistleUrl,
  snowlight: snowlightUrl,
};

const VOLUME = 0.8;
const LOOP = { start: 0.2, length: 32 }; // seconds; the files hold a little extra on each side
const FADE = 1.4; // roughly how long a layer takes to arrive
const MUTE_FADE = 0.05;

export type SoundState = 'waiting' | 'playing' | 'unavailable';

/** Plays the tune in layers, plus small sounds. Browsers only allow this after a key press or tap. */
export class Soundtrack {
  private context?: AudioContext;
  private master?: GainNode;
  private layers: GainNode[] = [];
  private muted = false;
  private moment: Moment = { phase: 'perched', flock: 0 };
  private readonly files: Promise<ArrayBuffer[]>;

  constructor(private readonly onState: (state: SoundState) => void) {
    onState('waiting');
    this.files = Promise.all(
      LAYERS.map(async (layer) => {
        const response = await fetch(URLS[layer]);
        if (!response.ok) throw new Error(`Music file "${layer}" returned ${response.status}`);
        return response.arrayBuffer();
      }),
    );
    // Reported when playback is attempted; this only stops an unhandled warning before then.
    this.files.catch(() => {});
  }

  /** Call from a key press or tap. Safe to call again and again. */
  unlock(): void {
    if (this.context) {
      if (this.context.state !== 'running' && !document.hidden) this.resume();
      return;
    }
    try {
      this.context = new AudioContext();
    } catch (error) {
      this.giveUp(error);
      return;
    }
    this.master = new GainNode(this.context, { gain: this.muted ? 0 : VOLUME });
    this.master.connect(this.context.destination);
    this.resume();
    this.startMusic(this.context, this.master).catch((error) => this.giveUp(error));
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.context) this.master?.gain.setTargetAtTime(muted ? 0 : VOLUME, this.context.currentTime, MUTE_FADE);
  }

  update(moment: Moment): void {
    this.moment = moment;
    const { context } = this;
    if (!context) return;
    layerLevels(moment).forEach((level, i) => this.layers[i]?.gain.setTargetAtTime(level, context.currentTime, FADE / 3));
  }

  /** Three quick, rolling notes, like the bird's own call. */
  chirp(flock: number): void {
    const { context, master } = this;
    if (!context || !master) return;
    const pitch = chirpPitch(flock);
    [0, 0.085, 0.15].forEach((delay, i) => {
      const at = context.currentTime + delay;
      const voice = new OscillatorNode(context, { type: 'sine', frequency: pitch });
      const volume = new GainNode(context, { gain: 0 });
      voice.frequency.setValueAtTime(pitch * (i === 0 ? 1.19 : 1.09), at);
      voice.frequency.exponentialRampToValueAtTime(pitch, at + 0.045);
      volume.gain.setValueAtTime(0, at);
      volume.gain.linearRampToValueAtTime(0.13, at + 0.008);
      volume.gain.exponentialRampToValueAtTime(0.0001, at + (i === 2 ? 0.26 : 0.075));
      voice.connect(volume).connect(master);
      voice.start(at);
      voice.stop(at + 0.3);
    });
  }

  /** A soft pat of snow. */
  puff(): void {
    const { context, master } = this;
    if (!context || !master) return;
    const buffer = new AudioBuffer({ length: context.sampleRate * 0.35, sampleRate: context.sampleRate });
    buffer.copyToChannel(Float32Array.from({ length: buffer.length }, () => Math.random() * 2 - 1), 0);
    const at = context.currentTime;
    const noise = new AudioBufferSourceNode(context, { buffer });
    const filter = new BiquadFilterNode(context, { type: 'lowpass', frequency: 1400 });
    filter.frequency.exponentialRampToValueAtTime(260, at + 0.3);
    const volume = new GainNode(context, { gain: 0.22 });
    volume.gain.setValueAtTime(0.22, at);
    volume.gain.exponentialRampToValueAtTime(0.0001, at + 0.33);
    noise.connect(filter).connect(volume).connect(master);
    noise.start(at);
  }

  /** Quiet while the page is in the background. */
  pause(): void {
    this.context?.suspend().catch((error) => console.warn('Could not pause the sound', error));
  }

  resume(): void {
    this.context?.resume().catch((error) => console.warn('Could not resume the sound', error));
  }

  destroy(): void {
    this.context?.close().catch((error) => console.warn('Could not close the sound', error));
    this.context = undefined;
  }

  private async startMusic(context: AudioContext, master: GainNode): Promise<void> {
    const files = await this.files;
    const buffers = await Promise.all(files.map((file) => context.decodeAudioData(file)));
    if (this.context !== context) return; // the game closed while loading
    const levels = layerLevels(this.moment);
    const at = context.currentTime + 0.05;
    this.layers = buffers.map((buffer, i) => {
      const volume = new GainNode(context, { gain: 0 });
      volume.gain.setTargetAtTime(levels[i], at, 0.15);
      const source = new AudioBufferSourceNode(context, {
        buffer,
        loop: true,
        loopStart: LOOP.start,
        loopEnd: LOOP.start + LOOP.length,
      });
      source.connect(volume).connect(master);
      source.start(at);
      return volume;
    });
    this.onState('playing');
  }

  /** The game is just as playable in silence. */
  private giveUp(error: unknown): void {
    console.warn('The music could not play', error);
    this.onState('unavailable');
  }
}
