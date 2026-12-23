import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseWidget, WidgetError } from '../src/widgets.ts'

test('SVG diagrams require a usable viewBox, title, description and safe theme classes', () => {
  const svg = '<svg viewBox="0 0 100 60"><title>弦</title><desc>连接两点</desc><path class="accent" d="M1 1L5 5"/></svg>'
  assert.equal(parseWidget('svg', svg).kind, 'svg')
  for (const malformed of [
    svg.replace('100', '0'), svg.replace('100', '0xFF'), svg.replace('100', '1e99'), svg.replace('viewBox', 'frame'), svg.replace('弦', ' '),
    svg.replace('<desc>连接两点</desc>', ''), svg.replace('accent', 'unknown'),
    svg.replace('class="accent"', 'stroke="url(https://outside.invalid)"'),
    svg.replace('<path', '<script>alert(0)</script><path'), svg.replace('<path', '<path onclick="alert()"'),
    svg.replace('<path', '<foreignObject><iframe></iframe></foreignObject><path'),
  ]) assert.throws(() => parseWidget('svg', malformed), WidgetError)
  assert.throws(() => parseWidget('__proto__', svg), WidgetError)
  assert.throws(() => parseWidget('svg', svg.repeat(500)), WidgetError)
})

test('Mermaid requires a supported header, content and no directives, actions or URLs', () => {
  for (const graph of ['flowchart TD\nA --> B', 'graph LR; A --> B', 'mindmap\n  root((Unit))\n    Child'])
    assert.equal(parseWidget('mermaid', graph).kind, 'mermaid')
  for (const graph of ['diagram\nfoo', 'mindmap', 'graph LR\nclick A "https://outside.invalid"',
    'flowchart TD\n%%{init: {}}%%', 'mindmap\n  <img src=x>'])
    assert.throws(() => parseWidget('mermaid', graph), WidgetError)
})

test('Chart.js accepts only bounded numeric plots without functions, plugins or object injection', () => {
  const chart = '{"type":"line","data":{"labels":["day"],"datasets":[{"label":"kWh","data":[8]}]}}'
  assert.equal(parseWidget('chart', chart).kind, 'chart')
  for (const bad of [chart.replace('8', 'x => x'), chart.replace('8', '1e301'), chart.replace('8', 'null'), chart.replace('8', '1e400'),
    chart.replace('8', '2,3'), chart.replace('"line"', '"eval"'), chart.replace('"kWh"', '"() => alert()"'),
    chart.replace('"type"', '"plugins":[],"type"'), chart.replace('"type"', '"__proto__":{},"type"')])
    assert.throws(() => parseWidget('chart', bad), WidgetError)
})

test('GeoGebra checks bounds, references, formulas and command count before construction', () => {
  const spec = { x_min: -5, y_min: -5, x_max: 5, y_max: 5,
    commands: ['A=(0,0)', 'B=(1,-1)', 'Segment(A, B)', 'c=Circle(A, B)', 'f(x)=x^2 + sin(x)', 'Tangent(1, f)'] }
  assert.equal(parseWidget('geogebra', JSON.stringify(spec)).kind, 'geogebra')
  for (const changes of [{ x_min: '-3' }, { y_min: 5 }, { x_max: -6 }, { y_max: null },
    { commands: [] }, { commands: spec.commands.concat(Array(64).fill('Line(A,B)')) },
    { commands: ['A=(1,1)', 'Line(A,B)'] }, { commands: ['f(x) = eval(x)'] },
    { commands: ['f(x)=x+'] }, { commands: ['A=(0,0)', 'A=(1,1)'] }, { commands: ['Execute({})'] },
    { commands: ['0=Line(A,B)'] }, { commands: ['f(x)=x^2', 'Tangent(0x1,f)'] }])
    assert.throws(() => parseWidget('geogebra', JSON.stringify({ ...spec, ...changes })), WidgetError)
})

test('interactive HTML requires labelled, operative learner controls and Reset with no active content', () => {
  const slider = '<label>Radius<input type="range" id="r" value="3"></label>'
  const reset = '<button type="reset">Reset</button>'
  const valid = slider + '<output data-formula="r^2"></output>' + reset
  for (const html of [valid, '<button data-prompt="Why?">Ask</button>' + reset,
    '<label for="a">A</label><select id="a"><option>1</option><option>2</option></select>' + reset,
    '<input type="checkbox" checked aria-label="Scale">' + reset])
    assert.equal(parseWidget('html', html).kind, 'html')
  for (const bad of [slider, reset, valid.replace('Radius', ''), valid.replace('r^2', 'x+1'),
    valid.replace('range', 'file'), valid.replace('reset', 'button'), valid.replace('value', 'oninput'),
    valid + '<meta http-equiv="refresh" content="0;url=https://outside.invalid">',
    valid + '<script>location.href = "https://outside.invalid"</script>',
    valid + '<img src="https://outside.invalid">', valid + '<button>inert</button>',
    valid.replace('value="3"', 'value="invalid"'), valid.replace('value="3"', 'max="2" value="3"'),
    valid.replace('value="3"', 'step="" value="3"'), valid.replace('value="3"', 'min="0x2" value="3"'),
    valid + '<a href="https://outside.invalid">link</a>'])
    assert.throws(() => parseWidget('html', bad), WidgetError)
})
