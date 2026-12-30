"""Master the final mix: measure integrated loudness (ITU-R BS.1770-4, K-weighting + gating), gain to TARGET LUFS,
then a look-ahead peak limiter (ceiling CEIL dBFS). Stereo 16-bit WAV in -> WAV out. Stdlib only.
Usage: python master.py in.wav out.wav"""
import array, math, sys, wave

TARGET, CEIL = -14.0, -1.2
src, dst = sys.argv[1], sys.argv[2]
w = wave.open(src, 'rb'); ch, sr, n = w.getnchannels(), w.getframerate(), w.getnframes()
pcm = array.array('h', w.readframes(n)); w.close()
chans = [[s / 32768.0 for s in pcm[c::ch]] for c in range(ch)]

def biquad(x, b0, b1, b2, a1, a2):
    y = [0.0] * len(x); x1 = x2 = y1 = y2 = 0.0
    for i, v in enumerate(x):
        o = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
        x2, x1, y2, y1 = x1, v, y1, o; y[i] = o
    return y

def kweight(x):
    # BS.1770 pre-filter (high shelf) + RLB high-pass, coefficients derived for sample rate sr
    f0, G, Q = 1681.974450955533, 3.999843853973347, 0.7071752369554196
    K = math.tan(math.pi * f0 / sr); Vh = 10 ** (G / 20); Vb = Vh ** 0.4996667741545416
    a0 = 1 + K / Q + K * K
    x = biquad(x, (Vh + Vb * K / Q + K * K) / a0, 2 * (K * K - Vh) / a0, (Vh - Vb * K / Q + K * K) / a0, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0)
    f0, Q = 38.13547087602444, 0.5003270373238773
    K = math.tan(math.pi * f0 / sr); a0 = 1 + K / Q + K * K
    return biquad(x, 1.0, -2.0, 1.0, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0)

def lufs(chs):
    kw = [kweight(c) for c in chs]
    blk, hop = int(0.4 * sr), int(0.1 * sr)
    pw = []
    for s in range(0, len(kw[0]) - blk, hop):
        pw.append(sum(sum(v * v for v in c[s:s + blk]) / blk for c in kw))
    L = lambda p: -0.691 + 10 * math.log10(p) if p > 0 else -120
    g1 = [p for p in pw if L(p) > -70]
    rel = L(sum(g1) / len(g1)) - 10
    g2 = [p for p in g1 if L(p) > rel]
    return L(sum(g2) / len(g2))

before = lufs(chans)
gain = 10 ** ((TARGET - before) / 20)
chans = [[v * gain for v in c] for c in chans]

# look-ahead limiter: gain envelope from the max peak across channels, 5 ms look-ahead, 80 ms release
ceil = 10 ** (CEIL / 20); la = int(0.005 * sr); rel = math.exp(-1 / (0.08 * sr))
peak = [max(abs(c[i]) for c in chans) for i in range(len(chans[0]))]
need = [min(1.0, ceil / p) if p > 0 else 1.0 for p in peak]
# minimum of `need` over the next `la` samples (so gain is down before the peak arrives)
from collections import deque
target_g = [1.0] * len(need); dq = deque()
for i in range(len(need) + la):
    if i < len(need):
        while dq and need[dq[-1]] >= need[i]: dq.pop()
        dq.append(i)
    j = i - la
    if j >= 0:
        while dq and dq[0] < j: dq.popleft()
        target_g[j] = need[dq[0]]
g, env = 1.0, [0.0] * len(need)
for i, t in enumerate(target_g):
    g = t if t < g else t + (g - t) * rel
    env[i] = g
chans = [[v * env[i] for i, v in enumerate(c)] for c in chans]
after = lufs(chans)
pk = max(max(abs(v) for v in c) for c in chans)

out = array.array('h', [0]) * (len(chans[0]) * ch)
for c in range(ch):
    out[c::ch] = array.array('h', (max(-32767, min(32767, int(v * 32767))) for v in chans[c]))
o = wave.open(dst, 'wb'); o.setnchannels(ch); o.setsampwidth(2); o.setframerate(sr); o.writeframes(out.tobytes()); o.close()
print(f'antes {before:.1f} LUFS -> ganancia {20 * math.log10(gain):+.1f} dB -> después {after:.1f} LUFS, pico {20 * math.log10(pk):.1f} dBFS')
