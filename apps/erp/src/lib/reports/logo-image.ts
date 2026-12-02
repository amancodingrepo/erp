import { deflateSync, inflateSync } from "zlib";
import type { ReportPdfLogo } from "@/lib/pdf/simple";

/** JPEG pixel size. Grayscale and CMYK frames are skipped. */
export function jpegSize(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let i = 2;
  while (i + 8 < bytes.length) {
    if (bytes[i] !== 0xff) return null;
    const marker = bytes[i + 1]!;
    if (marker === 0xd9) return null;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
      i += 2;
      continue;
    }
    const len = (bytes[i + 2]! << 8) | bytes[i + 3]!;
    if (len < 2 || i + 2 + len > bytes.length) return null;
    const sof =
      marker >= 0xc0 &&
      marker <= 0xcf &&
      marker !== 0xc4 &&
      marker !== 0xc8 &&
      marker !== 0xcc;
    if (sof) {
      const height = (bytes[i + 5]! << 8) | bytes[i + 6]!;
      const width = (bytes[i + 7]! << 8) | bytes[i + 8]!;
      const components = bytes[i + 9];
      if (!width || !height || components !== 3) return null;
      return { width, height };
    }
    i += 2 + len;
  }
  return null;
}

function paeth(a: number, b: number, c: number) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

/** 8-bit RGB or RGBA PNG, not interlaced, flattened onto white. */
export function pngRgb(bytes: Uint8Array): { width: number; height: number; rgb: Buffer } | null {
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  if (bytes.length < sig.length || sig.some((b, i) => bytes[i] !== b)) return null;
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = -1;
  let interlace = 1;
  const idat: Buffer[] = [];
  while (offset + 8 <= bytes.length) {
    const len = new DataView(bytes.buffer, bytes.byteOffset + offset, 4).getUint32(0);
    const type = String.fromCharCode(
      bytes[offset + 4]!,
      bytes[offset + 5]!,
      bytes[offset + 6]!,
      bytes[offset + 7]!,
    );
    if (offset + 12 + len > bytes.length) return null;
    const data = Buffer.from(bytes.subarray(offset + 8, offset + 8 + len));
    if (type === "IHDR") {
      if (len < 13) return null;
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8]!;
      colorType = data[9]!;
      interlace = data[12]!;
    } else if (type === "IDAT") {
      idat.push(data);
    } else if (type === "IEND") {
      break;
    }
    offset += 12 + len;
  }
  if (!width || !height || bitDepth !== 8 || interlace !== 0) return null;
  if (colorType !== 2 && colorType !== 6) return null;
  const bpp = colorType === 6 ? 4 : 3;
  let raw: Buffer;
  try {
    raw = inflateSync(Buffer.concat(idat));
  } catch {
    return null;
  }
  const stride = width * bpp;
  if (raw.length < height * (stride + 1)) return null;
  const out = Buffer.alloc(width * height * 3);
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)]!;
    const row = raw.subarray(y * (stride + 1) + 1, y * (stride + 1) + 1 + stride);
    const recon = Buffer.alloc(stride);
    for (let i = 0; i < stride; i++) {
      const left = i >= bpp ? recon[i - bpp]! : 0;
      const up = prev[i]!;
      const ul = i >= bpp ? prev[i - bpp]! : 0;
      const x = row[i]!;
      let v = x;
      if (filter === 1) v = (x + left) & 255;
      else if (filter === 2) v = (x + up) & 255;
      else if (filter === 3) v = (x + Math.floor((left + up) / 2)) & 255;
      else if (filter === 4) v = (x + paeth(left, up, ul)) & 255;
      else if (filter !== 0) return null;
      recon[i] = v;
    }
    for (let x = 0; x < width; x++) {
      const s = x * bpp;
      const alpha = bpp === 4 ? recon[s + 3]! / 255 : 1;
      const o = (y * width + x) * 3;
      out[o] = Math.round(recon[s]! * alpha + 255 * (1 - alpha));
      out[o + 1] = Math.round(recon[s + 1]! * alpha + 255 * (1 - alpha));
      out[o + 2] = Math.round(recon[s + 2]! * alpha + 255 * (1 - alpha));
    }
    prev = recon;
  }
  return { width, height, rgb: out };
}

/** PDF image for a stored PNG or JPEG. WebP and other types return null. */
export function logoForPdf(mime: string, bytes: Uint8Array): ReportPdfLogo | null {
  if (mime === "image/jpeg") {
    const size = jpegSize(bytes);
    if (!size) return null;
    return { ...size, filter: "DCTDecode", data: bytes };
  }
  if (mime === "image/png") {
    const image = pngRgb(bytes);
    if (!image) return null;
    return {
      width: image.width,
      height: image.height,
      filter: "FlateDecode",
      data: deflateSync(image.rgb),
    };
  }
  return null;
}
