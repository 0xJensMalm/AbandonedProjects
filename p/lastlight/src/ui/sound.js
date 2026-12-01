// Sound with Web Audio: synthesized in code, plus a few recorded clips in assets/sound/ (FEEL.md B6: files are
// the fallback where synthesis sounds thin; a missing file is silence). Presentation only: it reads the world,
// never changes it. The context starts on the first click or key (browsers allow nothing before that); until
// then, and while muted, everything here is silent. Ambience is a set of beds whose level follows the world each
// frame (rain for now); one-shots (thunder, an axe) are small functions. Later sounds plug in the same way.
const KEY = 'clearing.mute';
// recorded clips: name -> files, one picked at random each time (never the same twice running)
const CLIPS = { chop: [1, 2, 3, 4, 5, 6].map((i) => `assets/sound/axe_chop_${i}.wav`) };

export function createSound() {
  let ctx = null, master = null, rain = null;
  const clips = {}, lastClip = {};
  async function loadClips() {
    for (const [name, urls] of Object.entries(CLIPS)) {
      clips[name] = (await Promise.all(urls.map(async (u) => {
        try { const r = await fetch(u); if (!r.ok) return null; return await ctx.decodeAudioData(await r.arrayBuffer()); } catch { return null; }
      }))).filter(Boolean);
    }
  }
  let muted = false;
  try { muted = localStorage.getItem(KEY) === '1'; } catch { /* storage blocked: start unmuted */ }

  // a few seconds of noise, looped: the raw stuff of rain, wind and thunder
  function noiseBuffer(sec = 3, brown = false) {
    const n = Math.floor(ctx.sampleRate * sec), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < n; i++) { const r = Math.random() * 2 - 1; d[i] = brown ? (last = (last + 0.02 * r) / 1.02) * 3.5 : r; }
    return buf;
  }

  // rain: hiss for the drops (band-passed, brighter when heavy) over a low roar that only a downpour has
  function makeRain() {
    const hiss = ctx.createBufferSource(); hiss.buffer = noiseBuffer(); hiss.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.6; bp.frequency.value = 2500;
    const hg = ctx.createGain(); hg.gain.value = 0;
    hiss.connect(bp).connect(hg).connect(master);
    const roar = ctx.createBufferSource(); roar.buffer = noiseBuffer(4, true); roar.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500;
    const rg = ctx.createGain(); rg.gain.value = 0;
    roar.connect(lp).connect(rg).connect(master);
    hiss.start(); roar.start();
    return { bp, hg, rg };
  }

  function start() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.8;
    master.connect(ctx.destination);
    rain = makeRain();
    loadClips();
  }
  for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, start, { capture: true });

  const ease = (param, v, tc = 0.4) => param.setTargetAtTime(v, ctx.currentTime, tc);

  return {
    get muted() { return muted; },
    setMuted(m) {
      muted = m;
      try { localStorage.setItem(KEY, m ? '1' : '0'); } catch { /* not remembered, that's all */ }
      if (master) ease(master.gain, m ? 0 : 0.8, 0.1);
    },
    // every frame: the weather (rain 0..1: 0.45 light, 1 a downpour); quiet: hush the ambience (paused, away)
    update(wx, { quiet = false } = {}) {
      if (!ctx || !rain) return;
      const r = quiet ? 0 : wx.rain || 0, heavy = Math.max(0, Math.min(1, (r - 0.5) / 0.4));
      ease(rain.hg.gain, r < 0.03 ? 0 : 0.05 + 0.18 * r);
      ease(rain.bp.frequency, 1800 + 2600 * heavy, 1);
      ease(rain.rg.gain, 0.5 * heavy * heavy);
    },
    // a recorded one-shot, a little different each time (pitch and level); vol 0..1
    clip(name, vol = 1) {
      const list = clips[name];
      if (!ctx || muted || !list || !list.length) return;
      let i = Math.floor(Math.random() * list.length);
      if (list.length > 1 && i === lastClip[name]) i = (i + 1 + Math.floor(Math.random() * (list.length - 1))) % list.length;
      lastClip[name] = i;
      const src = ctx.createBufferSource(); src.buffer = list[i];
      src.playbackRate.value = 0.94 + Math.random() * 0.12;
      const g = ctx.createGain(); g.gain.value = vol * (0.75 + Math.random() * 0.25);
      src.connect(g).connect(master);
      src.start();
    },
    // a far-off rumble a moment after the flash
    thunder(delay = 0.8 + Math.random() * 1.6) {
      if (!ctx || muted) return;
      const t0 = ctx.currentTime + delay, dur = 3 + Math.random() * 2;
      const src = ctx.createBufferSource(); src.buffer = noiseBuffer(dur + 0.5, true);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(320, t0); lp.frequency.exponentialRampToValueAtTime(90, t0 + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.9, t0 + 0.25);
      g.gain.setValueAtTime(0.7, t0 + 0.6); g.gain.exponentialRampToValueAtTime(1, t0 + 0.9); // the second roll
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(lp).connect(g).connect(master);
      src.start(t0); src.stop(t0 + dur + 0.5);
    },
  };
}
