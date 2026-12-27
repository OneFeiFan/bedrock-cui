import { Button, Element } from '../core/element.js'
import { DataRef, type Expr } from '../core/expr.js'
import { Close } from '../core/pageElements.js'
import { Item, Screen, _propDefault, expandNavigation, pageArguments } from '../core/screen.js'
import { pageBuilder } from '../core/local.js'
import { progressPermille } from '../core/progress.js'
import { checkName, ViewBindings } from './bindings.js'

// 用与国际版 PropRef 相同的访问方式，按用到的属性登记客户端回调。
class BoundValue extends DataRef {
    constructor(private readonly bindings: ViewBindings, private readonly name: string,
        private readonly index: number | undefined, private readonly fallback: unknown,
        private readonly numeric: boolean, part: 'caption' | 'present' | 'text', private readonly length?: number) {
        super(bindings.prop(name, part, index).node)
    }
    get present() { return this.bindings.prop(this.name, 'present', this.index) }
    get icon() { return this.bindings.prop(this.name, 'icon', this.index) }
    get number() { return this.bindings.prop(this.name, 'number', this.index) }
    _flowPosition(index: number, length: number, columns: number) {
        if (this.index !== index || this.length !== length) throw new Error('Flow 需要按原顺序传入完整列表')
        const rank = this.bindings.prop(this.name, 'rank', index)
        const row = rank.div(columns)
        return { column: rank.minus(row.times(columns)), row }
    }
    override get _itemBinding() {
        return this.numeric ? { id: this.bindings.prop(this.name, 'idAux', this.index) }
            : { id: this.bindings.prop(this.name, 'itemId', this.index), texture: this.icon }
    }
    _progress(value: number | DataRef, max: number | DataRef): Expr {
        const operand = (v: number | DataRef) => {
            if (typeof v === 'number') return v
            if (!(v instanceof BoundValue) || v.bindings !== this.bindings) throw new Error('ProgressBar 只能读取当前页面的数据')
            return { name: v.name, index: v.index, fallback: v.fallback }
        }
        const a = operand(value), b = operand(max)
        progressPermille(typeof a === 'number' ? a : a.fallback, typeof b === 'number' ? b : b.fallback)
        return this.bindings.progress(a, b)
    }
}

export function sharedPage(screen: Screen, bindings: ViewBindings): Element {
    const {props = {}, actions = [], methods = {}, page, ...rest} = screen.options
    if (rest.state || rest.computed || rest.onOpen || rest.onUpdate || rest.onClose ||
        Object.keys(methods).some(name => !actions.includes(name))) {
        throw new Error('跨端页面请用 props 提供数据、actions 接收点击。JS 状态、方法与生命周期不能在网易客户端执行')
    }
    const values: Record<string, unknown> = Object.create(null)
    for (const name of actions) {
        checkName(name)
        values[name] = {__method:name}
    }
    for (const [name, spec] of Object.entries(props)) {
        checkName(name)
        if (name in values) throw new Error('动作与属性重名 ' + name)
        if (![String, Boolean, Number, Item, Array].some(t => spec.type === t)) {
            throw new Error('不支持的跨端属性 ' + name)
        }
        const fallback = _propDefault(screen.id, name, spec)
        bindings.declare(name, spec, fallback)
        const part = spec.type === Boolean ? 'present' : spec.type === Item || spec.of === Item ? 'caption' : 'text'
        const channel = (index?: number) => new BoundValue(bindings, name, index,
            index === undefined ? fallback : (fallback as unknown[])[index], spec.type === Number,
            part, spec.max)
        if (spec.type === Array) {
            const list = Array.from({length: spec.max!}, (_, i) => channel(i))
            const identity = {}
            for (const item of list) item._list = identity
            values[name] = list
        } else values[name] = channel()
    }
    const renderPage = pageBuilder()
    const data = pageArguments(screen.id, [...Object.keys(props), ...actions], key => values[key])
    const root = renderPage(page, data)
    if (!(root instanceof Element)) throw new Error('page 必须返回控件')
    expandNavigation(screen.id, root, data, renderPage)
    function connect(el: Element, path: string) {
        if (el instanceof Close) el.setPressedName(bindings.action('close'))
        else if (el instanceof Button && el.binding) {
            const {method,args} = el.binding
            if (!actions.includes(method)) throw new Error('未声明跨端动作 ' + method)
            el.setPressedName(bindings.event(method, args, path))
        }
        el.children.forEach((child, i) => connect(child, path + '/' + (child.name ?? child.type + i)))
        for (const [name, state] of Object.entries(el.slots() ?? {})) connect(state, path + '/' + name)
    }
    connect(root, root.name ?? root.type)
    return root
}
