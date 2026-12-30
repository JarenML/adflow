"""Synthesizes the video's sound effects (Plantilla D + UI sounds) as 44.1 kHz mono WAVs. Stdlib only."""
import array, math, random, wave, sys

SR = 44100
OUT = sys.argv[1]
random.seed(7)

def write(name, x, gain=0.9):
    peak = max(1e-9, max(abs(v) for v in x))
    a = array.array('h', (int(max(-1, min(1, v / peak * gain)) * 32767) for v in x))
    w = wave.open(f'{OUT}/{name}.wav', 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(a.tobytes()); w.close()
    print(name, f'{len(x) / SR:.2f}s')

def n(sec): return int(sec * SR)
def env(i, total, attack=0.005, decay=None):
    t = i / SR
    a = min(1, t / attack) if attack else 1
    d = math.exp(-t / decay) if decay else 1
    fade = min(1, (total - i) / n(0.01))
    return a * d * fade

def lowpass(x, cutoff):
    out, y = [], 0.0
    for i, v in enumerate(x):
        c = cutoff(i) if callable(cutoff) else cutoff
        k = 1 - math.exp(-2 * math.pi * c / SR)
        y += k * (v - y); out.append(y)
    return out

def noise(L): return [random.uniform(-1, 1) for _ in range(L)]

def tone(freqs, sec, decay, attack=0.004, harm=0.0):
    L = n(sec); x = []
    for i in range(L):
        t = i / SR
        s = sum(math.sin(2 * math.pi * f * t) + harm * math.sin(4 * math.pi * f * t) for f in freqs)
        x.append(s * env(i, L, attack, decay))
    return x

# (b) impact: short dry knock, 0.2 s. Never a sub-bass boom with a long tail: on a phone speaker it
# sounds like the phone vibrating (the old 85 -> 35 Hz, 0.9 s hit did, in «Lo que se dijo en la reunión»).
L = n(0.2); ph = 0; hit = []
tr = lowpass(noise(n(0.03)), 3500)
for i in range(L):
    t = i / SR; f = 110 + 120 * math.exp(-t / 0.02); ph += 2 * math.pi * f / SR
    v = math.sin(ph) * math.exp(-t / 0.045)
    if i < len(tr): v += tr[i] * 0.7 * (1 - i / len(tr))
    hit.append(v * env(i, L, 0.001))
write('hit', hit)

# (a) riser 1.4 s: swept filtered noise + rising sine, exponential fade-in
L = n(1.4); nz = noise(L)
sweep = lowpass(nz, lambda i: 300 + 6000 * (i / L) ** 2)
ph = 0; riser = []
for i in range(L):
    p = i / L; f = 220 * 2 ** (p * 2); ph += 2 * math.pi * f / SR
    riser.append((sweep[i] * 0.8 + 0.35 * math.sin(ph)) * (p ** 2.2) * min(1, (L - i) / n(0.02)))
write('riser', riser)

# (c) shimmer: C major chord with decay
write('shimmer', tone([523.25, 659.25, 783.99, 1046.5], 1.4, 0.45, 0.003, 0.15), 0.7)

# whoosh: band-limited noise swelling and sweeping
L = n(0.5); nz = noise(L)
sw = lowpass(nz, lambda i: 400 + 3500 * math.sin(math.pi * i / L))
write('whoosh', [v * math.sin(math.pi * i / L) ** 2 for i, v in enumerate(sw)], 0.8)

# tick: tiny pitched click (counter / boxes)
write('tick', tone([1800], 0.05, 0.012, 0.0005), 0.6)
# click: mouse click (two very short taps)
c = tone([2600], 0.025, 0.006, 0.0003) + [0] * n(0.035) + tone([2000], 0.025, 0.006, 0.0003)
write('click', c, 0.7)
# pop: soft UI pop (pitch drop)
L = n(0.12); ph = 0; pop = []
for i in range(L):
    t = i / SR; f = 900 * math.exp(-t / 0.03) + 300; ph += 2 * math.pi * f / SR
    pop.append(math.sin(ph) * env(i, L, 0.002, 0.04))
write('pop', pop, 0.6)
# doorbell: ding-dong
write('doorbell', tone([1318.5], 0.45, 0.25, 0.002, 0.3) + tone([1046.5], 0.7, 0.35, 0.002, 0.3), 0.6)
# beep: camera powering on
write('beep', tone([1500], 0.09, 0.2, 0.003) + [0] * n(0.05) + tone([2000], 0.12, 0.2, 0.003), 0.5)
# error: low double buzz
L = n(0.32); err = []
for i in range(L):
    t = i / SR; gate = 1 if (t % 0.16) < 0.12 else 0
    err.append((math.sin(2 * math.pi * 150 * t) + 0.5 * math.sin(2 * math.pi * 300 * t) + 0.3 * math.sin(2 * math.pi * 450 * t)) * gate * env(i, L, 0.003))
write('error', lowpass(err, 2500), 0.6)
# lock: click-clack
write('lock', tone([700], 0.04, 0.01, 0.0005) + [0] * n(0.06) + tone([1100], 0.06, 0.015, 0.0005), 0.7)
# success: ascending two notes (E5 -> B5)
write('success', tone([659.25], 0.14, 0.12, 0.003, 0.2) + tone([987.77, 1318.5], 0.5, 0.25, 0.003, 0.2), 0.6)
