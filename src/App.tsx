import React, { useEffect, useMemo, useRef, useState } from 'react'
import { create, all } from 'mathjs'

const math = create(all, { number: 'number', precision: 64 })

type TabKey = 'standard' | 'scientific' | 'programmer' | 'matrix' | 'unit' | 'graph'

const TABS: { key: TabKey; label: string; sub: string }[] = [
  { key: 'standard', label: 'Standard', sub: 'Everyday' },
  { key: 'scientific', label: 'Scientific', sub: 'Trig + Log' },
  { key: 'programmer', label: 'Programmer', sub: 'Binary + Bitwise' },
  { key: 'matrix', label: 'Matrix', sub: 'Linear Algebra' },
  { key: 'unit', label: 'Units', sub: 'Convert' },
  { key: 'graph', label: 'Graph', sub: 'Plot f(x)' },
]

const formatNumber = (value: number) => {
  if (!Number.isFinite(value)) return 'Error'
  if (Math.abs(value) >= 1e12 || (Math.abs(value) > 0 && Math.abs(value) < 1e-6)) {
    return value.toExponential(6)
  }
  return value.toLocaleString(undefined, { maximumFractionDigits: 10 })
}

const normalizeExpression = (input: string) => {
  let expr = input
  expr = expr.replace(/%/g, '*0.01')
  return expr
}

const toRad = (deg: number) => (deg * Math.PI) / 180
const toDeg = (rad: number) => (rad * 180) / Math.PI

const buildScope = (degMode: boolean) => ({
  sin: (x: number) => Math.sin(degMode ? toRad(x) : x),
  cos: (x: number) => Math.cos(degMode ? toRad(x) : x),
  tan: (x: number) => Math.tan(degMode ? toRad(x) : x),
  asin: (x: number) => (degMode ? toDeg(Math.asin(x)) : Math.asin(x)),
  acos: (x: number) => (degMode ? toDeg(Math.acos(x)) : Math.acos(x)),
  atan: (x: number) => (degMode ? toDeg(Math.atan(x)) : Math.atan(x)),
  ln: (x: number) => Math.log(x),
  log: (x: number) => Math.log10(x),
  abs: (x: number) => Math.abs(x),
  exp: (x: number) => Math.exp(x),
  pi: Math.PI,
  e: Math.E,
})

const safeEvaluate = (expression: string, degMode: boolean) => {
  const scope = buildScope(degMode)
  try {
    const result = math.evaluate(normalizeExpression(expression), scope)
    if (typeof result === 'number') return formatNumber(result)
    if (Array.isArray(result)) return JSON.stringify(result)
    if (result?.toString) return result.toString()
    return 'Error'
  } catch {
    return 'Error'
  }
}

const useHistory = () => {
  const [items, setItems] = useState<{ expr: string; result: string }[]>([])
  const add = (expr: string, result: string) => {
    setItems((prev) => [{ expr, result }, ...prev].slice(0, 10))
  }
  return { items, add }
}

const standardKeys = [
  'C', 'DEL', '(', ')',
  '7', '8', '9', '/',
  '4', '5', '6', '*',
  '1', '2', '3', '-',
  '0', '.', '%', '+',
  '='
]

const scientificKeys = [
  'sin(', 'cos(', 'tan(', 'log(',
  'ln(', 'sqrt(', '^', 'pi',
  'abs(', 'exp(', '!', 'e',
  ...standardKeys,
]

const matrixEmpty = (size: 2 | 3) => Array.from({ length: size }, () => Array(size).fill(0))

const parseMatrixInput = (value: string) => {
  const num = Number(value)
  return Number.isFinite(num) ? num : 0
}

const addMatrix = (a: number[][], b: number[][]) => a.map((row, i) => row.map((v, j) => v + b[i][j]))
const subMatrix = (a: number[][], b: number[][]) => a.map((row, i) => row.map((v, j) => v - b[i][j]))
const mulMatrix = (a: number[][], b: number[][]) => {
  const size = a.length
  const out = matrixEmpty(size as 2 | 3)
  for (let i = 0; i < size; i += 1) {
    for (let j = 0; j < size; j += 1) {
      let sum = 0
      for (let k = 0; k < size; k += 1) sum += a[i][k] * b[k][j]
      out[i][j] = sum
    }
  }
  return out
}

const det2 = (m: number[][]) => m[0][0] * m[1][1] - m[0][1] * m[1][0]
const det3 = (m: number[][]) => {
  const [a, b, c] = m[0]
  const [d, e, f] = m[1]
  const [g, h, i] = m[2]
  return a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g)
}

const inverse2 = (m: number[][]) => {
  const det = det2(m)
  if (det === 0) return null
  const inv = [
    [m[1][1] / det, -m[0][1] / det],
    [-m[1][0] / det, m[0][0] / det],
  ]
  return inv
}

const unitGroups = {
  length: {
    name: 'Length',
    units: {
      m: 1,
      km: 1000,
      cm: 0.01,
      mm: 0.001,
      mi: 1609.344,
      ft: 0.3048,
      in: 0.0254,
    },
  },
  mass: {
    name: 'Mass',
    units: {
      kg: 1,
      g: 0.001,
      lb: 0.45359237,
      oz: 0.028349523125,
    },
  },
  temp: {
    name: 'Temperature',
    units: {
      C: 1,
      F: 1,
      K: 1,
    },
  },
}

type UnitGroup = keyof typeof unitGroups

const convertUnits = (group: UnitGroup, value: number, from: string, to: string) => {
  if (group === 'temp') {
    const c = from === 'C'
      ? value
      : from === 'F'
        ? (value - 32) * (5 / 9)
        : value - 273.15
    if (to === 'C') return c
    if (to === 'F') return c * (9 / 5) + 32
    return c + 273.15
  }
  const units = unitGroups[group].units as Record<string, number>
  const base = value * units[from]
  return base / units[to]
}

const parseBigInt = (value: string, base: number) => {
  const clean = value.trim().toLowerCase()
  if (!clean) return 0n
  if (base === 2) return BigInt(`0b${clean}`)
  if (base === 8) return BigInt(`0o${clean}`)
  if (base === 16) return BigInt(`0x${clean}`)
  return BigInt(clean)
}

const formatBigInt = (value: bigint, base: number) => value.toString(base).toUpperCase()

const App: React.FC = () => {
  const [tab, setTab] = useState<TabKey>('standard')
  const [expression, setExpression] = useState('')
  const [result, setResult] = useState('0')
  const [degMode, setDegMode] = useState(true)
  const history = useHistory()

  const [progBase, setProgBase] = useState(10)
  const [progA, setProgA] = useState('')
  const [progB, setProgB] = useState('')
  const [progOp, setProgOp] = useState<'AND' | 'OR' | 'XOR' | 'NOT' | 'SHL' | 'SHR'>('AND')

  const [matrixSize, setMatrixSize] = useState<2 | 3>(2)
  const [matrixA, setMatrixA] = useState<number[][]>(() => matrixEmpty(2))
  const [matrixB, setMatrixB] = useState<number[][]>(() => matrixEmpty(2))
  const [matrixResult, setMatrixResult] = useState<string>('')

  const [unitGroup, setUnitGroup] = useState<UnitGroup>('length')
  const [unitValue, setUnitValue] = useState('1')
  const [unitFrom, setUnitFrom] = useState('m')
  const [unitTo, setUnitTo] = useState('km')

  const [graphExpr, setGraphExpr] = useState('sin(x)')
  const [xMin, setXMin] = useState('-10')
  const [xMax, setXMax] = useState('10')
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const units = Object.keys(unitGroups[unitGroup].units)
    setUnitFrom(units[0])
    setUnitTo(units[1] ?? units[0])
  }, [unitGroup])

  useEffect(() => {
    setMatrixA(matrixEmpty(matrixSize))
    setMatrixB(matrixEmpty(matrixSize))
    setMatrixResult('')
  }, [matrixSize])

  const scope = useMemo(() => buildScope(degMode), [degMode])

  const handleKey = (key: string) => {
    if (key === 'C') {
      setExpression('')
      setResult('0')
      return
    }
    if (key === 'DEL') {
      setExpression((prev) => prev.slice(0, -1))
      return
    }
    if (key === '=') {
      const nextResult = safeEvaluate(expression, degMode)
      setResult(nextResult)
      if (expression.trim()) history.add(expression, nextResult)
      return
    }
    if (key === 'pi') {
      setExpression((prev) => prev + 'pi')
      return
    }
    if (key === 'e') {
      setExpression((prev) => prev + 'e')
      return
    }
    if (key === '^') {
      setExpression((prev) => prev + '^')
      return
    }
    if (key === '!') {
      setExpression((prev) => prev + '!')
      return
    }
    setExpression((prev) => prev + key)
  }

  const progComputed = useMemo(() => {
    try {
      const a = parseBigInt(progA || '0', progBase)
      const b = parseBigInt(progB || '0', progBase)
      let out = a
      if (progOp === 'AND') out = a & b
      if (progOp === 'OR') out = a | b
      if (progOp === 'XOR') out = a ^ b
      if (progOp === 'NOT') out = ~a
      if (progOp === 'SHL') out = a << BigInt(Number(b))
      if (progOp === 'SHR') out = a >> BigInt(Number(b))
      return {
        dec: formatBigInt(out, 10),
        hex: formatBigInt(out, 16),
        oct: formatBigInt(out, 8),
        bin: formatBigInt(out, 2),
      }
    } catch {
      return { dec: 'Error', hex: 'Error', oct: 'Error', bin: 'Error' }
    }
  }, [progA, progB, progBase, progOp])

  const unitResult = useMemo(() => {
    const value = Number(unitValue)
    if (!Number.isFinite(value)) return '?'
    const converted = convertUnits(unitGroup, value, unitFrom, unitTo)
    return formatNumber(converted)
  }, [unitGroup, unitValue, unitFrom, unitTo])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const width = canvas.width
    const height = canvas.height
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    ctx.clearRect(0, 0, width, height)

    const minX = Number(xMin)
    const maxX = Number(xMax)
    if (!Number.isFinite(minX) || !Number.isFinite(maxX) || minX === maxX) return

    const points: { x: number; y: number }[] = []
    for (let i = 0; i <= 400; i += 1) {
      const x = minX + (i / 400) * (maxX - minX)
      try {
        const y = math.evaluate(normalizeExpression(graphExpr), { ...scope, x }) as number
        if (Number.isFinite(y)) points.push({ x, y })
      } catch {
        // skip
      }
    }

    if (!points.length) return

    const ys = points.map((p) => p.y)
    const minY = Math.min(...ys)
    const maxY = Math.max(...ys)
    const padY = (maxY - minY) * 0.1 || 1
    const y0 = minY - padY
    const y1 = maxY + padY

    const toCanvasX = (x: number) => ((x - minX) / (maxX - minX)) * width
    const toCanvasY = (y: number) => height - ((y - y0) / (y1 - y0)) * height

    ctx.strokeStyle = 'rgba(255,255,255,0.12)'
    ctx.lineWidth = 1

    for (let i = 0; i <= 10; i += 1) {
      const x = (i / 10) * width
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, height)
      ctx.stroke()
    }

    for (let i = 0; i <= 8; i += 1) {
      const y = (i / 8) * height
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(width, y)
      ctx.stroke()
    }

    ctx.strokeStyle = 'rgba(255,255,255,0.35)'
    ctx.lineWidth = 1.5
    if (minX < 0 && maxX > 0) {
      const xAxis = toCanvasX(0)
      ctx.beginPath()
      ctx.moveTo(xAxis, 0)
      ctx.lineTo(xAxis, height)
      ctx.stroke()
    }
    if (y0 < 0 && y1 > 0) {
      const yAxis = toCanvasY(0)
      ctx.beginPath()
      ctx.moveTo(0, yAxis)
      ctx.lineTo(width, yAxis)
      ctx.stroke()
    }

    ctx.strokeStyle = '#ffcf6f'
    ctx.lineWidth = 2
    ctx.beginPath()
    points.forEach((point, index) => {
      const cx = toCanvasX(point.x)
      const cy = toCanvasY(point.y)
      if (index === 0) ctx.moveTo(cx, cy)
      else ctx.lineTo(cx, cy)
    })
    ctx.stroke()
  }, [graphExpr, xMin, xMax, scope])

  const matrixButton = (label: string, onClick: () => void) => (
    <button className="matrix-action" type="button" onClick={onClick}>
      {label}
    </button>
  )

  const runMatrix = (mode: 'add' | 'sub' | 'mul' | 'det' | 'inv') => {
    const a = matrixA
    const b = matrixB
    if (mode === 'add') {
      setMatrixResult(JSON.stringify(addMatrix(a, b)))
      return
    }
    if (mode === 'sub') {
      setMatrixResult(JSON.stringify(subMatrix(a, b)))
      return
    }
    if (mode === 'mul') {
      setMatrixResult(JSON.stringify(mulMatrix(a, b)))
      return
    }
    if (mode === 'det') {
      const det = matrixSize === 2 ? det2(a) : det3(a)
      setMatrixResult(formatNumber(det))
      return
    }
    if (mode === 'inv') {
      if (matrixSize !== 2) {
        setMatrixResult('Inverse supported for 2x2 only')
        return
      }
      const inv = inverse2(a)
      setMatrixResult(inv ? JSON.stringify(inv) : 'Matrix is singular')
    }
  }

  return (
    <div className="app">
      <header className="hero">
        <div className="hero-text">
          <p className="eyebrow">Calculator Suite</p>
          <h1>Precision meets personality.</h1>
          <p className="sub">
            A full-spectrum calculator with scientific depth, matrix muscle, programmer power,
            unit conversion, and live graphing.
          </p>
        </div>
        <div className="hero-card">
          <div className="glow" />
          <div className="display">
            <div className="display-expression">{expression || '0'}</div>
            <div className="display-result">{result}</div>
          </div>
          <div className="display-row">
            <button
              className={`pill ${degMode ? 'active' : ''}`}
              type="button"
              onClick={() => setDegMode(true)}
            >
              DEG
            </button>
            <button
              className={`pill ${!degMode ? 'active' : ''}`}
              type="button"
              onClick={() => setDegMode(false)}
            >
              RAD
            </button>
            <span className="chip">Offline</span>
          </div>
        </div>
      </header>

      <nav className="tab-row">
        {TABS.map((item) => (
          <button
            key={item.key}
            className={`tab ${tab === item.key ? 'active' : ''}`}
            type="button"
            onClick={() => setTab(item.key)}
          >
            <span>{item.label}</span>
            <em>{item.sub}</em>
          </button>
        ))}
      </nav>

      <main className="panel">
        {(tab === 'standard' || tab === 'scientific') && (
          <section className="calc-grid">
            <div className="calc-keypad">
              <div className="keypad-grid">
                {(tab === 'scientific' ? scientificKeys : standardKeys).map((key) => (
                  <button
                    key={`${tab}-${key}`}
                    className={`key ${key === '=' ? 'equals' : ''}`}
                    type="button"
                    onClick={() => handleKey(key)}
                  >
                    {key}
                  </button>
                ))}
              </div>
            </div>
            <aside className="calc-side">
              <div className="panel-card">
                <h3>Live Preview</h3>
                <p className="expr">{expression || 'Type or tap keys'}</p>
                <p className="preview">{safeEvaluate(expression || '0', degMode)}</p>
              </div>
              <div className="panel-card">
                <h3>History</h3>
                <div className="history">
                  {history.items.length === 0 && <p className="muted">No calculations yet.</p>}
                  {history.items.map((item, index) => (
                    <button
                      key={`${item.expr}-${index}`}
                      type="button"
                      className="history-item"
                      onClick={() => {
                        setExpression(item.expr)
                        setResult(item.result)
                      }}
                    >
                      <span>{item.expr}</span>
                      <strong>{item.result}</strong>
                    </button>
                  ))}
                </div>
              </div>
            </aside>
          </section>
        )}

        {tab === 'programmer' && (
          <section className="prog-grid">
            <div className="panel-card">
              <h3>Input</h3>
              <div className="field">
                <label htmlFor="base">Base</label>
                <div className="segmented">
                  {[2, 8, 10, 16].map((base) => (
                    <button
                      key={base}
                      type="button"
                      className={base === progBase ? 'active' : ''}
                      onClick={() => setProgBase(base)}
                    >
                      {base}
                    </button>
                  ))}
                </div>
              </div>
              <div className="field">
                <label htmlFor="a">Operand A</label>
                <input
                  id="a"
                  value={progA}
                  onChange={(event) => setProgA(event.target.value.toUpperCase())}
                  placeholder="Enter value"
                />
              </div>
              <div className="field">
                <label htmlFor="b">Operand B</label>
                <input
                  id="b"
                  value={progB}
                  onChange={(event) => setProgB(event.target.value.toUpperCase())}
                  placeholder="Enter value"
                />
              </div>
              <div className="field">
                <label>Operation</label>
                <div className="segmented">
                  {['AND', 'OR', 'XOR', 'NOT', 'SHL', 'SHR'].map((op) => (
                    <button
                      key={op}
                      type="button"
                      className={progOp === op ? 'active' : ''}
                      onClick={() => setProgOp(op as typeof progOp)}
                    >
                      {op}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="panel-card">
              <h3>Output</h3>
              <div className="output-grid">
                <div>
                  <p>DEC</p>
                  <strong>{progComputed.dec}</strong>
                </div>
                <div>
                  <p>HEX</p>
                  <strong>{progComputed.hex}</strong>
                </div>
                <div>
                  <p>OCT</p>
                  <strong>{progComputed.oct}</strong>
                </div>
                <div>
                  <p>BIN</p>
                  <strong className="mono">{progComputed.bin}</strong>
                </div>
              </div>
            </div>
          </section>
        )}

        {tab === 'matrix' && (
          <section className="matrix-grid">
            <div className="panel-card">
              <h3>Matrix Size</h3>
              <div className="segmented">
                {[2, 3].map((size) => (
                  <button
                    key={size}
                    type="button"
                    className={matrixSize === size ? 'active' : ''}
                    onClick={() => setMatrixSize(size as 2 | 3)}
                  >
                    {size}x{size}
                  </button>
                ))}
              </div>
            </div>
            <div className="panel-card">
              <h3>Matrix A</h3>
              <div className={`matrix matrix-${matrixSize}`}>
                {matrixA.map((row, i) =>
                  row.map((value, j) => (
                    <input
                      key={`a-${i}-${j}`}
                      value={value}
                      onChange={(event) => {
                        const next = matrixA.map((r) => [...r])
                        next[i][j] = parseMatrixInput(event.target.value)
                        setMatrixA(next)
                      }}
                    />
                  ))
                )}
              </div>
            </div>
            <div className="panel-card">
              <h3>Matrix B</h3>
              <div className={`matrix matrix-${matrixSize}`}>
                {matrixB.map((row, i) =>
                  row.map((value, j) => (
                    <input
                      key={`b-${i}-${j}`}
                      value={value}
                      onChange={(event) => {
                        const next = matrixB.map((r) => [...r])
                        next[i][j] = parseMatrixInput(event.target.value)
                        setMatrixB(next)
                      }}
                    />
                  ))
                )}
              </div>
            </div>
            <div className="panel-card">
              <h3>Operations</h3>
              <div className="matrix-actions">
                {matrixButton('A + B', () => runMatrix('add'))}
                {matrixButton('A - B', () => runMatrix('sub'))}
                {matrixButton('A * B', () => runMatrix('mul'))}
                {matrixButton('det(A)', () => runMatrix('det'))}
                {matrixButton('inv(A)', () => runMatrix('inv'))}
              </div>
            </div>
            <div className="panel-card">
              <h3>Result</h3>
              <p className="matrix-result">{matrixResult || 'Run an operation to see results.'}</p>
            </div>
          </section>
        )}

        {tab === 'unit' && (
          <section className="unit-grid">
            <div className="panel-card">
              <h3>Converter</h3>
              <div className="field">
                <label>Category</label>
                <div className="segmented">
                  {(Object.keys(unitGroups) as UnitGroup[]).map((group) => (
                    <button
                      key={group}
                      type="button"
                      className={unitGroup === group ? 'active' : ''}
                      onClick={() => setUnitGroup(group)}
                    >
                      {unitGroups[group].name}
                    </button>
                  ))}
                </div>
              </div>
              <div className="field">
                <label htmlFor="value">Value</label>
                <input
                  id="value"
                  value={unitValue}
                  onChange={(event) => setUnitValue(event.target.value)}
                />
              </div>
              <div className="field duo">
                <div>
                  <label>From</label>
                  <select value={unitFrom} onChange={(event) => setUnitFrom(event.target.value)}>
                    {Object.keys(unitGroups[unitGroup].units).map((unit) => (
                      <option key={unit} value={unit}>
                        {unit}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label>To</label>
                  <select value={unitTo} onChange={(event) => setUnitTo(event.target.value)}>
                    {Object.keys(unitGroups[unitGroup].units).map((unit) => (
                      <option key={unit} value={unit}>
                        {unit}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
            <div className="panel-card">
              <h3>Result</h3>
              <p className="unit-result">{unitResult}</p>
              <p className="muted">Instant conversion with no network required.</p>
            </div>
          </section>
        )}

        {tab === 'graph' && (
          <section className="graph-grid">
            <div className="panel-card">
              <h3>Function</h3>
              <div className="field">
                <label htmlFor="fx">f(x)</label>
                <input id="fx" value={graphExpr} onChange={(event) => setGraphExpr(event.target.value)} />
              </div>
              <div className="field duo">
                <div>
                  <label htmlFor="xmin">X Min</label>
                  <input id="xmin" value={xMin} onChange={(event) => setXMin(event.target.value)} />
                </div>
                <div>
                  <label htmlFor="xmax">X Max</label>
                  <input id="xmax" value={xMax} onChange={(event) => setXMax(event.target.value)} />
                </div>
              </div>
              <div className="graph-help">
                <p>Use functions like <strong>sin(x)</strong>, <strong>cos(x)</strong>, <strong>log(x)</strong>, <strong>x^2</strong>.</p>
              </div>
            </div>
            <div className="panel-card graph-card">
              <h3>Plot</h3>
              <canvas ref={canvasRef} width={720} height={420} />
            </div>
          </section>
        )}
      </main>
    </div>
  )
}

export default App
