function lzw(idx: Uint8Array): number[] {
  if (!idx.length) return [];
  const out: number[] = [];
  let cur = 0;
  let nb = 0;
  let size = 9;
  let next = 258;
  const dict = new Map<number, number>();
  const emit = (c: number) => {
    cur |= c << nb;
    nb += size;
    while (nb >= 8) {
      out.push(cur & 255);
      cur >>>= 8;
      nb -= 8;
    }
  };
  emit(256);
  let pre = idx[0];
  for (let i = 1; i < idx.length; i++) {
    const k = idx[i];
    const key = pre * 256 + k;
    const v = dict.get(key);
    if (v !== undefined) {
      pre = v;
      continue;
    }
    emit(pre);
    if (next === 4096) {
      emit(256);
      dict.clear();
      next = 258;
      size = 9;
    } else {
      if (next >= 1 << size) size++;
      dict.set(key, next++);
    }
    pre = k;
  }
  emit(pre);
  emit(257);
  if (nb > 0) out.push(cur & 255);
  return out;
}

export function buildGIF(
  imgs: Uint8Array[],
  w: number,
  h: number,
  pal: Uint8Array,
  delay: number[],
): Uint8Array {
  if (!imgs.length || w <= 0 || h <= 0 || pal.length < 768) {
    return new Uint8Array(0);
  }
  const o: number[] = [];
  const b = (v: number) => o.push(v & 255);
  const s = (v: number) => {
    b(v);
    b(v >> 8);
  };
  const str = (t: string) => {
    for (const c of t) b(c.charCodeAt(0));
  };
  str('GIF89a');
  s(w);
  s(h);
  b(0xf7);
  b(0);
  b(0);
  for (let i = 0; i < 768; i++) b(pal[i]);
  b(0x21);
  b(0xff);
  b(11);
  str('NETSCAPE2.0');
  b(3);
  b(1);
  s(0);
  b(0);
  let fk = 0;
  const expectedPixels = w * h;
  for (const rawIdx of imgs) {
    const idx =
      rawIdx.length === expectedPixels
        ? rawIdx
        : (() => {
            const fitted = new Uint8Array(expectedPixels);
            fitted.set(rawIdx.subarray(0, expectedPixels));
            return fitted;
          })();
    b(0x21);
    b(0xf9);
    b(4);
    b(0);
    s(delay[fk++] ?? 8);
    b(0);
    b(0);
    b(0x2c);
    s(0);
    s(0);
    s(w);
    s(h);
    b(0);
    b(8);
    const d = lzw(idx);
    for (let i = 0; i < d.length; i += 255) {
      const n = Math.min(255, d.length - i);
      b(n);
      for (let j = 0; j < n; j++) b(d[i + j]);
    }
    b(0);
  }
  b(0x3b);
  return new Uint8Array(o);
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(u: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < u.length; i++) c = CRC_TABLE[(c ^ u[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function buildZip(files: { name: string; data: Uint8Array }[]): Blob {
  const parts: BlobPart[] = [];
  const cen: Uint8Array[] = [];
  const enc = new TextEncoder();
  let off = 0;
  for (const f of files) {
    const nm = enc.encode(f.name);
    const crc = crc32(f.data);
    const sz = f.data.length;
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true);
    lh.setUint16(4, 20, true);
    lh.setUint16(6, 0x0800, true);
    lh.setUint16(12, 0x21, true);
    lh.setUint32(14, crc, true);
    lh.setUint32(18, sz, true);
    lh.setUint32(22, sz, true);
    lh.setUint16(26, nm.length, true);
    parts.push(new Uint8Array(lh.buffer), nm, new Uint8Array(f.data));
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true);
    ch.setUint16(4, 20, true);
    ch.setUint16(6, 20, true);
    ch.setUint16(8, 0x0800, true);
    ch.setUint16(14, 0x21, true);
    ch.setUint32(16, crc, true);
    ch.setUint32(20, sz, true);
    ch.setUint32(24, sz, true);
    ch.setUint16(28, nm.length, true);
    ch.setUint32(42, off, true);
    cen.push(new Uint8Array(ch.buffer), nm);
    off += 30 + nm.length + sz;
  }
  let cs = 0;
  cen.forEach((a) => {
    cs += a.length;
  });
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, cs, true);
  end.setUint32(16, off, true);
  return new Blob([...parts, ...cen.map((c) => new Uint8Array(c)), new Uint8Array(end.buffer)], {
    type: 'application/zip',
  });
}

function fread<T>(f: Blob, method: 'readAsText' | 'readAsArrayBuffer' | 'readAsDataURL'): Promise<T> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result as T);
    r.onerror = () => rej(r.error);
    r[method](f);
  });
}

export const readText = (f: Blob) => fread<string>(f, 'readAsText');
export const readBuf = (f: Blob) => fread<ArrayBuffer>(f, 'readAsArrayBuffer');
export const readURL = (f: Blob) => fread<string>(f, 'readAsDataURL');

export function dataURLtoBlob(u: string): Blob | null {
  try {
    const i = u.indexOf(',');
    const m = /data:([^;,]+)/.exec(u.slice(0, i));
    const bin = atob(u.slice(i + 1));
    const a = new Uint8Array(bin.length);
    for (let k = 0; k < bin.length; k++) a[k] = bin.charCodeAt(k);
    return new Blob([a], { type: m ? m[1] : 'audio/mpeg' });
  } catch {
    return null;
  }
}

export function triggerDownload(name: string, data: Blob | string | Uint8Array): void {
  const blob =
    data instanceof Blob
      ? data
      : data instanceof Uint8Array
        ? new Blob([new Uint8Array(data)])
        : new Blob([data], { type: 'application/json' });
  const u = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = u;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 4000);
}
