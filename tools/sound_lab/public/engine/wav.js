// Mono PCM WAV writer. Playdate's pdc turns .wav into its own compressed .pda at build time.
export function encodeWav(samples, sampleRate, bits = 16) {
  const n = samples.length;
  const bytes = bits / 8;
  const dataLen = n * bytes;
  const buf = new ArrayBuffer(44 + dataLen);
  const v = new DataView(buf);
  const tag = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  tag(0, 'RIFF'); v.setUint32(4, 36 + dataLen, true); tag(8, 'WAVE');
  tag(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * bytes, true);
  v.setUint16(32, bytes, true); v.setUint16(34, bits, true);
  tag(36, 'data'); v.setUint32(40, dataLen, true);
  let o = 44;
  for (let i = 0; i < n; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    if (bits === 8) v.setUint8(o++, Math.round(s * 127 + 128));
    else { v.setInt16(o, Math.round(s * 32767), true); o += 2; }
  }
  return new Uint8Array(buf);
}
