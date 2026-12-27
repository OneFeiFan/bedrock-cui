/**
 * 绑定表达式：一份写法，两种用途——
 *  · 编译成 JSON UI 的绑定表达式字符串（`(not ((#form_text - $v0) = #form_text))`）；
 *  · 在浏览器预览里按 JSON UI 的语义直接求值。
 *
 * JSON UI 里一切动态效果（显示 / 隐藏、动态文字、按钮门控）都靠绑定表达式，手写极易出错
 * （漏声明 #form_text、字面量里带引号、`=` 与 `-` 的字符串语义……）。这里用带类型的构造器写，由编译器负责细节。
 */

import type { CollectionItem } from './element.js'

/** 数据来源：全局绑定（#form_text、#title_text）、集合项（form_buttons 的 #form_button_text）、某个控件的属性（开关的 #toggle_state） */
export type Source =
    | { kind: 'global' }
    | { kind: 'collection', collection: string, index?: number }    // index：界面的 prop 所对应的按钮（快照时自动包上读取它的容器）
    | { kind: 'control', control: string, siblingScope?: boolean }

export type Op = '+' | '-' | '*' | '/' | '%' | '=' | '>' | '<' | '>=' | '<=' | 'and' | 'or'

export type ExprNode =
    | { k: 'lit', v: string | number | boolean }
    | { k: 'ref', name: string, source: Source }
    | { k: 'var', name: string }
    | { k: 'bin', op: Op, a: ExprNode, b: ExprNode }
    | { k: 'not', a: ExprNode }

export type Value = string | number | boolean

export type ExprLike = Expr | Value

const node = (x: ExprLike): ExprNode => (x instanceof Expr ? x.node : { k: 'lit', v: x })

export class Expr {
    constructor(readonly node: ExprNode) { }

    private bin(op: Op, x: ExprLike): Expr { return new Expr({ k: 'bin', op, a: this.node, b: node(x) }) }
    /** 数字相加；字符串拼接 */
    plus(x: ExprLike): Expr { return this.bin('+', x) }
    /** 数字相减；字符串：去掉其中所有出现的 x（JSON UI 的字符串减法） */
    minus(x: ExprLike): Expr { return this.bin('-', x) }
    times(x: ExprLike): Expr { return this.bin('*', x) }
    div(x: ExprLike): Expr { return this.bin('/', x) }
    mod(x: ExprLike): Expr { return this.bin('%', x) }
    eq(x: ExprLike): Expr { return this.bin('=', x) }
    ne(x: ExprLike): Expr { return this.eq(x).not() }
    gt(x: ExprLike): Expr { return this.bin('>', x) }
    lt(x: ExprLike): Expr { return this.bin('<', x) }
    gte(x: ExprLike): Expr { return this.bin('>=', x) }
    lte(x: ExprLike): Expr { return this.bin('<=', x) }
    and(x: ExprLike): Expr { return this.bin('and', x) }
    or(x: ExprLike): Expr { return this.bin('or', x) }
    not(): Expr { return new Expr({ k: 'not', a: this.node }) }
    /** 是否包含子串：`not ((a - b) = a)`——门控常用 */
    contains(x: ExprLike): Expr { return this.minus(x).eq(this).not() }
    /** 是否为空字符串 */
    isEmpty(): Expr { return this.eq('') }
}

export const lit = (v: Value) => new Expr({ k: 'lit', v })
export const ref = (name: string, source: Source = { kind: 'global' }) => new Expr({ k: 'ref', name, source })
export const variable = (name: string) => new Expr({ k: 'var', name: name.startsWith('$') ? name : `$${name}` })
export const isExpr = (x: unknown): x is Expr => x instanceof Expr

// form.button(n) 返回的容器（CollectionItem）定义在 element.ts，而 element.ts 依赖本模块：由 element.ts 加载时注册工厂，避免循环依赖
let buttonItemFactory: ((index: number) => CollectionItem) | undefined
/** @internal 由 element.ts 注册 form.button() 的工厂 */
export function _registerFormButtonFactory(f: (index: number) => CollectionItem): void { buttonItemFactory = f }

/** 当前打开的服务端表单的内容：写进界面后编译为 JSON UI 的绑定，游戏显示界面时从当前表单取值 */
export const form = {
    /** 表单正文（ActionFormData 的 body()） */
    text: ref('#form_text'),
    /** 表单标题（ActionFormData 的 title()） */
    title: ref('#title_text'),
    /** 按钮的文字（ActionFormData 的 button() 的第一个参数）。只能在 form.button(n) 或 FormButton 内部使用 */
    buttonText: ref('#form_button_text', { kind: 'collection', collection: 'form_buttons' }),
    /**
     * 按钮的图标路径（ActionFormData 的 button() 的第二个参数）。只能在 form.button(n) 或 FormButton 内部使用。
     * 用作 Image 的贴图：new Image(form.buttonTexture)——游戏加载了的贴图都可以显示，包括其他附加包的
     */
    buttonTexture: ref('#form_button_texture', { kind: 'collection', collection: 'form_buttons' }),
    /**
     * 表单的第 index 个按钮（从 0 开始，对应脚本中第 index 个 button()）：返回一个容器，在它内部用 form.buttonText、form.buttonTexture 读取这个按钮的内容。
     * 容器本身不可点击；需要点击时用 FormButton
     */
    button(index: number): CollectionItem {
        if (!buttonItemFactory) throw new Error('form.button() 需要先加载 bedrock-cui 的控件模块')
        return buttonItemFactory(index)
    },
}

/**
 * 某个开关控件的状态（按控件名查找）。
 * 真机（测试包 1.0.1 探针矩阵）：缺省**全局查找**——从界面任何位置都读得到任何位置的开关；
 * siblingScope = 绑定加 resolve_sibling_scope: true，查找范围**收窄**到兄弟控件（从深处读别处的开关会读不到）。
 */
export const toggleState = (control: string, options: { siblingScope?: boolean } = {}) =>
    ref('#toggle_state', { kind: 'control', control, ...(options.siblingScope ? { siblingScope: true } : {}) })

// ───────────────────────────── 编译 ─────────────────────────────

export interface CompiledExpr {
    /** JSON UI 表达式字符串 */
    text: string
    /** 需要声明的全局绑定名（#form_text…） */
    globals: string[]
    /** 需要声明的集合绑定 */
    collections: { collection: string, name: string }[]
    /** 需要先从别的控件读进来的属性：读到局部属性 local 里 */
    controls: { control: string, property: string, local: string, siblingScope?: boolean }[]
    /** 字面量被提升成的变量（避免引号转义问题）：{ $v0: 'ITM:3;|' } */
    variables: Record<string, Value>
}

/**
 * 编译表达式。字符串字面量一律提升成变量（`$v0`）：JSON UI 表达式里的字符串字面量不能含单引号，
 * 提升后任意内容都安全（sapdon 的门控也是这样写的）。
 */
const keyOf = (n: ExprNode): string => JSON.stringify(n)

/** 「包含」的结构 not ((基 − 文字₁ − 文字₂ …) = 基)：返回基与要找的文字（都是固定的文字时） */
function containsParts(n: ExprNode): { base: ExprNode, parts: ExprNode[] } | undefined {
    if (n.k !== 'not' || n.a.k !== 'bin' || n.a.op !== '=') return undefined
    const base = n.a.b, bk = keyOf(base), parts: ExprNode[] = []
    let l = n.a.a
    while (l.k === 'bin' && l.op === '-' && keyOf(l) !== bk) { parts.unshift(l.b); l = l.a }
    return parts.length && keyOf(l) === bk && parts.every((p) => p.k === 'lit' && typeof p.v === 'string') ? { base, parts } : undefined
}

/**
 * 编译前的规范化（真机 1.59.0、1.60.0、1.68.0、1.69.0）：
 *   - not (not X) → X（双重否定的外层 not 没有生效）；
 *   - 同一数据的几个「包含」用 or 连接 → 一次比较：not ((基 − 'a' − 'z') = 基)（AA 正确；
 *     原样的 (not A) or (not B) 与改写成的 not (A and B) 对文字的比较都错误，数字的比较两种都正确）
 */
function normalizeNot(n: ExprNode): ExprNode {
    if (n.k === 'not') {
        const a = normalizeNot(n.a)
        // >= 和 <= 在输出时还会引入一次 not，先消掉外层否定。
        if (a.k === 'bin' && (a.op === '>=' || a.op === '<=')) return { ...a, op: a.op === '>=' ? '<' : '>' }
        return a.k === 'not' ? a.a : { k: 'not', a }
    }
    if (n.k === 'bin') {
        const a = normalizeNot(n.a), b = normalizeNot(n.b)
        if (n.op === 'or') {
            const ca = containsParts(a), cb = containsParts(b)
            if (ca && cb && keyOf(ca.base) === keyOf(cb.base)) {
                const minus = [...ca.parts, ...cb.parts].reduce<ExprNode>((acc, p) => ({ k: 'bin', op: '-', a: acc, b: p }), ca.base)
                return { k: 'not', a: { k: 'bin', op: '=', a: minus, b: ca.base } }
            }
        }
        return { ...n, a, b }
    }
    return n
}

/**
 * 静态检查用：规范化之后仍有的、真机上结果错误的文字逻辑组合：
 *   - or 右边是被 not 包住的文字比较（例如 … or 包含 X）——1.60.0；
 *   - not 包住含文字比较的 and / or——1.68.0（N、O）。
 *   - 数字比较与文字比较写在同一个表达式里——1.70.0（AB、AE）。
 * 正确的：(包含 X) or 文字等式（测试书的标题翻页，1.5.x 起）、文字比较之间的 and（Q、AC）、同一数据的「包含任一」（合并为一次比较，AA；N、O 合并后 1.70.0 正确）、数字比较的各种组合（V–Z）
 */
export function textLogicRisk(e: ExprLike): string | undefined {
    const root = normalizeNot(node(e))
    const isTextEq = (n: ExprNode) => n.k === 'bin' && n.op === '=' && n.a.k === 'bin' && n.a.op === '-' && keyOf(n.a.a) === keyOf(n.b)
    const hasText = (n: ExprNode): boolean => isTextEq(n) || (n.k === 'not' && hasText(n.a)) || (n.k === 'bin' && (n.op === 'and' || n.op === 'or') && (hasText(n.a) || hasText(n.b)))
    // 数字运算或大小比较（1.70.0：AB「(5>3) 且 含 5」、AE「(5>7) 或 含 5」——与文字比较写在同一个表达式里时结果错误）
    const hasNumeric = (n: ExprNode): boolean => (n.k === 'not' && hasNumeric(n.a))
        || (n.k === 'bin' && (['>', '<', '>=', '<=', '*', '/', '%'].includes(n.op) || hasNumeric(n.a) || hasNumeric(n.b)))
    const anyText = (n: ExprNode): boolean => isTextEq(n) || (n.k === 'not' && anyText(n.a)) || (n.k === 'bin' && (anyText(n.a) || anyText(n.b)))
    if (anyText(root) && hasNumeric(root)) return '数字比较与文字比较（例如「包含」）写在同一个表达式里'
    let risk: string | undefined
    const visit = (n: ExprNode) => {
        if (risk) return
        if (n.k === 'not') {
            if (n.a.k === 'bin' && (n.a.op === 'and' || n.a.op === 'or') && hasText(n.a)) { risk = '被 not 包住、含文字比较的组合'; return }
            visit(n.a); return
        }
        if (n.k !== 'bin') return
        if (n.op === 'or' && n.b.k === 'not' && hasText(n.b)) { risk = 'or 右边被 not 包住的文字比较（例如「… or 包含」）'; return }
        visit(n.a); visit(n.b)
    }
    visit(root)
    return risk
}

export function compileExpr(e: ExprLike, varPrefix = 'v'): CompiledExpr {
    return compileBinding(e, varPrefix)
}

/** JSON UI 允许在同一控件内用前一条 view 绑定的结果继续计算。 */
export function compileBinding(e: ExprLike, varPrefix: string, stages?: { source: string, target: string }[]): CompiledExpr {
    const out: CompiledExpr = { text: '', globals: [], collections: [], controls: [], variables: {} }
    let vi = 0
    const visit = (n: ExprNode): string => {
        switch (n.k) {
            case 'lit':
                if (typeof n.v === 'string') {
                    const existing = Object.entries(out.variables).find(([, v]) => v === n.v)
                    if (existing) return existing[0]
                    const name = `$${varPrefix}${vi++}`
                    out.variables[name] = n.v
                    return name
                }
                return typeof n.v === 'boolean' ? (n.v ? 'true' : 'false') : String(n.v)
            case 'var': return n.name
            case 'ref': {
                const s = n.source
                if (s.kind === 'global') { if (!out.globals.includes(n.name)) out.globals.push(n.name); return n.name }
                if (s.kind === 'collection') {
                    if (!out.collections.some((c) => c.collection === s.collection && c.name === n.name)) out.collections.push({ collection: s.collection, name: n.name })
                    return n.name
                }
                const found = out.controls.find((c) => c.control === s.control && c.property === n.name && !!c.siblingScope === !!s.siblingScope)
                if (found) return found.local
                const local = `#cui_${s.control}_${n.name.replace(/^#/, '')}${s.siblingScope ? '_sib' : ''}`
                out.controls.push({ control: s.control, property: n.name, local, ...(s.siblingScope ? { siblingScope: true } : {}) })
                return local
            }
            case 'not': return `(not ${visit(n.a)})`
            // >= 与 <= 写成 not < / not >：真机 1.56.0 中 (x >= 0) and (…) 结果为假，单独的 >= 正确——游戏放在更大的表达式里时解析出错。
            // 改写后只用 <、>、not、and，它们单独与组合使用都经真机验证
            case 'bin': {
                let left = visit(n.a)
                // 26.71 中连续勾选时，(a+b+c)*34 实际得到 1、2、36。
                // 先把本地合计写入控件属性，再用它计算宽度和判断是否满格。
                if (stages && n.a.k === 'bin' && n.a.op === '+' && ['*', '/', '<', '>', '>=', '<='].includes(n.op)
                    && out.controls.some(c => c.property === '#toggle_state' && left.includes(c.local))) {
                    const target = `#cui_sum_${varPrefix}${stages.length}`
                    stages.push({ source: left, target })
                    left = target
                }
                const right = visit(n.b)
                if (n.op === '>=') return `(not (${left} < ${right}))`
                if (n.op === '<=') return `(not (${left} > ${right}))`
                return `(${left} ${n.op} ${right})`
            }
        }
    }
    out.text = visit(normalizeNot(node(e)))
    return out
}

// ───────────────────────────── 求值（预览） ─────────────────────────────

export interface EvalEnv {
    /** 精确的除法（常量折叠：由 bedrock-cui 在构建时算出）；缺省为整数除法（与游戏中绑定的运算一致） */
    exact?: boolean
    /** 读数据来源（预览里来自信号：表单正文、按钮文字、开关状态） */
    ref(name: string, source: Source): Value
    /** 读变量 */
    variable?(name: string): Value | undefined
}

const truthy = (v: Value) => (typeof v === 'string' ? v !== '' && v !== 'false' : Boolean(v))

/** 按 JSON UI 语义求值：字符串 `-` 去掉所有出现，`+` 拼接；`=` 按值比较 */
export function evalExpr(e: ExprLike, env: EvalEnv): Value {
    const visit = (n: ExprNode): Value => {
        switch (n.k) {
            case 'lit': return n.v
            case 'var': return env.variable?.(n.name) ?? ''
            case 'ref': return env.ref(n.name, n.source)
            case 'not': return !truthy(visit(n.a))
            case 'bin': {
                const a = visit(n.a), b = visit(n.b)
                // 绑定中的运算只有整数（真机 1.51.0、1.67.0：5 × 0.1 为 0，5 ÷ 12.5 为 0，5 ÷ 2 为 2）；常量折叠（exact）精确计算
                const int = (v: Value) => (env.exact ? Number(v) : Math.trunc(Number(v)))
                switch (n.op) {
                    case '+': return typeof a === 'number' && typeof b === 'number' ? int(a) + int(b) : `${a}${b}`
                    case '-':
                        if (typeof a === 'number' && typeof b === 'number') return int(a) - int(b)
                        return String(b) === '' ? String(a) : String(a).split(String(b)).join('')
                    case '*': {
                        // JSON UI 的 %.Ns 字符串格式；计时快照仅使用 ASCII 定长字段。
                        const format = typeof a === 'string' && /^%\.(\d+)s$/.exec(a)
                        if (format && typeof b === 'string') {
                            let bytes = 0, result = ''
                            for (const char of b) {
                                const code = char.codePointAt(0)!
                                bytes += code <= 0x7f ? 1 : code <= 0x7ff ? 2 : code <= 0xffff ? 3 : 4
                                if (bytes > Number(format[1])) break
                                result += char
                            }
                            return result
                        }
                        return int(a) * int(b)
                    }
                    case '/': return env.exact ? Number(a) / Number(b) : Math.trunc(int(a) / int(b))
                    case '%': return int(a) % int(b)
                    case '=': return typeof a === 'number' && typeof b === 'number' ? a === b : String(a) === String(b)
                    case '>': return Number(a) > Number(b)
                    case '<': return Number(a) < Number(b)
                    case '>=': return Number(a) >= Number(b)
                    case '<=': return Number(a) <= Number(b)
                    case 'and': return truthy(a) && truthy(b)
                    case 'or': return truthy(a) || truthy(b)
                }
            }
        }
    }
    return visit(node(e))
}

export const asBool = (v: Value) => truthy(v)

// ───────── 界面的 prop（defineUI 的 props）─────────

/** @internal 只保存表达式，行内图标缓存无需持有页面、清单或平台回调。 */
export interface ItemBinding { id: Expr, texture?: Expr }

/** @internal 图片和可见性也支持直接传入属性。具体数据源由目标平台提供。 */
export abstract class DataRef extends Expr {
    abstract get present(): Expr
    abstract get icon(): Expr
    abstract get number(): Expr
    /** @internal 列表身份，仅在页面构建时比较。 */
    _list?: object
    /** @internal Flow 按连续的展示位置排版，事件保留原下标。 */
    abstract _flowPosition(index: number, length: number, columns: number): { column: Expr, row: Expr }
    /** @internal 国际版用表单数字，网易使用整数绑定以免丢失附加值。 */
    get _itemBinding(): ItemBinding { return { id: this.number } }
    /** @internal 由各端提供千分比绑定，数值和上限均可来自页面。 */
    abstract _progress(value: number | DataRef, max: number | DataRef): Expr
}

/**
 * 界面的一个 prop：由行为包脚本在打开表单时提供的数据，通过第 index 个表单按钮传输（按钮文字 = 标记 + 文字，图标 = 按钮的图标）。
 * 本身是一个表达式（取文字）：new Label(greeting)。用在 Image 的贴图上时取图标，用在 setVisible() 上时表示「有值时显示」。
 * 读取按钮数据需要在对应的集合项内部：快照时自动给使用它的控件包上容器（使用者看不到序号、标记与容器）。
 */
export class PropRef extends DataRef {
    /** 定义 prop 时的默认值（组件据此得知例如计时器的总时长） */
    defaultValue?: unknown
    /** @internal 为相同的富文本排版参数共用一段连续的按钮。 */
    _bindRich?: (layout: import('../components/liveText.js').RichLayout) => import('../components/liveText.js').RichPlan
    /** @internal 在列表第一次用于 Flow 时分配位置。 */
    _bindFlow?: (index: number, length: number, columns: number) => { column: Expr, row: Expr }
    _flowPosition(index: number, length: number, columns: number): { column: Expr, row: Expr } {
        if (!this._bindFlow) throw new Error('Flow 需要完整的页面列表')
        return this._bindFlow(index, length, columns)
    }
    /** @internal 图标按需使用额外的原生编号，原槽位仍可单独读取文字。 */
    _bindItem?: () => Expr
    override get _itemBinding(): ItemBinding {
        return this._bindItem ? { id: this._bindItem(), texture: this.icon } : super._itemBinding
    }
    /** @internal 由当前界面分配一个在脚本中换算为千分比的数据通道。 */
    _bindProgress?: (value: number | PropRef, max: number | PropRef) => PropRef
    _progress(value: number | DataRef, max: number | DataRef): Expr {
        if (!this._bindProgress || (typeof value !== 'number' && !(value instanceof PropRef)) ||
            (typeof max !== 'number' && !(max instanceof PropRef))) throw new Error('ProgressBar 的数值参数应是数字或当前页面的数据')
        return this._bindProgress(value, max).number
    }
    constructor(readonly propName: string, readonly index: number, readonly tag: string, flag = false) {
        const text = ref('#form_button_text', { kind: 'collection', collection: 'form_buttons', index })
        // 布尔值只靠标记表示。去掉标记后两种状态的文字都为空，取反时会始终为真。
        super((flag ? text.contains(tag) : text.minus(tag)).node)
    }
    /** prop 的图标（Image 的贴图） */
    get icon(): Expr { return ref('#form_button_texture', { kind: 'collection', collection: 'form_buttons', index: this.index }) }
    /** prop 的数值（文字乘以 1 转为数字：JSON UI 中对数字字符串做乘法即得数字）。例：裁剪比例 setClipRatio('right', lit(1).minus(props.p.number.times(0.001))) */
    get number(): Expr { return this.times(1) }
    /** prop 是否有值（显示条件） */
    get present(): Expr { return ref('#form_button_text', { kind: 'collection', collection: 'form_buttons', index: this.index }).contains(this.tag) }
}

/** 表达式中引用的 prop 按钮序号（快照时据此包容器） */
export function propIndices(v: unknown, out = new Set<number>()): Set<number> {
    const walk = (n: unknown): void => {
        if (!n || typeof n !== 'object') return
        if (Array.isArray(n)) { n.forEach(walk); return }
        const o = n as Record<string, unknown>
        if (o.k === 'ref' && (o.source as { kind?: string, index?: number })?.kind === 'collection' && typeof (o.source as { index?: number }).index === 'number') out.add((o.source as { index: number }).index)
        for (const x of Object.values(o)) if (x && typeof x === 'object') walk(x)
    }
    // 只看表达式（prop 只出现在表达式里）；其他值（例如循环的动画链）不遍历
    if (v instanceof Expr) walk(v.node)
    return out
}

/** 表达式是否引用了数据（绑定、开关状态）；不引用任何数据的是常量，编译时直接求值 */
export function hasRefs(e: ExprLike): boolean {
    const walk = (n: unknown): boolean => {
        if (!n || typeof n !== 'object') return false
        const o = n as Record<string, unknown>
        if (o.k === 'ref') return true
        return Object.values(o).some((x) => x && typeof x === 'object' && walk(x))
    }
    return e instanceof Expr ? walk(e.node) : false
}
