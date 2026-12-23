import type { Translate } from './language'

export type Frame = {
  step: number
  line: number
  event: string
  stack_vars: Record<string, string>
  array_slots: Record<string, string[]>
  heap_nodes: Record<string, string>
  pointer_edges: Record<string, string | null>
}

type Node = { id: string, fields: Map<string, Value> }
type Value = number | number[] | Node | null
type Reference = { fields: Map<string, Value>, name: string }

function snapshot(stack: Map<string, Value>, step: number, line: number): Frame {
  const frame: Frame = { step, line, event: 'assign',
    stack_vars: {}, array_slots: {}, heap_nodes: {}, pointer_edges: {} }
  const reachable = new Set<Node>()
  function visit(key: string, value: Value) {
    if (Array.isArray(value)) frame.array_slots[key] = value.map(String)
    else if (typeof value === 'number') frame.stack_vars[key] = String(value)
    else {
      if (value) reachable.add(value)
      frame.pointer_edges[key] = value === null ? null : value.id
    }
  }
  for (const [key, value] of stack) visit(key, value)
  // Set iteration follows newly discovered nodes once, even for cycles.
  for (const { id, fields } of reachable) {
    const label: string[] = []
    for (const [name, value] of fields) {
      if (typeof value === 'number') label.push(name === 'value' ? String(value) : name + '=' + value)
      else visit(id + '.' + name, value)
    }
    frame.heap_nodes[id] = label.join(', ')
  }
  return frame
}

const reserved = new Set(('Node None True False and as assert async await break class continue def del elif else ' +
  'except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield').split(' '))

export function offlineTrace(source: string, input: number[], t: Translate = (_, en) => en): Frame[] {
  let line = 0
  function fail(zh: string, en: string): never {
    throw new Error((line ? t(`第 ${line} 行，`, `Line ${line}: `) : '') + t(zh, en))
  }

  if (source.length > 8192) fail('代码最多 8192 个字符', 'Use at most 8192 characters')
  if (input.length > 64 || input.some(n => !Number.isInteger(n) || n < -2147483648 || n > 2147483647))
    fail('最多输入 64 个 32 位整数', 'Supply at most 64 signed 32-bit integers')
  const frames: Frame[] = []
  const stack = new Map<string, Value>([['input', input.slice()]])
  let allocated = 0
  function read({ fields, name }: Reference): Value {
    const value = fields.get(name)
    if (value === undefined) fail(`未定义 ${name}`, `Undefined name: ${name}`)
    return value
  }
  function integer(value: Value) {
    if (typeof value !== 'number' || !Number.isSafeInteger(value)) fail('需要安全整数', 'Expected a safe integer')
    return value
  }

  for (const raw of source.split(/\r?\n/)) {
    line++
    const code = raw.split('#', 1)[0].trim()
    if (!code) continue
    if (frames.length === 128) fail('最多执行 128 步', 'Limit of 128 steps exceeded')
    if (/^\s/.test(raw)) fail('请取消行首缩进', 'Unexpected indentation')
    const tokens = Array.from(code.matchAll(/[a-zA-Z_]\w*|\d+|\S/g), m => m[0])
    if (tokens.length > 256) fail('每行最多 256 个词法单元', 'Use at most 256 tokens per line')
    let pos = 0
    function take(token: string) {
      if (tokens[pos] !== token) return false
      pos++
      return true
    }
    function expect(token: string) {
      if (!take(token)) fail(`应为 ${token}`, `Expected ${token}`)
    }
    function identifier() {
      const name = tokens[pos++]
      if (!name || !/^[a-zA-Z]\w{0,31}$/.test(name) || reserved.has(name))
        fail('需要变量名或字段名', 'Expected a variable or field name')
      return name
    }
    function reference() {
      let key = { fields: stack, name: identifier() }
      while (take('.')) {
        const node = read(key)
        if (!node || typeof node === 'number' || Array.isArray(node)) fail('需要节点', 'Expected a node')
        key = { fields: node.fields, name: identifier() }
      }
      return key
    }
    function slot(key: Reference) {
      const list = read(key)
      if (!Array.isArray(list)) fail('需要数组', 'Expected a list')
      const offset = integer(expression())
      expect(']')
      const index = offset < 0 ? list.length + offset : offset
      if (index < 0 || index >= list.length) fail('下标越界', 'Index out of bounds')
      return { list, index }
    }
    function atom(): Value {
      if (take('-')) return -integer(atom())
      if (take('(')) {
        const result = expression()
        expect(')')
        return result
      }
      if (take('[')) {
        const list: number[] = []
        if (take(']')) return list
        do list.push(integer(expression()))
        while (take(','))
        expect(']')
        if (list.length > 64) fail('数组最多 64 项', 'List limit is 64 items')
        return list
      }
      if (take('None')) return null
      if (take('Node')) {
        expect('(')
        const value = integer(expression())
        expect(')')
        if (allocated === 32) fail('最多创建 32 个节点', 'Limit of 32 nodes exceeded')
        return { id: 'n' + ++allocated, fields: new Map([['value', value]]) }
      }
      if (/^(0|[1-9]\d*)$/.test(tokens[pos])) return integer(Number(tokens[pos++]))
      const key = reference()
      if (!take('[')) return read(key)
      const { list, index } = slot(key)
      return list[index]
    }
    function remainder(): Value {
      let result = atom()
      while (take('%')) {
        const divisor = integer(atom())
        if (!divisor) fail('除数不能为零', 'Modulo by zero')
        const mod = integer(result) % divisor
        result = mod && Math.sign(mod) !== Math.sign(divisor) ? mod + divisor : mod
      }
      return result
    }
    function expression(): Value {
      let result = remainder()
      while (tokens[pos] === '+' || tokens[pos] === '-') {
        const sign = tokens[pos++] === '+' ? 1 : -1
        result = integer(integer(result) + sign * integer(remainder()))
      }
      return result
    }

    const ref = reference()
    const target = take('[') ? slot(ref) : null
    expect('=')
    const result = expression()
    if (target) target.list[target.index] = integer(result)
    else if (ref.fields !== stack && ref.name === 'value') ref.fields.set(ref.name, integer(result))
    else ref.fields.set(ref.name, result)
    if (pos !== tokens.length) fail('不支持此表达式', 'Unsupported expression')

    const frame = snapshot(stack, frames.length + 1, line)
    if (Object.keys(frame.stack_vars).length > 64) fail('最多 64 个变量', 'Limit of 64 variables exceeded')
    if (Object.keys(frame.array_slots).length > 32) fail('最多 32 个数组', 'Limit of 32 lists exceeded')
    if (Object.values(frame.heap_nodes).some(label => label.length > 200))
      fail('节点标签最多 200 个字符', 'Node labels may contain at most 200 characters')
    frames.push(frame)
  }
  if (!frames.length) fail('请输入赋值语句', 'Enter at least one assignment')
  return frames
}

export const examples: Record<'list' | 'ring' | 'stack' | 'avl' | 'bplus' | 'graph', string> = {
  list: `head = Node(input[0])
tail = Node(input[1])
head.next = tail
tail.prev = head
tail.next = None`,
  ring: `queue = [0, 0, 0]
front = 0
rear = 0
queue[rear] = input[0]
rear = (rear + 1) % 3
queue[rear] = input[1]
rear = (rear + 1) % 3
front = (front + 1) % 3
queue[rear] = input[2]
rear = (rear + 1) % 3`,
  stack: `stack = [0, 0, 0]
top = -1
top = top + 1
stack[top] = input[0]
top = top + 1
stack[top] = input[1]
popped = stack[top]
top = top - 1`,
  avl: `root = Node(input[0])
root.right = Node(input[1])
root.balance = -1
root.right.right = Node(input[2])
root.right.right.balance = 0
root.right.balance = -1
root.balance = -2
pivot = root.right
root.right = None
root.balance = 0
pivot.left = root
pivot.balance = 0
root = pivot`,
  bplus: `root = Node(input[1])
left = Node(input[0])
right = Node(input[1])
left.keys = [input[0]]
right.keys = [input[1], input[2]]
root.left = left
root.right = right
left.next = right`,
  graph: `a = Node(input[0])
b = Node(input[1])
c = Node(input[2])
a.edge0 = b
a.edge1 = c
b.edge0 = c
c.edge0 = a`,
}
