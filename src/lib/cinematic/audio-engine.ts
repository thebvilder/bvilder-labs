import type { ChapterWeights } from "./chapters";

/**
 * Original Web Audio API generative ambient soundscape for BVILDER LABS.
 * - Zero copyrighted recordings or external audio assets.
 * - Muted initially; initializes AudioContext strictly on explicit user gesture.
 * - Progresses smoothly from near-silence (Genesis) -> soft resonances (Intelligence)
 *   -> subtle computational textures (Engineering) -> warm harmonic resolution (Beyond).
 */
export class GenerativeAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private genesisGain: GainNode | null = null;
  private intelligenceGain: GainNode | null = null;
  private engineeringGain: GainNode | null = null;
  private beyondGain: GainNode | null = null;
  private oscillators: OscillatorNode[] = [];
  private muted = true;
  private disposed = false;

  public isMuted(): boolean {
    return this.muted;
  }

  private ensureContext(): boolean {
    if (this.disposed || typeof window === "undefined") return false;
    if (this.ctx) return true;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return false;

    const ctx = new AudioCtx();
    const master = ctx.createGain();
    master.gain.value = 0.0001;
    master.connect(ctx.destination);

    // Master gentle lowpass warmth
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 1150;
    filter.Q.value = 0.7;
    filter.connect(master);

    // 1. Genesis — Near-silence warm sub-fundamental (55 Hz + 110 Hz)
    const genesisGain = ctx.createGain();
    genesisGain.gain.value = 0.05;
    genesisGain.connect(filter);
    this.addOsc(ctx, "sine", 55, genesisGain, 0.55);
    this.addOsc(ctx, "sine", 110, genesisGain, 0.25);

    // 2. Intelligence — Subtle fifth harmonic glass resonances (220 Hz, 329.63 Hz)
    const intelligenceGain = ctx.createGain();
    intelligenceGain.gain.value = 0.0001;
    intelligenceGain.connect(filter);
    this.addOsc(ctx, "sine", 220, intelligenceGain, 0.22);
    this.addOsc(ctx, "triangle", 329.63, intelligenceGain, 0.11);

    // 3. Engineering — Subtle computational clock modulation (164.81 Hz + gentle LFO)
    const engineeringGain = ctx.createGain();
    engineeringGain.gain.value = 0.0001;
    engineeringGain.connect(filter);

    const pulseMod = ctx.createGain();
    pulseMod.gain.value = 0.18;
    pulseMod.connect(engineeringGain);

    const lfo = ctx.createOscillator();
    lfo.type = "sine";
    lfo.frequency.value = 2.0; // Subtle 120 BPM computational pulse
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.value = 0.06;
    lfo.connect(lfoDepth);
    lfoDepth.connect(pulseMod.gain);
    lfo.start();
    this.oscillators.push(lfo);

    this.addOsc(ctx, "triangle", 164.81, pulseMod, 0.28);
    this.addOsc(ctx, "sine", 440, pulseMod, 0.07);

    // 4. Beyond — Restrained open major-ninth resolution (110, 164.81, 246.94, 277.18 Hz)
    const beyondGain = ctx.createGain();
    beyondGain.gain.value = 0.0001;
    beyondGain.connect(filter);
    this.addOsc(ctx, "sine", 110, beyondGain, 0.24);
    this.addOsc(ctx, "sine", 164.81, beyondGain, 0.18);
    this.addOsc(ctx, "sine", 246.94, beyondGain, 0.11);
    this.addOsc(ctx, "sine", 277.18, beyondGain, 0.09);

    this.ctx = ctx;
    this.masterGain = master;
    this.genesisGain = genesisGain;
    this.intelligenceGain = intelligenceGain;
    this.engineeringGain = engineeringGain;
    this.beyondGain = beyondGain;

    return true;
  }

  private addOsc(
    ctx: AudioContext,
    type: OscillatorType,
    frequency: number,
    destination: AudioNode,
    volume: number
  ) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = frequency;
    gain.gain.value = volume;
    osc.connect(gain);
    gain.connect(destination);
    osc.start();
    this.oscillators.push(osc);
  }

  public async setMuted(nextMuted: boolean): Promise<boolean> {
    this.muted = nextMuted;
    if (!nextMuted) {
      const ok = this.ensureContext();
      if (!ok || !this.ctx || !this.masterGain) {
        this.muted = true;
        return false;
      }

      // iOS Safari unlock: trigger a 1-sample silent buffer synchronously in user gesture
      try {
        const silentBuffer = this.ctx.createBuffer(1, 1, 22050);
        const unlockSource = this.ctx.createBufferSource();
        unlockSource.buffer = silentBuffer;
        unlockSource.connect(this.ctx.destination);
        unlockSource.start(0);
      } catch {
        // Non-critical if already unlocked
      }

      if (this.ctx.state === "suspended") {
        await this.ctx.resume();
      }
      this.masterGain.gain.setTargetAtTime(0.22, this.ctx.currentTime, 0.35);
      return true;
    }

    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.2);
    }
    return false;
  }

  public update(weights: ChapterWeights): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;

    this.genesisGain?.gain.setTargetAtTime(
      0.03 + weights.genesis * 0.14,
      now,
      0.25
    );
    this.intelligenceGain?.gain.setTargetAtTime(
      0.001 + weights.intelligence * 0.16,
      now,
      0.25
    );
    this.engineeringGain?.gain.setTargetAtTime(
      0.001 + (weights.engineering + weights.lab * 0.5) * 0.16,
      now,
      0.25
    );
    this.beyondGain?.gain.setTargetAtTime(
      0.001 + (weights.beyond + weights.lab * 0.25) * 0.2,
      now,
      0.3
    );
  }

  public triggerSubtleChime(frequency = 554.37): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(frequency, now);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(0.09, now + 0.04);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);

    osc.connect(env);
    env.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.95);
  }

  public dispose(): void {
    this.disposed = true;
    for (const osc of this.oscillators) {
      try {
        osc.stop();
        osc.disconnect();
      } catch {
        // Ignore already-stopped oscillators
      }
    }
    this.oscillators = [];
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
