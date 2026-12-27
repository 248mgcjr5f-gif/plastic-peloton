// Alle geluiden worden ter plekke gemaakt: tikkend plastic, plofjes en rollende knikkers.
let ac, out, noiseBuf; export const sound = { on: true };
export function unlock() { if (ac) { ac.resume?.(); return; } try { ac = new (window.AudioContext || window.webkitAudioContext)(); const c = ac.createDynamicsCompressor(); out = ac.createGain(); out.gain.value = .55; out.connect(c); c.connect(ac.destination); noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } catch { ac = null; } }
function tone(f0, f1, dur, vol, type = 'sine', at = 0) { if (!ac || !sound.on) return; const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .004); g.gain.exponentialRampToValueAtTime(.0001, t + dur); o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + .02); }
function hiss(dur, vol, f, q = 1, type = 'bandpass', at = 0, f1) { if (!ac || !sound.on) return; const t = ac.currentTime + at, s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noiseBuf; b.type = type; b.frequency.setValueAtTime(f, t); if (f1) b.frequency.exponentialRampToValueAtTime(f1, t + dur); b.Q.value = q; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur); s.connect(b); b.connect(g); g.connect(out); s.start(t, Math.random() * .5, dur + .05); }
const R = (a, b) => a + Math.random() * (b - a);
export const sfx = {
  step: () => { const f = R(1500, 2100); tone(f, f * .6, .045, .12, 'triangle'); hiss(.03, .12, 3200, 2); },
  pick: () => { tone(620, 880, .07, .1, 'triangle'); hiss(.02, .1, 4000, 2); },
  ui: () => tone(480, 520, .05, .07, 'triangle'),
  shot: () => { hiss(.12, .7, 1900, .6, 'bandpass', 0, 500); tone(320, 70, .1, .4, 'square'); hiss(.25, .12, 900, .5, 'lowpass', .03); },
  snipe: () => { hiss(.2, .9, 1200, .5, 'bandpass', 0, 300); tone(420, 45, .2, .5, 'square'); hiss(.6, .16, 700, .5, 'lowpass', .05); },
  hit: () => { tone(900, 300, .06, .3, 'square'); hiss(.05, .35, 2600, 1.4); tone(1700, 1200, .05, .12, 'triangle', .03); },
  miss: () => tone(1500, 500, .16, .07, 'sine'),
  fall: () => { for (let i = 0; i < 4; i++) { const t = [0, .16, .26, .32][i]; tone(R(900, 1500), 600, .05, .2 / (i + 1), 'triangle', t); hiss(.03, .25 / (i + 1), 2500, 2, 'bandpass', t); } },
  rocket: () => hiss(.5, .4, 500, .8, 'bandpass', 0, 2600),
  boom: () => { hiss(.7, 1.1, 900, .4, 'lowpass', 0, 90); tone(130, 32, .5, .9, 'sine'); for (let i = 0; i < 7; i++) tone(R(800, 2000), 600, .04, .09, 'triangle', .15 + i * .07 + R(0, .05)); },
  clack: v => { tone(R(2300, 3100), 1900, .06, .22 * v, 'sine'); tone(R(4200, 5200), 3900, .03, .1 * v, 'sine'); },
  shield: () => { hiss(.09, .4, 500, 1, 'lowpass'); hiss(.09, .35, 420, 1, 'lowpass', .1); tone(300, 220, .1, .12, 'triangle'); },
  watch: () => { hiss(.03, .3, 3000, 3); hiss(.04, .4, 1800, 3, 'bandpass', .09); },
  heal: () => [523, 659, 784].forEach((f, i) => tone(f, f, .22, .12, 'triangle', i * .08)),
  order: () => [784, 784, 1047].forEach((f, i) => tone(f, f, i === 2 ? .3 : .09, .1, 'square', [0, .12, .24][i])),
  mark: () => [1320, 1320].forEach((f, i) => tone(f, f, .06, .1, 'square', i * .1)),
  radio: () => { hiss(.35, .16, 2200, 3); [900, 1200, 900].forEach((f, i) => tone(f, f, .05, .07, 'square', .05 + i * .09)); },
  turn: () => { for (let i = 0; i < 9; i++) hiss(.05, i === 8 ? .5 : .22, 1700, .7, 'bandpass', i * .055); tone(180, 120, .16, .3, 'triangle', .44); },
  win: () => [392, 523, 659, 784, 659, 784, 1047].forEach((f, i) => tone(f, f, i === 6 ? .8 : .16, .14, 'square', i * .14)),
  lose: () => [392, 370, 349, 262].forEach((f, i) => tone(f, f * .97, .34, .13, 'triangle', i * .28)),
};
