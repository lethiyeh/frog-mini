const EXP_TABLE = new Array(256)
const LOG_TABLE = new Array(256)

for (let i = 0; i < 8; i += 1) EXP_TABLE[i] = 1 << i
for (let i = 8; i < 256; i += 1) {
  EXP_TABLE[i] = EXP_TABLE[i - 4] ^ EXP_TABLE[i - 5] ^ EXP_TABLE[i - 6] ^ EXP_TABLE[i - 8]
}
for (let i = 0; i < 255; i += 1) LOG_TABLE[EXP_TABLE[i]] = i

function glog(n) {
  if (n < 1) throw new Error("glog")
  return LOG_TABLE[n]
}

function gexp(n) {
  while (n < 0) n += 255
  while (n >= 256) n -= 255
  return EXP_TABLE[n]
}

function multiplyPoly(a, b) {
  const result = new Array(a.length + b.length - 1).fill(0)
  for (let i = 0; i < a.length; i += 1) {
    for (let j = 0; j < b.length; j += 1) {
      result[i + j] ^= gexp(glog(a[i]) + glog(b[j]))
    }
  }
  return result
}

function getRsGenerator(degree) {
  let poly = [1]
  for (let i = 0; i < degree; i += 1) {
    poly = multiplyPoly(poly, [1, gexp(i)])
  }
  return poly
}

function getRsRemainder(data, degree) {
  const generator = getRsGenerator(degree)
  const result = data.concat(new Array(degree).fill(0))

  for (let i = 0; i < data.length; i += 1) {
    const coef = result[i]
    if (coef === 0) continue
    for (let j = 0; j < generator.length; j += 1) {
      result[i + j] ^= gexp(glog(generator[j]) + glog(coef))
    }
  }

  return result.slice(result.length - degree)
}

function appendBits(buffer, value, length) {
  for (let i = length - 1; i >= 0; i -= 1) {
    buffer.push(((value >>> i) & 1) === 1)
  }
}

function stringToBytes(text) {
  return String(text || "").split("").map(char => char.charCodeAt(0) & 0xff)
}

function buildDataCodewords(text) {
  const bytes = stringToBytes(text)
  if (bytes.length > 106) throw new Error("QR payload too long")

  const bits = []
  appendBits(bits, 4, 4)
  appendBits(bits, bytes.length, 8)
  bytes.forEach(byte => appendBits(bits, byte, 8))

  const maxBits = 108 * 8
  appendBits(bits, 0, Math.min(4, maxBits - bits.length))
  while (bits.length % 8 !== 0) bits.push(false)

  const data = []
  for (let i = 0; i < bits.length; i += 8) {
    let value = 0
    for (let j = 0; j < 8; j += 1) value = (value << 1) | (bits[i + j] ? 1 : 0)
    data.push(value)
  }

  const pads = [0xec, 0x11]
  let padIndex = 0
  while (data.length < 108) {
    data.push(pads[padIndex % 2])
    padIndex += 1
  }

  return data
}

function createMatrix(size) {
  return Array.from({ length: size }).map(() => new Array(size).fill(null))
}

function setModule(matrix, reserved, row, col, dark) {
  if (row < 0 || col < 0 || row >= matrix.length || col >= matrix.length) return
  matrix[row][col] = dark
  reserved[row][col] = true
}

function addFinder(matrix, reserved, row, col) {
  for (let r = -1; r <= 7; r += 1) {
    for (let c = -1; c <= 7; c += 1) {
      const rr = row + r
      const cc = col + c
      if (rr < 0 || cc < 0 || rr >= matrix.length || cc >= matrix.length) continue
      const dark = (r >= 0 && r <= 6 && (c === 0 || c === 6)) ||
        (c >= 0 && c <= 6 && (r === 0 || r === 6)) ||
        (r >= 2 && r <= 4 && c >= 2 && c <= 4)
      setModule(matrix, reserved, rr, cc, dark)
    }
  }
}

function addAlignment(matrix, reserved, centerRow, centerCol) {
  for (let r = -2; r <= 2; r += 1) {
    for (let c = -2; c <= 2; c += 1) {
      const dark = Math.max(Math.abs(r), Math.abs(c)) !== 1
      setModule(matrix, reserved, centerRow + r, centerCol + c, dark)
    }
  }
}

function getBchDigit(data) {
  let digit = 0
  while (data !== 0) {
    digit += 1
    data >>>= 1
  }
  return digit
}

function getBchTypeInfo(data) {
  let d = data << 10
  const g = 0x537
  while (getBchDigit(d) - getBchDigit(g) >= 0) {
    d ^= g << (getBchDigit(d) - getBchDigit(g))
  }
  return ((data << 10) | d) ^ 0x5412
}

function addFormatInfo(matrix, reserved, maskPattern) {
  const data = (1 << 3) | maskPattern
  const bits = getBchTypeInfo(data)
  const size = matrix.length

  for (let i = 0; i < 15; i += 1) {
    const dark = ((bits >> i) & 1) === 1
    if (i < 6) setModule(matrix, reserved, i, 8, dark)
    else if (i < 8) setModule(matrix, reserved, i + 1, 8, dark)
    else setModule(matrix, reserved, size - 15 + i, 8, dark)

    if (i < 8) setModule(matrix, reserved, 8, size - i - 1, dark)
    else if (i < 9) setModule(matrix, reserved, 8, 15 - i - 1 + 1, dark)
    else setModule(matrix, reserved, 8, 15 - i - 1, dark)
  }

  setModule(matrix, reserved, size - 8, 8, true)
}

function setupPatterns(matrix, reserved) {
  const size = matrix.length
  addFinder(matrix, reserved, 0, 0)
  addFinder(matrix, reserved, size - 7, 0)
  addFinder(matrix, reserved, 0, size - 7)
  addAlignment(matrix, reserved, 30, 30)

  for (let i = 8; i < size - 8; i += 1) {
    setModule(matrix, reserved, 6, i, i % 2 === 0)
    setModule(matrix, reserved, i, 6, i % 2 === 0)
  }
}

function mask(row, col) {
  return (row + col) % 2 === 0
}

function placeData(matrix, reserved, codewords) {
  const size = matrix.length
  const bits = []
  codewords.forEach(byte => appendBits(bits, byte, 8))
  let bitIndex = 0
  let upward = true

  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col -= 1
    for (let offset = 0; offset < size; offset += 1) {
      const row = upward ? size - 1 - offset : offset
      for (let c = 0; c < 2; c += 1) {
        const cc = col - c
        if (reserved[row][cc]) continue
        const rawDark = bitIndex < bits.length ? bits[bitIndex] : false
        matrix[row][cc] = rawDark !== mask(row, cc)
        bitIndex += 1
      }
    }
    upward = !upward
  }
}

function createQrMatrix(text) {
  const size = 37
  const ecCount = 26
  const data = buildDataCodewords(text)
  const ec = getRsRemainder(data, ecCount)
  const matrix = createMatrix(size)
  const reserved = createMatrix(size)

  setupPatterns(matrix, reserved)
  addFormatInfo(matrix, reserved, 0)
  placeData(matrix, reserved, data.concat(ec))

  return matrix.map(row => row.map(Boolean))
}

function drawQrToCanvas(canvasId, text, options = {}) {
  const matrix = createQrMatrix(text)
  const size = matrix.length
  const cellSize = Number(options.cellSize || 6)
  const quiet = Number(options.quiet || 4)
  const pixelSize = (size + quiet * 2) * cellSize
  const ctx = wx.createCanvasContext(canvasId, options.page)

  ctx.setFillStyle("#FFFFFF")
  ctx.fillRect(0, 0, pixelSize, pixelSize)
  ctx.setFillStyle("#2E2E34")
  matrix.forEach((row, r) => {
    row.forEach((dark, c) => {
      if (!dark) return
      ctx.fillRect((c + quiet) * cellSize, (r + quiet) * cellSize, cellSize, cellSize)
    })
  })
  ctx.draw()

  return pixelSize
}

module.exports = {
  createQrMatrix,
  drawQrToCanvas
}
