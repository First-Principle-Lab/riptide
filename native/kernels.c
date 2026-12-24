// SIMD kernels for the two hot loops of the simulation: the shallow-water grids and the ocean FFT.
// Build: npm run build:wasm   (clang --target=wasm32). Plain (non-relaxed) SIMD, so results are identical on every machine.
#include <wasm_simd128.h>
#define EXPORT(n) __attribute__((export_name(#n)))
typedef v128_t V;
#define LD(p) wasm_v128_load(p)
#define ST(p, v) wasm_v128_store(p, v)
#define S1(x) wasm_f32x4_splat(x)
#define ADD wasm_f32x4_add
#define SUB wasm_f32x4_sub
#define MUL wasm_f32x4_mul
extern unsigned char __heap_base; static unsigned long top = 0;
EXPORT(alloc) void *alloc(int bytes) { if (!top) top = (unsigned long)&__heap_base; top = (top + 63) & ~63ul; void *p = (void *)top; top += bytes; unsigned long need = (top + 65535) / 65536, have = __builtin_wasm_memory_size(0); if (need > have) __builtin_wasm_memory_grow(0, need - have); return p; }

// Linear shallow water on a toroidal staggered grid. Cells with d == 0 are walls and reflect.
EXPORT(swe_step) void swe_step(float *restrict h, float *restrict u, float *restrict v, const float *restrict d, float *restrict src, int n, float g, float f, float dm, const float *sx, const float *sz, int ox, int oz, int dirty, float *tmp, float brk) {
  const int m = n - 1; const V Z = S1(0), G = S1(g), DM = S1(dm), HF = S1(0.5f * f);
  if (dirty) for (int i = 0; i < n * n; i += 4) { ST(h + i, ADD(LD(h + i), LD(src + i))); ST(src + i, Z); }
  for (int j = 0; j < n; j++) {
    const int r = j * n, t = ((j - 1) & m) * n; const float *D = d + r, *H = h + r, *DT = d + t, *HT = h + t; float *U = u + r, *W = v + r;
    { float ok = D[0] > 0 && D[m] > 0 ? 1.f : 0.f; U[0] = (U[0] - g * (H[0] - H[m])) * dm * ok; }
    for (int i = 1; i < 4; i++) { float ok = D[i] > 0 && D[i - 1] > 0 ? 1.f : 0.f; U[i] = (U[i] - g * (H[i] - H[i - 1])) * dm * ok; }
    for (int i = 4; i < n; i += 4) { V ok = wasm_v128_and(wasm_f32x4_gt(LD(D + i), Z), wasm_f32x4_gt(LD(D + i - 1), Z)); ST(U + i, wasm_v128_and(MUL(SUB(LD(U + i), MUL(G, SUB(LD(H + i), LD(H + i - 1)))), DM), ok)); }
    for (int i = 0; i < n; i += 4) { V ok = wasm_v128_and(wasm_f32x4_gt(LD(D + i), Z), wasm_f32x4_gt(LD(DT + i), Z)); ST(W + i, wasm_v128_and(MUL(SUB(LD(W + i), MUL(G, SUB(LD(H + i), LD(HT + i)))), DM), ok)); }
  }
  { const int c = ox & m, r = (oz & m) * n; for (int k = 0; k < n; k++) { u[k * n + c] = 0; v[r + k] = 0; } }
  for (int i = 0; i < n; i++) tmp[i] = sx[(i - ox) & m];
  for (int j = 0; j < n; j++) {
    const int r = j * n, b = ((j + 1) & m) * n, t = ((j - 1) & m) * n; const float *D = d + r, *DB = d + b, *DT = d + t, *U = u + r, *W = v + r, *WB = v + b; float *H = h + r; const float sy = sz[(j - oz) & m]; const V SY = S1(sy);
#define CELL(i, l, q) { float dc = D[i]; if (dc == 0) H[i] = 0; else { float x = H[i] - 0.5f * f * (U[q] * (dc + D[q]) - U[i] * (dc + D[l]) + WB[i] * (dc + DB[i]) - W[i] * (dc + DT[i])); x *= sy * tmp[i]; float lim = dc * 0.8f + 0.4f, e = lim * 0.34f, a = x < 0 ? -x : x; if (a > e) x -= (x < 0 ? e - a : a - e) * brk; H[i] = x > lim ? lim : x < -lim ? -lim : x; } }
    CELL(0, m, 1) CELL(1, 0, 2) CELL(2, 1, 3) CELL(3, 2, 4)
    for (int i = 4; i < n - 4; i += 4) { V dc = LD(D + i); V x = SUB(MUL(LD(U + i + 1), ADD(dc, LD(D + i + 1))), MUL(LD(U + i), ADD(dc, LD(D + i - 1)))); x = ADD(x, SUB(MUL(LD(WB + i), ADD(dc, LD(DB + i))), MUL(LD(W + i), ADD(dc, LD(DT + i))))); x = MUL(SUB(LD(H + i), MUL(HF, x)), MUL(SY, LD(tmp + i)));
      V lim = ADD(MUL(dc, S1(0.8f)), S1(0.4f)), e = MUL(lim, S1(0.34f)); x = SUB(x, MUL(ADD(wasm_f32x4_max(SUB(x, e), Z), wasm_f32x4_min(ADD(x, e), Z)), S1(brk))); x = wasm_f32x4_max(wasm_f32x4_min(x, lim), wasm_f32x4_neg(lim)); ST(H + i, wasm_v128_and(x, wasm_f32x4_gt(dc, Z))); }
    CELL(n - 4, n - 5, n - 3) CELL(n - 3, n - 4, n - 2) CELL(n - 2, n - 3, n - 1) CELL(n - 1, n - 2, 0)
  }
}
// Stockham radix-4/2 inverse transform along the slow axis over lanes [c0,c1) (multiples of 4).
EXPORT(fft_pass) void fft_pass(float *re, float *im, float *re2, float *im2, const float *tw, int N, int c0, int c1) {
  float *sr = re, *si = im, *dr = re2, *di = im2; int n = N, s = 1;
  while (n > 1) {
    if ((n & 3) == 0) { int m = n >> 2;
      for (int p = 0; p < m; p++) { int a = p * s, b = 2 * a, e = (3 * a) % N; V w1r = S1(tw[2 * a]), w1i = S1(tw[2 * a + 1]), w2r = S1(tw[2 * b]), w2i = S1(tw[2 * b + 1]), w3r = S1(tw[2 * e]), w3i = S1(tw[2 * e + 1]);
        for (int q = 0; q < s; q++) { int ia = (q + s * p) * N, ib = ia + s * m * N, ic = ib + s * m * N, id = ic + s * m * N, o0 = (q + 4 * s * p) * N, o1 = o0 + s * N, o2 = o1 + s * N, o3 = o2 + s * N;
          for (int c = c0; c < c1; c += 4) { V ar = LD(sr + ia + c), ai = LD(si + ia + c), br = LD(sr + ib + c), bi = LD(si + ib + c), cr = LD(sr + ic + c), ci = LD(si + ic + c), er = LD(sr + id + c), ei = LD(si + id + c);
            V pr = ADD(ar, cr), pi = ADD(ai, ci), mr = SUB(ar, cr), mi = SUB(ai, ci), qr = ADD(br, er), qi = ADD(bi, ei), jr = SUB(ei, bi), ji = SUB(br, er);
            ST(dr + o0 + c, ADD(pr, qr)); ST(di + o0 + c, ADD(pi, qi)); V xr = ADD(mr, jr), xi = ADD(mi, ji); ST(dr + o1 + c, SUB(MUL(xr, w1r), MUL(xi, w1i))); ST(di + o1 + c, ADD(MUL(xr, w1i), MUL(xi, w1r)));
            xr = SUB(pr, qr); xi = SUB(pi, qi); ST(dr + o2 + c, SUB(MUL(xr, w2r), MUL(xi, w2i))); ST(di + o2 + c, ADD(MUL(xr, w2i), MUL(xi, w2r))); xr = SUB(mr, jr); xi = SUB(mi, ji); ST(dr + o3 + c, SUB(MUL(xr, w3r), MUL(xi, w3i))); ST(di + o3 + c, ADD(MUL(xr, w3i), MUL(xi, w3r))); } } }
      n = m; s *= 4;
    } else { int m = n >> 1;
      for (int p = 0; p < m; p++) { int a = p * s; V wr = S1(tw[2 * a]), wi = S1(tw[2 * a + 1]);
        for (int q = 0; q < s; q++) { int ia = (q + s * p) * N, ib = ia + s * m * N, o0 = (q + 2 * s * p) * N, o1 = o0 + s * N;
          for (int c = c0; c < c1; c += 4) { V ar = LD(sr + ia + c), ai = LD(si + ia + c), br = LD(sr + ib + c), bi = LD(si + ib + c), xr = SUB(ar, br), xi = SUB(ai, bi); ST(dr + o0 + c, ADD(ar, br)); ST(di + o0 + c, ADD(ai, bi)); ST(dr + o1 + c, SUB(MUL(xr, wr), MUL(xi, wi))); ST(di + o1 + c, ADD(MUL(xr, wi), MUL(xi, wr))); } } }
      n = m; s *= 2; }
    float *t = sr; sr = dr; dr = t; t = si; si = di; di = t;
  }
  if (sr != re) for (int r = 0; r < N; r++) for (int c = c0; c < c1; c += 4) { ST(re + r * N + c, LD(sr + r * N + c)); ST(im + r * N + c, LD(si + r * N + c)); }
}
EXPORT(transpose) void transpose(float *a, int N) {
  for (int y = 0; y < N; y += 4) for (int x = y; x < N; x += 4) { V r[4], c[4]; for (int k = 0; k < 4; k++) { r[k] = LD(a + (y + k) * N + x); c[k] = LD(a + (x + k) * N + y); }
#define TR(q) { V t0 = wasm_i32x4_shuffle(q[0], q[1], 0, 4, 1, 5), t1 = wasm_i32x4_shuffle(q[2], q[3], 0, 4, 1, 5), t2 = wasm_i32x4_shuffle(q[0], q[1], 2, 6, 3, 7), t3 = wasm_i32x4_shuffle(q[2], q[3], 2, 6, 3, 7); q[0] = wasm_i64x2_shuffle(t0, t1, 0, 2); q[1] = wasm_i64x2_shuffle(t0, t1, 1, 3); q[2] = wasm_i64x2_shuffle(t2, t3, 0, 2); q[3] = wasm_i64x2_shuffle(t2, t3, 1, 3); }
    TR(r) TR(c) for (int k = 0; k < 4; k++) { ST(a + (x + k) * N + y, r[k]); ST(a + (y + k) * N + x, c[k]); } }
}
void *memset(void *d, int c, unsigned long n) { unsigned char *p = d; while (n--) *p++ = (unsigned char)c; return d; }
void *memcpy(void *d, const void *s, unsigned long n) { unsigned char *p = d; const unsigned char *q = s; while (n--) *p++ = *q++; return d; }
