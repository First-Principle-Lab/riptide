"""Reads the baked terrain, for models that have to lie on it."""
import gzip, os
import numpy as np
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); b = open(ROOT + '/public/data/height.bin', 'rb').read(); b = gzip.decompress(b) if b[:2] == b'\x1f\x8b' else b
N = 2048; a = np.frombuffer(b, np.uint8); H = (np.cumsum((a[:N * N].astype(np.uint32) | (a[N * N:2 * N * N].astype(np.uint32) << 8)).reshape(N, N), 1) & 65535) / 65535 * 320 - 64
def ground(x, z):
    fx, fz = min(max((x + 2560) / 2.5 - .5, 0), N - 1.01), min(max((z + 2560) / 2.5 - .5, 0), N - 1.01); i, j = int(fx), int(fz); u, v = fx - i, fz - j; return float((H[j, i] * (1 - u) + H[j, i + 1] * u) * (1 - v) + (H[j + 1, i] * (1 - u) + H[j + 1, i + 1] * u) * v)
