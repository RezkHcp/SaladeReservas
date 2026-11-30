"""Música de fondo original (libre de derechos): ambient corporativo, pads + arpegio tipo piano.
Uso: python3 musica.py <segundos> <salida.wav>"""
import sys, wave
import numpy as np

SR = 44100
dur = float(sys.argv[1]) if len(sys.argv) > 1 else 130
out = sys.argv[2] if len(sys.argv) > 2 else 'musica.wav'
N = int(SR * dur)
t = np.arange(N) / SR
rng = np.random.default_rng(7)
hz = lambda m: 440 * 2 ** ((m - 69) / 12)

BAR = 3.2                      # 75 bpm, 4/4
# Progresión (MIDI): Dmaj9 · Bm9 · Gmaj9 · Asus4 -> A
CHORDS = [[50, 57, 62, 66, 69, 76], [47, 54, 61, 62, 66, 73], [43, 50, 59, 62, 66, 69], [45, 52, 59, 62, 64, 69]]
ARP = [[62, 66, 69, 74, 76, 74, 69, 66], [59, 62, 66, 71, 73, 71, 66, 62], [59, 62, 66, 67, 71, 67, 66, 62], [57, 62, 64, 69, 71, 69, 64, 62]]

def lowpass(x, a):
    # filtro de un polo, suave
    y = np.empty_like(x); acc = 0.0
    for i in range(0, len(x), 4096):
        seg = x[i:i + 4096]
        from itertools import accumulate
        r = np.fromiter(accumulate(seg, lambda s, v: s + a * (v - s), initial=acc), float)[1:]
        y[i:i + 4096] = r; acc = r[-1]
    return y

pad = np.zeros(N)
chord_len = BAR * 2
for k in range(int(dur / chord_len) + 1):
    t0 = k * chord_len; ch = CHORDS[k % 4]
    s0 = int(t0 * SR); s1 = min(N, int((t0 + chord_len + 2.5) * SR))
    if s0 >= N: break
    tt = np.arange(s1 - s0) / SR
    env = np.minimum(1, tt / 1.8) * np.clip((chord_len + 2.5 - tt) / 2.5, 0, 1)
    for m in ch:
        f = hz(m)
        for det in (-0.12, 0, 0.12):
            ph = rng.uniform(0, 2 * np.pi)
            v = np.sin(2 * np.pi * f * (1 + det / 100) * tt + ph) + 0.25 * np.sin(4 * np.pi * f * tt + ph)
            pad[s0:s1] += v * env * (0.6 if m < 52 else 0.32)
pad = lowpass(pad, 0.06)

keys = np.zeros(N)
step = BAR / 8                 # corcheas
n_steps = int(dur / step)
for i in range(n_steps):
    bar = int(i * step / chord_len) % 4
    m = ARP[bar][i % 8]
    if rng.random() < 0.18: continue           # respiraciones
    s0 = int(i * step * SR); L = int(2.6 * SR); s1 = min(N, s0 + L)
    tt = np.arange(s1 - s0) / SR; f = hz(m)
    env = np.exp(-tt * 2.2) * np.minimum(1, tt / 0.004)
    v = np.sin(2 * np.pi * f * tt) + 0.35 * np.sin(4 * np.pi * f * tt) * np.exp(-tt * 3) + 0.12 * np.sin(6 * np.pi * f * tt) * np.exp(-tt * 5)
    keys[s0:s1] += v * env * rng.uniform(0.55, 0.8)

bass = np.zeros(N)
for k in range(int(dur / chord_len) + 1):
    s0 = int(k * chord_len * SR); s1 = min(N, s0 + int(chord_len * SR))
    if s0 >= N: break
    tt = np.arange(s1 - s0) / SR; f = hz(CHORDS[k % 4][0] - 12)
    env = np.minimum(1, tt / 0.6) * np.clip((chord_len - tt) / 0.8, 0, 1)
    bass[s0:s1] += np.sin(2 * np.pi * f * tt) * env

mix = 0.55 * pad / np.abs(pad).max() + 0.42 * keys / np.abs(keys).max() + 0.35 * bass

# Reverb por convolución (cola de 3 s), estéreo con IR distinta por canal
def reverb(x, seed):
    r = np.random.default_rng(seed); L = int(3 * SR)
    ir = r.standard_normal(L) * np.exp(-np.arange(L) / SR * 2.3); ir = lowpass(ir, 0.25); ir /= np.abs(ir).sum() ** .5 * 6
    n = 1 << int(np.ceil(np.log2(len(x) + L)))
    return np.fft.irfft(np.fft.rfft(x, n) * np.fft.rfft(ir, n), n)[:len(x)]
L = 0.7 * mix + 0.5 * reverb(mix, 1)
R = 0.7 * mix + 0.5 * reverb(mix, 2)
st = np.stack([L, R], 1)
fade = np.ones(N); fi = int(2.5 * SR); fo = int(5 * SR)
fade[:fi] = np.linspace(0, 1, fi); fade[-fo:] = np.linspace(1, 0, fo) ** 1.5
st *= fade[:, None]
st = st / np.abs(st).max() * 0.85
with wave.open(out, 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((st * 32767).astype('<i2').tobytes())
print('ok', out, dur)
