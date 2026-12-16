import decodeAMR from '@audio/decode-amr'

function readAscii(view, offset, length) {
  let out = ''
  for (let i = 0; i < length; i++) {
    out += String.fromCharCode(view.getUint8(offset + i))
  }
  return out
}

function findBoxes(view, start, end) {
  const boxes = []
  let off = start
  while (off + 8 <= end) {
    let size = view.getUint32(off)
    const type = readAscii(view, off + 4, 4)
    let headerSize = 8
    if (size === 1) {
      if (off + 16 > end) break
      const hi = view.getUint32(off + 8)
      const lo = view.getUint32(off + 12)
      size = hi * 4294967296 + lo
      headerSize = 16
    } else if (size === 0) {
      size = end - off
    }
    if (size < headerSize || off + size > end) break
    boxes.push({ type, dataStart: off + headerSize, end: off + size })
    off += size
  }
  return boxes
}

/**
 * Extracts a raw AMR-NB (#!AMR\n) or AMR-WB (#!AMR-WB\n) stream from a 3GP/MP4
 * container (or passes through raw AMR bytes unchanged). Returns null if the
 * buffer does not contain an AMR audio track.
 */
export function extractAmrFromBuffer(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer)
  if (
    bytes.length >= 6 &&
    bytes[0] === 0x23 &&
    bytes[1] === 0x21 &&
    bytes[2] === 0x41 &&
    bytes[3] === 0x4d &&
    bytes[4] === 0x52
  ) {
    return bytes
  }

  const view = new DataView(arrayBuffer)
  const topBoxes = findBoxes(view, 0, bytes.length)
  const moov = topBoxes.find((b) => b.type === 'moov')
  if (!moov) return null

  const traks = findBoxes(view, moov.dataStart, moov.end).filter((b) => b.type === 'trak')
  for (const trak of traks) {
    const mdia = findBoxes(view, trak.dataStart, trak.end).find((b) => b.type === 'mdia')
    if (!mdia) continue
    const minf = findBoxes(view, mdia.dataStart, mdia.end).find((b) => b.type === 'minf')
    if (!minf) continue
    const stbl = findBoxes(view, minf.dataStart, minf.end).find((b) => b.type === 'stbl')
    if (!stbl) continue

    const children = findBoxes(view, stbl.dataStart, stbl.end)
    const stsd = children.find((b) => b.type === 'stsd')
    const stsz = children.find((b) => b.type === 'stsz')
    const stsc = children.find((b) => b.type === 'stsc')
    const stco = children.find((b) => b.type === 'stco')
    const co64 = children.find((b) => b.type === 'co64')
    if (!stsd || !stsz || !stsc || (!stco && !co64)) continue

    if (stsd.dataStart + 16 > stsd.end) continue
    const entryCount = view.getUint32(stsd.dataStart + 4)
    if (entryCount < 1) continue
    const codec = readAscii(view, stsd.dataStart + 12, 4)
    if (codec !== 'samr' && codec !== 'sawb') continue

    if (stsz.dataStart + 12 > stsz.end) continue
    const uniformSize = view.getUint32(stsz.dataStart + 4)
    const sampleCount = view.getUint32(stsz.dataStart + 8)
    if (sampleCount === 0) continue

    const sampleSizes = new Uint32Array(sampleCount)
    if (uniformSize > 0) {
      sampleSizes.fill(uniformSize)
    } else {
      if (stsz.dataStart + 12 + sampleCount * 4 > stsz.end) continue
      for (let i = 0; i < sampleCount; i++) {
        sampleSizes[i] = view.getUint32(stsz.dataStart + 12 + i * 4)
      }
    }

    const chunkOffsets = []
    if (stco) {
      if (stco.dataStart + 8 > stco.end) continue
      const n = view.getUint32(stco.dataStart + 4)
      if (stco.dataStart + 8 + n * 4 > stco.end) continue
      for (let i = 0; i < n; i++) {
        chunkOffsets.push(view.getUint32(stco.dataStart + 8 + i * 4))
      }
    } else {
      if (co64.dataStart + 8 > co64.end) continue
      const n = view.getUint32(co64.dataStart + 4)
      if (co64.dataStart + 8 + n * 8 > co64.end) continue
      for (let i = 0; i < n; i++) {
        const hi = view.getUint32(co64.dataStart + 8 + i * 8)
        const lo = view.getUint32(co64.dataStart + 12 + i * 8)
        chunkOffsets.push(hi * 4294967296 + lo)
      }
    }

    if (stsc.dataStart + 8 > stsc.end) continue
    const stscCount = view.getUint32(stsc.dataStart + 4)
    if (stscCount === 0 || stsc.dataStart + 8 + stscCount * 12 > stsc.end) continue
    const stscEntries = []
    for (let i = 0; i < stscCount; i++) {
      const base = stsc.dataStart + 8 + i * 12
      stscEntries.push({
        firstChunk: view.getUint32(base),
        samplesPerChunk: view.getUint32(base + 4),
      })
    }

    const header = codec === 'sawb' ? '#!AMR-WB\n' : '#!AMR\n'
    let totalSampleBytes = 0
    for (let i = 0; i < sampleCount; i++) totalSampleBytes += sampleSizes[i]
    if (totalSampleBytes === 0) return null

    const out = new Uint8Array(header.length + totalSampleBytes)
    for (let i = 0; i < header.length; i++) out[i] = header.charCodeAt(i)

    let writePos = header.length
    let sampleIdx = 0
    let stscIdx = 0
    for (let chunkIdx = 0; chunkIdx < chunkOffsets.length && sampleIdx < sampleCount; chunkIdx++) {
      const chunkNum = chunkIdx + 1
      while (stscIdx + 1 < stscEntries.length && chunkNum >= stscEntries[stscIdx + 1].firstChunk) {
        stscIdx++
      }
      const spc = stscEntries[stscIdx].samplesPerChunk
      let fileOff = chunkOffsets[chunkIdx]
      for (let s = 0; s < spc && sampleIdx < sampleCount; s++) {
        const sz = sampleSizes[sampleIdx++]
        if (fileOff + sz > bytes.length) break
        out.set(bytes.subarray(fileOff, fileOff + sz), writePos)
        writePos += sz
        fileOff += sz
      }
    }
    return writePos > header.length ? out.subarray(0, writePos) : null
  }

  return null
}

/**
 * Encodes Float32 PCM channel buffers into a 16-bit PCM WAV byte array.
 */
export function encodeWav(channelData, sampleRate) {
  const numChannels = channelData.length
  const frameCount = channelData[0].length
  const bytesPerSample = 2
  const dataLen = frameCount * numChannels * bytesPerSample
  const buffer = new ArrayBuffer(44 + dataLen)
  const view = new DataView(buffer)

  const writeStr = (offset, str) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i))
  }

  writeStr(0, 'RIFF')
  view.setUint32(4, 36 + dataLen, true)
  writeStr(8, 'WAVE')
  writeStr(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, numChannels, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * numChannels * bytesPerSample, true)
  view.setUint16(32, numChannels * bytesPerSample, true)
  view.setUint16(34, 16, true)
  writeStr(36, 'data')
  view.setUint32(40, dataLen, true)

  let offset = 44
  for (let i = 0; i < frameCount; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, channelData[ch][i]))
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true)
      offset += 2
    }
  }

  return new Uint8Array(buffer)
}

/**
 * Fetches an AMR / 3GP-AMR URL, decodes it in-browser via opencore-amr WASM,
 * and returns a playable WAV object URL.
 */
export async function decodeAmrUrlToWavBlobUrl(url) {
  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(`Failed to fetch audio (${response.status})`)
  }
  const arrayBuffer = await response.arrayBuffer()
  const amrBytes = extractAmrFromBuffer(arrayBuffer)
  if (!amrBytes) {
    throw new Error('Unsupported audio format')
  }
  const { channelData, sampleRate } = await decodeAMR(amrBytes)
  if (!channelData?.length || !channelData[0]?.length || !sampleRate) {
    throw new Error('Failed to decode AMR audio')
  }
  const wavBytes = encodeWav(channelData, sampleRate)
  const blob = new Blob([wavBytes], { type: 'audio/wav' })
  return URL.createObjectURL(blob)
}

