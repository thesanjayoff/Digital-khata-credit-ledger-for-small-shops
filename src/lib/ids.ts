let fallback = 0;

export function randomId(prefix = ''): string {
  try {
    const uuid = globalThis.crypto?.randomUUID?.();
    if (uuid) return prefix + uuid;
  } catch {
    /* ignore */
  }
  const bytes = new Uint8Array(16);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  fallback += 1;
  return `${prefix}${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}${fallback.toString(36)}`.slice(0, prefix.length + 36);
}

export function newDeviceId(): string {
  return 'dev-' + randomId().slice(0, 12);
}

/** Deterministic pseudo-random generator for demo data and simulations. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function stableUuid(seed: string, index: number): string {
  const enc = new TextEncoder().encode(`${seed}:${index}`);
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5 ^ 0x5bd1e995;
  for (let i = 0; i < enc.length; i++) {
    h1 = Math.imul(h1 ^ enc[i], 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ enc[i], 0x85ebca6b) >>> 0;
  }
  const hex = (n: number) => (n >>> 0).toString(16).padStart(8, '0');
  return `${hex(h1)}-${hex(h2).slice(0, 4)}-4${hex(h1 ^ h2).slice(0, 3)}-8${hex(h2).slice(0, 3)}-${hex(h1 ^ 0xabcdef)}${hex(h2 ^ 0x123456).slice(0, 4)}`;
}
