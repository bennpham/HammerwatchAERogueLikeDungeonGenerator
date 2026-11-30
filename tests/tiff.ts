/** An uncompressed little-endian TIFF the way HW2's TinyTIFFWriter lays one out: one strip, interleaved. */
export function layeredTiff(width: number, height: number, channels: number, pixels: number[]): Uint8Array {
  const entries: Array<[tag: number, type: number, value: number]> = [
    [256, 3, width],
    [257, 3, height],
    [258, 3, 8],
    [259, 3, 1],
    [262, 3, 2],
    [273, 4, 0],
    [277, 3, channels],
    [284, 3, 1]
  ]
  const ifdSize = 2 + entries.length * 12 + 4
  const data = 8 + ifdSize
  const out = new Uint8Array(data + pixels.length)
  const v = new DataView(out.buffer)
  out.set([0x49, 0x49, 42, 0])
  v.setUint32(4, 8, true)
  v.setUint16(8, entries.length, true)
  entries.forEach(([tag, type, value], i) => {
    const e = 10 + i * 12
    v.setUint16(e, tag, true)
    v.setUint16(e + 2, type, true)
    v.setUint32(e + 4, 1, true)
    if (type === 3) v.setUint16(e + 8, value, true)
    else v.setUint32(e + 8, tag === 273 ? data : value, true)
  })
  out.set(pixels, data)
  return out
}
