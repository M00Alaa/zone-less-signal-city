/**
 * Procedural ambient soundtrack for Signal City (WebAudio only, no audio files):
 * a low city hum, distant traffic swells, a slow pad in a Hijaz-flavoured chord, and soft
 * pings when the tour reaches a new stop. Off by default; only starts after a user gesture.
 */
export class CityAudio {
  private ctx?: AudioContext;
  private master?: GainNode;
  private pad?: GainNode;
  private nodes: AudioScheduledSourceNode[] = [];
  private timer = 0;

  get running(): boolean {
    return !!this.ctx && this.ctx.state === 'running';
  }

  async start(): Promise<void> {
    if (!this.ctx) this.build();
    await this.ctx!.resume();
    const t = this.ctx!.currentTime;
    this.master!.gain.cancelScheduledValues(t);
    this.master!.gain.setTargetAtTime(0.9, t, 0.8);
  }

  stop(): void {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setTargetAtTime(0, t, 0.25);
    const ctx = this.ctx;
    setTimeout(() => {
      if (this.master && this.master.gain.value < 0.01) void ctx.suspend();
    }, 1200);
  }

  /** A soft two-note chime, pitched by stop index. */
  ping(i: number): void {
    if (!this.running || !this.ctx || !this.master) return;
    const ctx = this.ctx;
    const scale = [293.66, 311.13, 369.99, 392, 440, 466.16, 554.37, 587.33, 622.25];
    const f = scale[((i % scale.length) + scale.length) % scale.length];
    const t = ctx.currentTime;
    for (const [mul, delay] of [[1, 0], [1.5, 0.09]] as const) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = f * mul;
      g.gain.setValueAtTime(0, t + delay);
      g.gain.linearRampToValueAtTime(0.06, t + delay + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + delay + 1.6);
      o.connect(g).connect(this.master);
      o.start(t + delay);
      o.stop(t + delay + 1.7);
    }
  }

  /** Day is brighter: open the pad filter a little. */
  setDay(day: boolean): void {
    if (!this.ctx || !this.pad) return;
    this.pad.gain.setTargetAtTime(day ? 0.05 : 0.07, this.ctx.currentTime, 1.5);
  }

  dispose(): void {
    clearInterval(this.timer);
    for (const n of this.nodes) {
      try {
        n.stop();
      } catch {
        /* already stopped */
      }
    }
    void this.ctx?.close();
    this.ctx = undefined;
  }

  private noiseBuffer(ctx: AudioContext, brown: boolean): AudioBuffer {
    const len = ctx.sampleRate * 4;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (brown) {
        last = (last + 0.02 * w) / 1.02;
        d[i] = last * 3.5;
      } else d[i] = w;
    }
    return buf;
  }

  private build(): void {
    const ctx = new AudioContext();
    this.ctx = ctx;
    const master = ctx.createGain();
    master.gain.value = 0;
    // Gentle "room": a generated impulse response.
    const conv = ctx.createConvolver();
    const ir = ctx.createBuffer(2, ctx.sampleRate * 3, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
    }
    conv.buffer = ir;
    const wet = ctx.createGain();
    wet.gain.value = 0.35;
    conv.connect(wet).connect(ctx.destination);
    master.connect(ctx.destination);
    master.connect(conv);
    this.master = master;

    // City hum: brown noise, low-passed, slowly breathing.
    const hum = ctx.createBufferSource();
    hum.buffer = this.noiseBuffer(ctx, true);
    hum.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 380;
    const hg = ctx.createGain();
    hg.gain.value = 0.16;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoG = ctx.createGain();
    lfoG.gain.value = 120;
    lfo.connect(lfoG).connect(lp.frequency);
    hum.connect(lp).connect(hg).connect(master);

    // Distant traffic: band-passed white noise swelling now and then.
    const tr = ctx.createBufferSource();
    tr.buffer = this.noiseBuffer(ctx, false);
    tr.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 700;
    bp.Q.value = 0.7;
    const tg = ctx.createGain();
    tg.gain.value = 0.0;
    tr.connect(bp).connect(tg).connect(master);
    this.timer = window.setInterval(() => {
      const t = ctx.currentTime;
      const peak = 0.012 + Math.random() * 0.02;
      tg.gain.cancelScheduledValues(t);
      tg.gain.setTargetAtTime(peak, t, 0.9);
      tg.gain.setTargetAtTime(0.002, t + 2.2 + Math.random() * 2, 1.2);
      bp.frequency.setTargetAtTime(500 + Math.random() * 900, t, 1.5);
    }, 5200);

    // Pad: D, Eb, F#, A (a Hijaz colour), detuned saws through a slow filter.
    const pad = ctx.createGain();
    pad.gain.value = 0.07;
    const pf = ctx.createBiquadFilter();
    pf.type = 'lowpass';
    pf.frequency.value = 900;
    pf.Q.value = 0.4;
    const plfo = ctx.createOscillator();
    plfo.frequency.value = 0.03;
    const plg = ctx.createGain();
    plg.gain.value = 500;
    plfo.connect(plg).connect(pf.frequency);
    pf.connect(pad).connect(master);
    const oscs: OscillatorNode[] = [];
    for (const f of [146.83, 155.56, 185.0, 220.0, 73.42]) {
      for (const det of [-7, 7]) {
        const o = ctx.createOscillator();
        o.type = f < 100 ? 'sine' : 'sawtooth';
        o.frequency.value = f;
        o.detune.value = det;
        const g = ctx.createGain();
        g.gain.value = f < 100 ? 0.5 : 0.12;
        o.connect(g).connect(pf);
        oscs.push(o);
      }
    }
    this.pad = pad;
    for (const n of [hum, lfo, tr, plfo, ...oscs]) n.start();
    this.nodes = [hum, lfo, tr, plfo, ...oscs];
  }
}
