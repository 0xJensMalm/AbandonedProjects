// Procedural sound only: no DOM, game mutations, assets or simulation clock.
const clamp = (value, max = 1) => Math.max(0, Math.min(max, value));
const MASTER_LEVEL = 0.7;

export function audioTargets(state, environment = {}) {
  const speed = clamp(Math.abs(state.speed) / 8);
  const load = clamp(Math.abs(state.throttle));
  const wind = clamp(environment.wind ?? 0.12);
  const sea = clamp((environment.sea ?? 0.13) / 2.25);
  return {
    audible: !(
      state.paused ||
      state.recovery ||
      environment.hidden ||
      environment.intro
    ),
    // The diesel idles offshore, including while tending lines.
    engine: environment.moored || state.fuel <= 0 ? 0 : 0.22 + load * 0.12,
    rpm: 360 + load * 260 + speed * 65,
    engineCutoff: 170 + load * 160,
    wind: 0.035 + wind * wind * 0.32,
    windCutoff: 450 + wind * 1500,
    water:
      (0.045 + sea * 0.16 + speed * 0.12) * (environment.moored ? 0.55 : 1),
    waterCutoff: 650 + sea * 1100 + speed * 450,
  };
}

function randomGenerator(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function makeNoise(context) {
  const length = context.sampleRate * 8;
  const fade = Math.round(context.sampleRate * 0.1);
  const buffer = context.createBuffer(2, length, context.sampleRate);
  const random = randomGenerator(4129);
  const smoothing = 1 - Math.exp((-2 * Math.PI * 180) / context.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const raw = new Float32Array(length + fade);
    let low = 0;
    for (let i = 0; i < raw.length; i++) {
      const white = random() * 2 - 1;
      low += smoothing * (white - low);
      raw[i] = low * 2.2 + white * 0.12;
    }
    const data = buffer.getChannelData(channel);
    data.set(raw.subarray(0, length));
    // Crossfade across the loop boundary so weather never clicks at wraparound.
    for (let i = 0; i < fade; i++) {
      const blend = i / fade;
      data[i] = raw[length + i] * (1 - blend) + raw[i] * blend;
    }
    let peak = 0;
    for (const sample of data) peak = Math.max(peak, Math.abs(sample));
    for (let i = 0; i < data.length; i++) data[i] *= 0.8 / peak;
  }
  return buffer;
}

function makeDiesel(context) {
  const buffer = context.createBuffer(
    1,
    context.sampleRate * 2,
    context.sampleRate,
  );
  const data = buffer.getChannelData(0);
  const random = randomGenerator(7301);
  // A deliberately slow, slightly uneven two-cylinder firing pattern at 420 rpm.
  for (let pulse = 0; pulse < 14; pulse++) {
    const start = Math.round(
      ((pulse + (pulse % 2 ? 0.06 : 0)) * context.sampleRate) / 7,
    );
    const strength = 0.86 + random() * 0.14;
    for (let i = 0; i < context.sampleRate * 0.22; i++) {
      const t = i / context.sampleRate;
      const envelope = (1 - Math.exp(-t * 900)) * Math.exp(-t * 29);
      const phase = 2 * Math.PI * (29 * t + 0.55 * (1 - Math.exp(-t * 30)));
      const thump = Math.sin(phase) + 0.24 * Math.sin(phase * 2);
      const rattle = (random() * 2 - 1) * Math.exp(-t * 60) * 0.2;
      data[(start + i) % data.length] += strength * envelope * (thump + rattle);
    }
  }
  const mean = data.reduce((sum, sample) => sum + sample, 0) / data.length;
  let peak = 0;
  for (const sample of data) peak = Math.max(peak, Math.abs(sample - mean));
  for (let i = 0; i < data.length; i++)
    data[i] = ((data[i] - mean) * 0.8) / peak;
  return buffer;
}

export function createAudio({
  createContext = () =>
    new (globalThis.AudioContext || globalThis.webkitAudioContext)(),
} = {}) {
  let soundOn = false,
    context = null,
    graph = null;
  let mix = { audible: false },
    lastBuoyBeep = -1,
    lastSplash = -Infinity;
  const targets = new WeakMap();

  function target(param, value, seconds = 0.6) {
    if (targets.get(param) === value) return;
    targets.set(param, value);
    param.setTargetAtTime(value, context.currentTime, seconds);
  }
  function filter(type, frequency) {
    const node = context.createBiquadFilter();
    node.type = type;
    node.frequency.value = frequency;
    node.Q.value = 0.5;
    return node;
  }
  function loop(buffer, output, offset = 0) {
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(output);
    source.start(0, offset);
    return source;
  }
  function wash(buffer, master, offset, rates) {
    const highpass = filter("highpass", 85);
    const lowpass = filter("lowpass", 600);
    const motion = context.createGain();
    const level = context.createGain();
    motion.gain.value = 0.65;
    level.gain.value = 0;
    highpass.connect(lowpass).connect(motion).connect(level).connect(master);
    loop(buffer, highpass, offset);
    rates.forEach((rate, i) => {
      const lfo = context.createOscillator();
      const depth = context.createGain();
      lfo.frequency.value = rate;
      depth.gain.value = i === 0 ? 0.24 : 0.1;
      lfo.connect(depth).connect(motion.gain);
      lfo.start();
    });
    return { level: level.gain, cutoff: lowpass.frequency };
  }
  function buildGraph() {
    const master = context.createGain();
    master.gain.value = 0;
    const limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -8;
    limiter.knee.value = 8;
    limiter.ratio.value = 6;
    limiter.attack.value = 0.005;
    limiter.release.value = 0.2;
    master.connect(limiter).connect(context.destination);
    const noise = makeNoise(context);
    const engineFilter = filter("lowpass", 170);
    const engineGain = context.createGain();
    engineGain.gain.value = 0;
    engineFilter.connect(engineGain).connect(master);
    const engine = loop(makeDiesel(context), engineFilter);
    return {
      master,
      noise,
      engine,
      engineGain,
      engineFilter,
      wind: wash(noise, master, 0, [0.11, 0.29]),
      water: wash(noise, master, 3.17, [0.27, 0.43]),
    };
  }
  function applyMix() {
    if (!graph) return;
    target(graph.master.gain, soundOn && mix.audible ? MASTER_LEVEL : 0, 0.035);
    if (mix.rpm === undefined) return;
    target(graph.engine.playbackRate, mix.rpm / 420, 0.4);
    target(graph.engineGain.gain, mix.engine, 0.3);
    target(graph.engineFilter.frequency, mix.engineCutoff);
    target(graph.wind.level, mix.wind, 1.2);
    target(graph.wind.cutoff, mix.windCutoff, 1.2);
    target(graph.water.level, mix.water, 0.8);
    target(graph.water.cutoff, mix.waterCutoff, 0.8);
  }
  async function setEnabled(enabled) {
    soundOn = enabled;
    try {
      if (enabled) {
        context ??= createContext();
        graph ??= buildGraph();
        await context.resume();
      }
      applyMix();
    } catch (error) {
      soundOn = false;
      applyMix();
      throw error;
    }
  }
  function update(state, environment) {
    mix = audioTargets(state, environment);
    applyMix();
  }
  function canPlay(state) {
    return (
      soundOn &&
      graph &&
      context.state === "running" &&
      mix.audible &&
      !state.paused &&
      !state.recovery
    );
  }
  function locatorBeep(state, now) {
    if (!canPlay(state) || state.reveal) return;
    const period = Math.floor(now / 2.6);
    if (period === lastBuoyBeep) return;
    lastBuoyBeep = period;
    const osc = context.createOscillator(),
      gain = context.createGain();
    const t = context.currentTime;
    osc.type = "sine";
    osc.frequency.value = 760;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.045, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    osc.connect(gain).connect(graph.master);
    osc.start(t);
    osc.stop(t + 0.1);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
  }
  function splash(state, strength = 1) {
    if (!canPlay(state) || context.currentTime - lastSplash < 0.7) return;
    lastSplash = context.currentTime;
    const source = context.createBufferSource();
    const lowpass = filter("lowpass", 1250);
    const gain = context.createGain(),
      t = context.currentTime;
    source.buffer = graph.noise;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.2 * clamp(strength, 2), t + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
    source.connect(lowpass).connect(gain).connect(graph.master);
    source.start(t, t % 5);
    source.stop(t + 1.2);
    source.onended = () => {
      source.disconnect();
      lowpass.disconnect();
      gain.disconnect();
    };
  }
  return {
    get enabled() {
      return soundOn;
    },
    setEnabled,
    update,
    locatorBeep,
    splash,
  };
}
