"""Música de fondo original nº 2 (libre de derechos): corporate pop/electrónico ligero, 100 bpm.
Batería suave (bombo, clap, shaker), bajo con groove, plucks sintetizados y pad.
Uso: python3 musica2.py <segundos> <salida.wav>"""
import sys, wave
import numpy as np

SR = 44100
dur = float(sys.argv[1]) if len(sys.argv) > 1 else 120
out = sys.argv[2] if len(sys.argv) > 2 else 'musica2.wav'
N = int(SR * dur)
rng = np.random.default_rng(11)
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
BPM = 100; BEAT = 60 / BPM; BAR = 4 * BEAT; S16 = BEAT / 4

# C · G/B · Am7 · Fmaj7  (I–V–vi–IV), dos compases cada acorde en la intro, uno después
CH = [[48, 60, 64, 67, 72], [47, 59, 62, 67, 71], [45, 57, 60, 64, 67], [41, 57, 60, 64, 69]]

def add(buf, s0, v):
    if s0 >= len(buf): return
    e = min(len(buf), s0 + len(v)); buf[s0:e] += v[:e - s0]

def onepole(x, a):
    y = np.empty_like(x); acc = 0.0
    from itertools import accumulate
    for i in range(0, len(x), 8192):
        r = np.fromiter(accumulate(x[i:i + 8192], lambda s, v: s + a * (v - s), initial=acc), float)[1:]
        y[i:i + 8192] = r; acc = r[-1]
    return y

drums = np.zeros(N); bass = np.zeros(N); pluck = np.zeros(N); pad = np.zeros(N); sc = np.zeros(N)

# sonidos
tk = np.arange(int(.35 * SR)) / SR
kick = np.sin(2 * np.pi * (48 * tk + 90 * (1 - np.exp(-tk * 28)) / 28)) * np.exp(-tk * 9)
tc = np.arange(int(.25 * SR)) / SR
clapn = rng.standard_normal(len(tc)); clapn = clapn - onepole(clapn, .35)
clap = clapn * (np.exp(-tc * 22) + .6 * np.exp(-np.maximum(0, tc - .012) * 30) * (tc > .012)) * .5
th = np.arange(int(.06 * SR)) / SR
shak = rng.standard_normal(len(th)); shak = shak - onepole(shak, .6); shak *= np.exp(-th * 70) * .25

bars = int(dur / BAR) + 1
INTRO = 2                                    # compases de intro sin batería
for b in range(bars):
    t0 = b * BAR; chord = CH[b % 4]; full = b >= INTRO
    # pad
    s0 = int(t0 * SR); L = int((BAR + 1.2) * SR); tt = np.arange(L) / SR
    env = np.minimum(1, tt / .5) * np.clip((BAR + 1.2 - tt) / 1.2, 0, 1)
    for m in chord[1:]:
        for d in (-.1, .1):
            ph = rng.uniform(0, 6.28)
            add(pad, s0, (np.sin(2 * np.pi * hz(m) * (1 + d / 100) * tt + ph) + .3 * np.sin(4 * np.pi * hz(m) * tt + ph)) * env * .18)
    for st in range(16):
        ts = t0 + st * S16; s = int(ts * SR)
        if full:
            if st in (0, 4, 8, 12): add(drums, s, kick * .95); add(sc, s, np.exp(-np.arange(int(.22 * SR)) / SR * 14))
            if st in (4, 12): add(drums, s, clap)
            add(drums, s + int(rng.uniform(-.004, .004) * SR), shak * (1 if st % 2 else .55))
        # bajo: corcheas con octava en los contratiempos
        if full and st % 2 == 0:
            m = chord[0] - 12 + (12 if st % 4 == 2 else 0)
            L = int(S16 * 1.8 * SR); tt = np.arange(L) / SR
            v = np.sin(2 * np.pi * hz(m) * tt) + .25 * np.sin(4 * np.pi * hz(m) * tt)
            add(bass, s, v * np.exp(-tt * 6) * np.minimum(1, tt / .005) * .8)
        # plucks: patrón sincopado de semicorcheas
        if st in (0, 3, 6, 8, 10, 13, 14) and (full or st % 4 == 0):
            notes = chord[1:] + [chord[2] + 12]
            m = notes[(st * 3 + b) % len(notes)] + 12
            L = int(.6 * SR); tt = np.arange(L) / SR; f = hz(m)
            v = (np.sin(2 * np.pi * f * tt) + .5 * np.sin(4 * np.pi * f * tt) * np.exp(-tt * 9) + .2 * np.sin(6 * np.pi * f * tt) * np.exp(-tt * 14))
            add(pluck, s, v * np.exp(-tt * 7.5) * np.minimum(1, tt / .002) * rng.uniform(.5, .75))

pad = onepole(pad, .08)
# eco en los plucks (corchea con puntillo)
dl = int(BEAT * .75 * SR); echo = pluck.copy()
for k in range(1, 4): echo[dl * k:] += pluck[:-dl * k] * (.38 ** k)
pluck = onepole(echo, .5)
# bombeo del pad y del bajo con el bombo (sidechain)
duck = 1 - .45 * np.clip(sc, 0, 1)
nrm = lambda x: x / (np.abs(x).max() + 1e-9)
mix = .62 * nrm(drums) + .55 * nrm(bass) * duck + .45 * nrm(pluck) + .42 * nrm(pad) * duck

def reverb(x, seed):
    r = np.random.default_rng(seed); L = int(1.6 * SR)
    ir = r.standard_normal(L) * np.exp(-np.arange(L) / SR * 4); ir = onepole(ir, .3); ir /= np.abs(ir).sum() ** .5 * 7
    n = 1 << int(np.ceil(np.log2(len(x) + L)))
    return np.fft.irfft(np.fft.rfft(x, n) * np.fft.rfft(ir, n), n)[:len(x)]
wet = nrm(pluck) * .45 + nrm(pad) * .42
Lc = mix + .35 * reverb(wet, 1); Rc = mix + .35 * reverb(wet, 2)
st = np.stack([Lc, Rc], 1)
fade = np.ones(N); fi = int(1.5 * SR); fo = int(4 * SR)
fade[:fi] = np.linspace(0, 1, fi); fade[-fo:] = np.linspace(1, 0, fo) ** 1.5
st *= fade[:, None]
st = np.tanh(st / np.abs(st).max() * 1.4) / np.tanh(1.4) * .9       # saturación suave para cohesión
with wave.open(out, 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((st * 32767).astype('<i2').tobytes())
print('ok', out, dur)
