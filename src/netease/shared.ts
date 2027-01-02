import { Button, Element } from '../core/element.js'
import { DataRef, type Expr } from '../core/expr.js'
import { Close } from '../core/pageElements.js'
import { Item, Screen, expandNavigation, pageFields } from '../core/screen.js'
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
    const { page, state, computed, methods, onOpen, onUpdate, onClose } = screen.options
    const computedName = Object.keys(computed ?? {})[0], methodName = Object.keys(methods ?? {})[0]
    const unsupported = state ? 'state' : computedName ? 'computed.' + computedName : methodName ? 'methods.' + methodName
        : onOpen ? 'onOpen' : onUpdate ? 'onUpdate' : onClose ? 'onClose' : undefined
    if (unsupported) {
        throw new Error(`${screen.id}：网易画布不能执行 JS 的 ${unsupported}。请在项目脚本中计算数据，通过 props 传入，点击使用 actions`)
    }
    const { declarations, argumentsFor, isHandler } = pageFields(screen)
    const values: Record<string, unknown> = Object.create(null)
    for (const [name, { spec, def: fallback, length }] of declarations) {
        checkName(name)
        if (![String, Boolean, Number, Item, Array].some(t => spec.type === t)) {
            throw new Error(`${screen.id}：网易画布不支持 props.${name} 的 ${spec.type.name} 类型，请传入可显示的数值`)
        }
        bindings.declare(name, spec, fallback)
        const part = spec.type === Boolean ? 'present' : spec.type === Item || spec.of === Item ? 'caption' : 'text'
        const channel = (index?: number) => new BoundValue(bindings, name, index,
            index === undefined ? fallback : (fallback as unknown[])[index], spec.type === Number,
            part, spec.max)
        if (spec.type === Array) {
            const list = Array.from({length}, (_, i) => channel(i))
            const identity = {}
            for (const item of list) item._list = identity
            values[name] = list
        } else values[name] = channel()
    }
    const renderPage = pageBuilder()
    const data = argumentsFor(key => values[key])
    const root = renderPage(page, data)
    if (!(root instanceof Element)) throw new Error(screen.id + '：网易画布的 page 必须返回控件')
    expandNavigation(screen.id, root, data, renderPage)
    function connect(el: Element, path: string) {
        if (el instanceof Close) el.setPressedName(bindings.action('close'))
        else if (el instanceof Button && el.binding) {
            const {method,args} = el.binding
            if (!isHandler(method)) throw new Error(`${screen.id}：网易画布 ${path} 未声明动作 ${method}，请检查 actions`)
            el.setPressedName(bindings.event(method, args, path))
        }
        el.children.forEach((child, i) => connect(child, path + '/' + (child.name ?? child.type + i)))
        for (const [name, state] of Object.entries(el.slots() ?? {})) connect(state, path + '/' + name)
    }
    connect(root, root.name ?? root.type)
    return root
}
