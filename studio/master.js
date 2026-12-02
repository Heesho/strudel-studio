// Master output for the studio. Loaded BEFORE Strudel.
// Every sound Strudel makes ends in `node.connect(audioContext.destination)`. We reroute that one
// connection through: volume → safety limiter → speakers, plus taps for the level meter and the
// recorder. Nothing in Strudel needs to know about it.
(() => {
  const masters = new WeakMap();
  const origConnect = AudioNode.prototype.connect;

  function master(ctx) {
    let m = masters.get(ctx);
    if (m) return m;
    const volume = new GainNode(ctx, { gain: Number(localStorage.getItem('studio.volume') ?? 0.8) });
    const panic = new GainNode(ctx, { gain: 1 });
    // A fast, hard compressor acting as a limiter: protects ears when a change suddenly gets loud.
    const limiter = new DynamicsCompressorNode(ctx, {
      threshold: -4,
      knee: 0,
      ratio: 20,
      attack: 0.002,
      release: 0.2,
    });
    const analyser = new AnalyserNode(ctx, { fftSize: 2048 });
    const record = new MediaStreamAudioDestinationNode(ctx);
    origConnect.call(volume, panic);
    origConnect.call(panic, limiter);
    origConnect.call(limiter, ctx.destination);
    origConnect.call(limiter, analyser);
    origConnect.call(limiter, record);
    for (const n of [volume, panic, limiter, analyser, record]) n.__studioMaster = true;
    m = { ctx, input: volume, volume, panic, limiter, analyser, record };
    masters.set(ctx, m);
    window.studioAudio.current = m;
    return m;
  }

  AudioNode.prototype.connect = function (dest, ...rest) {
    // Only the live context's speakers. Strudel also renders reverbs in OfflineAudioContexts:
    // leave those alone. And never reroute the master chain's own nodes (that would make a loop,
    // which browsers silence).
    if (dest instanceof AudioDestinationNode && dest.context instanceof AudioContext && !this.__studioMaster) {
      try {
        return origConnect.call(this, master(dest.context).input, ...rest);
      } catch (err) {
        console.warn('[studio] master chain unavailable, using direct output', err);
      }
    }
    return origConnect.call(this, dest, ...rest);
  };

  window.studioAudio = {
    current: null,
    setVolume(v) {
      localStorage.setItem('studio.volume', String(v));
      const m = this.current;
      if (m) m.volume.gain.setTargetAtTime(v, m.ctx.currentTime, 0.02);
    },
    getVolume() {
      return Number(localStorage.getItem('studio.volume') ?? 0.8);
    },
    // Cut everything instantly (including reverb tails), then come back after a moment.
    panic(ms = 600) {
      const m = this.current;
      if (!m) return;
      const t = m.ctx.currentTime;
      m.panic.gain.cancelScheduledValues(t);
      m.panic.gain.setValueAtTime(0, t);
      m.panic.gain.setValueAtTime(1, t + ms / 1000);
    },
    // Loudness right now, in dBFS (−∞ … 0)
    level() {
      const m = this.current;
      if (!m) return -Infinity;
      const buf = new Float32Array(m.analyser.fftSize);
      m.analyser.getFloatTimeDomainData(buf);
      let sum = 0;
      for (const x of buf) sum += x * x;
      return 10 * Math.log10(sum / buf.length + 1e-12);
    },
  };
})();
