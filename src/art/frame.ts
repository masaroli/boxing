// Indexed-color pixel framebuffer for crisp nearest-neighbor 16-bit Canvas 2D rendering.
// Packed colors use little-endian ABGR (ImageData layout).

export type Color = number;

const hexCache = new Map<string, Color>();

/** Convert '#rrggbb' to packed opaque ABGR. */
export function hex(value: string): Color {
  const cached = hexCache.get(value);
  if (cached !== undefined) return cached;
  const v = value.replace('#', '');
  const r = parseInt(v.slice(0, 2), 16);
  const g = parseInt(v.slice(2, 4), 16);
  const b = parseInt(v.slice(4, 6), 16);
  const packed = ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
  hexCache.set(value, packed);
  return packed;
}

function clamp255(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}

export function rgb(r: number, g: number, b: number): Color {
  return ((255 << 24) | (clamp255(b) << 16) | (clamp255(g) << 8) | clamp255(r)) >>> 0;
}

export function channels(c: Color): [number, number, number] {
  return [c & 255, (c >>> 8) & 255, (c >>> 16) & 255];
}

/** Multiply a color by f (0..1+), optionally tinting toward a warm/cool color. */
export function scaleColor(c: Color, f: number, tint?: Color, tintAmount = 0): Color {
  let [r, g, b] = channels(c);
  r *= f;
  g *= f;
  b *= f;
  if (tint !== undefined && tintAmount > 0) {
    const [tr, tg, tb] = channels(tint);
    r = r * (1 - tintAmount) + tr * f * tintAmount;
    g = g * (1 - tintAmount) + tg * f * tintAmount;
    b = b * (1 - tintAmount) + tb * f * tintAmount;
  }
  return rgb(r, g, b);
}

export function mix(a: Color, b: Color, t: number): Color {
  const [ar, ag, ab] = channels(a);
  const [br, bg, bb] = channels(b);
  return rgb(ar + (br - ar) * t, ag + (bg - ag) * t, ab + (bb - ab) * t);
}

/** Classic 4x4 ordered-dither (Bayer) threshold, 0..1. */
const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

export function bayer(x: number, y: number): number {
  return (BAYER4[((y & 3) << 2) | (x & 3)] + 0.5) / 16;
}

/** Deterministic hash noise for mat textures, 0..1. */
export function noise(x: number, y: number, seed = 0): number {
  let h = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return ((h >>> 0) % 1000) / 1000;
}

export class Frame {
  readonly w: number;
  readonly h: number;
  readonly data: Uint32Array;

  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.data = new Uint32Array(w * h);
  }

  fill(c: Color): void {
    this.data.fill(c);
  }

  set(x: number, y: number, c: Color): void {
    x |= 0;
    y |= 0;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.data[y * this.w + x] = c;
  }

  get(x: number, y: number): Color {
    x |= 0;
    y |= 0;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return 0;
    return this.data[y * this.w + x];
  }

  rect(x: number, y: number, w: number, h: number, c: Color): void {
    for (let yy = y; yy < y + h; yy++) {
      for (let xx = x; xx < x + w; xx++) {
        this.set(xx, yy, c);
      }
    }
  }

  /** Darken/brighten an existing pixel by factor (used for dithered shadows). */
  shadeAt(x: number, y: number, f: number): void {
    x |= 0;
    y |= 0;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = y * this.w + x;
    this.data[i] = scaleColor(this.data[i], f);
  }

  /** Copy a same-sized frame into this one, optionally offset for camera shake with a fill color. */
  copyFrom(other: Frame, dx = 0, dy = 0, fillColor: Color = 0): void {
    if (dx === 0 && dy === 0 && other.w === this.w && other.h === this.h) {
      this.data.set(other.data);
      return;
    }
    this.fill(fillColor);
    for (let y = 0; y < this.h; y++) {
      const sy = y - dy;
      if (sy < 0 || sy >= other.h) continue;
      const dstRow = y * this.w;
      const srcRow = sy * other.w;
      for (let x = 0; x < this.w; x++) {
        const sx = x - dx;
        if (sx < 0 || sx >= other.w) continue;
        this.data[dstRow + x] = other.data[srcRow + sx];
      }
    }
  }

  /** Blit non-zero pixels from a sprite frame onto this frame at top-left (ox, oy). */
  blit(sprite: Frame, ox: number, oy: number): void {
    const src = sprite.data;
    for (let y = 0; y < sprite.h; y++) {
      const dy = oy + y;
      if (dy < 0 || dy >= this.h) continue;
      const srcRow = y * sprite.w;
      const dstRow = dy * this.w;
      for (let x = 0; x < sprite.w; x++) {
        const col = src[srcRow + x];
        if (col === 0) continue;
        const dx = ox + x;
        if (dx >= 0 && dx < this.w) {
          this.data[dstRow + dx] = col;
        }
      }
    }
  }

  /** Blit to a 2D canvas context at 1:1 (CSS handles nearest-neighbor integer upscale). */
  present(ctx: CanvasRenderingContext2D): void {
    if (typeof ImageData === 'undefined' || typeof ctx.putImageData !== 'function') return;
    const copy = new Uint8ClampedArray(this.data.byteLength);
    copy.set(new Uint8Array(this.data.buffer, this.data.byteOffset, this.data.byteLength));
    const img = new ImageData(copy, this.w, this.h);
    ctx.putImageData(img, 0, 0);
  }
}
