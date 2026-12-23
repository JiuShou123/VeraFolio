// This trusted script runs only inside the opaque sandbox.
const form = document.querySelector('form')
const send = message => parent.postMessage({ version: 1, ...message }, '*')
const resetLabel = document.documentElement.lang === 'zh-CN' ? '重置' : 'Reset'
const binary = {
  '+': (a, b) => a + b, '-': (a, b) => a - b, '*': (a, b) => a * b,
  '/': (a, b) => a / b, '^': (a, b) => a ** b,
}
function calculate(program, values) {
  const stack = []
  for (const token of program) {
    if (typeof token === 'number') stack.push(token)
    else if (token.startsWith('$')) stack.push(values.get(token.slice(1)))
    else if (Object.hasOwn(binary, token)) {
      const b = stack.pop()
      stack.push(binary[token](stack.pop(), b))
    } else stack.push(Math[token === 'ln' ? 'log' : token](stack.pop()))
  }
  return stack[0]
}
function simulate({ markup, programs }) {
  form.innerHTML = markup
  const outputs = document.querySelectorAll('output')
  const update = () => {
    const values = new Map()
    for (const item of document.querySelectorAll('input,select'))
      values.set(item.id, item.type === 'checkbox' ? Number(item.checked) : Number(item.value))
    outputs.forEach((output, i) => {
      const n = calculate(programs[i], values)
      output.value = Number.isFinite(n) ? String(+n.toPrecision(10)) : '∅'
    })
  }
  for (const button of document.querySelectorAll('button[data-prompt]')) {
    button.type = 'button'
    button.onclick = () => send({ type: 'prompt', text: button.dataset.prompt })
  }
  document.addEventListener('input', update)
  document.addEventListener('reset', () => setTimeout(update))
  update()
}
new ResizeObserver(() => send({ type: 'resize', height: document.body.offsetHeight })).observe(document.body)
if (widget.kind === 'html') simulate(widget.content)

function button(label, action) {
  const button = document.createElement('button')
  button.type = 'button'
  button.textContent = label
  button.onclick = action
  form.append(button)
  return button
}
function diagram(markup) {
  const figure = document.createElement('figure')
  figure.innerHTML = markup
  const svg = figure.querySelector('svg')
  if (widget.kind === 'svg') svg.classList.add('diagram')
  form.append(figure)
  button(document.documentElement.lang === 'zh-CN' ? '放大' : 'Enlarge', () => {
    svg.style.maxWidth = 'none'
    svg.style.width = '180%'
  })
  button(resetLabel, () => {
    svg.style.maxWidth = '100%'
    svg.style.width = '100%'
  })
}
function plot(config) {
  const figure = document.createElement('figure')
  const canvas = document.createElement('canvas')
  canvas.role = 'img'
  canvas.setAttribute('aria-label', config.data.datasets.map(set =>
    set.label + ' ' + set.data.map((n, i) => config.data.labels[i] + ' ' + n).join(', ')).join('. '))
  figure.append(canvas)
  form.append(figure)
  const chart = new Chart(canvas, { ...config, options: { animation: false, plugins: { legend: { display: false } } } })
  const toggles = config.data.datasets.map((series, i) => {
    const control = button(series.label, () => {
      chart.setDatasetVisibility(i, !chart.isDatasetVisible(i))
      control.setAttribute('aria-pressed', String(chart.isDatasetVisible(i)))
      chart.update()
    })
    control.setAttribute('aria-pressed', 'true')
    return control
  })
  button(resetLabel, () => {
    toggles.forEach((toggle, i) => {
      chart.setDatasetVisibility(i, true)
      toggle.setAttribute('aria-pressed', 'true')
    })
    chart.update()
  })
}
if (widget.kind === 'svg') diagram(widget.content)
if (widget.kind === 'chart') plot(widget.content)
if (widget.kind === 'mermaid') {
  mermaid.initialize({ startOnLoad: false, securityLevel: 'strict' })
  mermaid.render('graph', widget.content).then(({ svg }) => diagram(svg), () => {
    form.role = 'alert'
    form.textContent = document.documentElement.lang === 'zh-CN'
      ? '无法绘制图示，请检查节点与连线。' : 'Cannot draw diagram. Check the nodes and links.'
  })
}

function geometry({ x_min, x_max, y_min, y_max, construction }) {
  const size = 640
  const width = x_max - x_min, height = y_max - y_min
  const X = x => (x - x_min) / width * size
  const Y = y => (y_max - y) / height * size
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  canvas.style.width = 'min(100%, 440px)'
  canvas.role = 'img'
  canvas.setAttribute('aria-label', 'x ∈ [' + x_min + ', ' + x_max + '], y ∈ [' + y_min + ', ' + y_max + ']')
  const figure = document.createElement('figure')
  const caption = document.createElement('figcaption')
  caption.textContent = canvas.getAttribute('aria-label')
  figure.style.textAlign = 'center'
  figure.append(canvas, caption)
  form.append(figure)
  const ctx = canvas.getContext('2d')
  const points = new Map(), functions = new Map()
  const pretty = n => Number.isFinite(n) ? +n.toPrecision(8) : '∅'
  function slider(label, min, max, value) {
    const row = document.createElement('label')
    const input = document.createElement('input')
    const output = document.createElement('span')
    Object.assign(input, { type: 'range', min, max, step: 'any', defaultValue: value })
    input.setAttribute('aria-label', label)
    row.append(label, input, output)
    form.append(row)
    return () => {
      output.textContent = pretty(input.valueAsNumber)
      return input.valueAsNumber
    }
  }
  for (const cmd of construction) {
    if (cmd.kind === 'point') {
      cmd.readX = slider(cmd.name + ' · x', x_min, x_max, cmd.x)
      cmd.readY = slider(cmd.name + ' · y', y_min, y_max, cmd.y)
      points.set(cmd.name, cmd)
    }
    if (cmd.kind === 'function') {
      const value = new Map()
      functions.set(cmd.name, x => calculate(cmd.program, value.set('x', x)))
    }
    if (cmd.kind === 'Tangent') {
      cmd.readX = slider(cmd.b + '′ · x', x_min, x_max, cmd.x)
      cmd.output = document.createElement('output')
      form.append(cmd.output)
    }
  }
  const line = (x1, y1, x2, y2) => {
    ctx.beginPath()
    ctx.moveTo(X(x1), Y(y1))
    ctx.lineTo(X(x2), Y(y2))
    ctx.stroke()
  }
  function draw() {
    ctx.clearRect(0, 0, size, size)
    ctx.strokeStyle = '#a8a29e'
    ctx.lineWidth = 2
    line(x_min, 0, x_max, 0)
    line(0, y_min, 0, y_max)
    for (const point of points.values()) {
      point.x = point.readX()
      point.y = point.readY()
    }
    ctx.lineWidth = 4
    for (const cmd of construction) {
      ctx.strokeStyle = '#1d4ed8'
      if (cmd.kind === 'point') continue
      if (cmd.kind === 'function') {
        const f = functions.get(cmd.name)
        ctx.beginPath()
        let previous
        for (let i = 0; i <= size; i++) {
          const y = Y(f(x_min + width * i / size))
          if (Number.isFinite(y)) {
            if (Math.abs(y - previous) > size || !Number.isFinite(previous)) ctx.moveTo(i, y)
            else ctx.lineTo(i, y)
          }
          previous = y
        }
        ctx.stroke()
      } else if (cmd.kind === 'Tangent') {
        const x = cmd.readX(), f = functions.get(cmd.b)
        const y = f(x), h = 1e-5 * Math.max(1, Math.abs(x))
        const left = (y - f(x - h)) / h, right = (f(x + h) - y) / h
        const m = Math.abs(left - right) < .001 * Math.max(1, Math.abs(left), Math.abs(right))
          ? (left + right) / 2 : NaN
        cmd.output.value = cmd.b + '′(' + pretty(x) + ') = ' + pretty(m)
        ctx.strokeStyle = '#b45309'
        if (Number.isFinite(m)) line(x_min, y + m * (x_min - x), x_max, y + m * (x_max - x))
      } else {
        const a = points.get(cmd.a), b = points.get(cmd.b)
        const dx = b.x - a.x, dy = b.y - a.y
        if (cmd.kind === 'Segment') line(a.x, a.y, b.x, b.y)
        if (cmd.kind === 'Line' && (dx || dy)) {
          const k = Math.hypot(width, height) / Math.hypot(dx, dy)
          line(a.x - k * dx, a.y - k * dy, a.x + k * dx, a.y + k * dy)
        }
        if (cmd.kind === 'Circle') {
          const radius = Math.hypot(dx, dy) * size
          ctx.beginPath()
          ctx.ellipse(X(a.x), Y(a.y), radius / width, radius / height, 0, 0, Math.PI * 2)
          ctx.stroke()
        }
      }
    }
    ctx.font = '26px sans-serif'
    ctx.fillStyle = '#57534e'
    if (Y(0) >= 34 && Y(0) <= size) ctx.fillText('x', size - 24, Y(0) - 10)
    if (X(0) >= 0 && X(0) <= size - 34) ctx.fillText('y', X(0) + 10, 22)
    ctx.font = 'bold 30px sans-serif'
    ctx.fillStyle = '#18181b'
    for (const { name, x, y } of points.values()) {
      ctx.beginPath()
      ctx.arc(X(x), Y(y), 9, 0, 2 * Math.PI)
      ctx.fill()
      ctx.fillText(name, Math.min(X(x) + 12, size - ctx.measureText(name).width), Math.max(30, Y(y) - 10))
    }
  }
  document.addEventListener('input', draw)
  button(resetLabel, () => {
    form.reset()
    draw()
  })
  draw()
}
if (widget.kind === 'geogebra') geometry(widget.content)
