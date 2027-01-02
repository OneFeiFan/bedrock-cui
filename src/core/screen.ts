/**
 * 界面（单文件、选项式）：一个文件中写数据（props）、逻辑（state、computed、methods、生命周期）与页面（page）。
 * 设计见 docs/design/screen-api.md。
 *
 *   export default defineUI({
 *       id: 'cui_ui:shop',
 *       props: { greeting: { type: String, default: '欢迎光临' } },
 *       state() { return { coins: 10 } },
 *       methods: { buy() { this.coins -= 1 } },
 *       page: ({ greeting, buy }) => new Page().setSize(200, 120).add(
 *           new Label(greeting).setSize(180, 10),
 *           new Button().onClick(buy).setSize(60, 18).add(new Label('购买')),
 *       ),
 *   })
 *
 * 页面在构建时运行一次：数据是占位（编译为读取第 n 个表单按钮的绑定），绑定了方法的 Button 与跳转元素编译为表单按钮。
 * 序号与标记由本模块分配，写进清单（ScreenManifest），脚本端运行时按清单把名字映射回序号。
 */
import { Panel, Element, Button, GEOMETRY, clickBinding } from './element.js'
import { Close, Link, NavButton, Router, Tabs, type PageFunction } from './pageElements.js'
import { Size, type LengthLike } from './values.js'
import { form, propIndices, PropRef, type Expr } from './expr.js'
import { FormButton } from '../components/form.js'
import { Pages } from '../components/pages.js'
import { arrowTag, buttonIconOf, buttonTextOf, pagingButtons, type FormButtonSpec, type ServerPaging } from './serverPagesShared.js'
import { richPieces, writeRich, type RichPlan } from '../components/liveText.js'
import { InlineIcon } from './inline.js'
import { writeRanks, writeSlot, type ItemCatalog, type ItemSource } from './item.js'
import { bindToggle, pageBuilder } from './local.js'
import { Timer } from './timer.js'
import { progressPermille } from './progress.js'

/** 一个 prop 的值：文字（数字按文字传递），或文字与图标 */
export type PropItem = string | number | { text: string, icon?: string | number } | { text?: string, icon: string | number }

/** 物品属性，接受名称、路径、完整 idAux 或带文字的 { icon, text }。 */
export class Item {
    // 只用于类型检查。空类会让 Array 等其他构造函数也被当成 Item。
    declare private static readonly itemType: void
    private constructor() { }
}

/** props 中的一项声明（同 Vue 的 props：{ type, default }） */
export interface PropSpec {
    /** 类型：String、Number（文字）、Boolean（是否显示）、Item（文字与图标）、Array（列表）、Timer（计时器） */
    type: StringConstructor | NumberConstructor | BooleanConstructor | ArrayConstructor | typeof Item | typeof Timer
    /** 默认值；省略时取类型的空值（''、0、false、{ text: '' }、[]）；Timer 必须写 */
    default?: unknown
    /** 列表的每一项：String（缺省）或 Item */
    of?: StringConstructor | typeof Item
    /** 列表最多的项数（Array 必须写） */
    max?: number
}

/** 视图中「方法」的引用：button().onClick(方法, …参数) */
export interface MethodRef { readonly __method: string }

/** 数据的种类：文字、文字与图标、是否显示、列表 */
export type DataKind = 'text' | 'item' | 'flag' | 'list'

/** 按钮的一个状态（default / hover / pressed）：add() 加入的控件显示在该状态下 */
export interface ButtonSlot { add(...items: Element[]): ScreenButton }

/**
 * button() 返回的按钮。内部是同一序号的两个表单按钮：普通版（聚焦优先级 10）与聚焦版（100，按钮文字含聚焦标记时显示）。
 * 表单因点击而重新打开时，脚本让刚才点击的按钮显示聚焦版、获得默认焦点：游戏只在鼠标移动时重新判断悬停，
 * 鼠标不动的点击交给默认焦点（真机，与服务端翻页箭头相同），不这样做的话连续点击会落到别的按钮上。
 * default / hover / pressed 与 add() 加入的控件同时放进两个版本（聚焦版放副本）。
 */
export class ScreenButton extends Panel {
    /** @internal */ readonly normal: FormButton
    /** @internal */ readonly focused: FormButton
    /** @internal onClick() 绑定的方法与参数 */
    binding?: { method: string, args: unknown[] }

    /**
     * 绑定点击时调用的方法：onClick(buy) 或带参数 onClick(buy, '钻石')（参数须可写成 JSON）。
     * 方法从视图的参数中解构得到；close 为内置的「关闭界面」
     */
    onClick(method: MethodRef, ...args: unknown[]): this {
        this.binding = clickBinding(method, args)
        return this
    }
    constructor(index: number, tag: string, focusTag: string) {
        super()
        this.normal = new FormButton(index, tag, 1, 1).setName('normal').setFocusPrecedence(10)
        this.focused = new FormButton(index, focusTag, 1, 1).setName('focused').setFocusPrecedence(100)
        // 普通标记是聚焦标记的前缀，避免聚焦时两个版本叠在一起。
        this.normal.button.setVisible(form.buttonText.contains(tag).and(form.buttonText.contains(focusTag).not()))
        super.add(this.normal, this.focused)
    }
    private both(pick: (b: FormButton) => { add(...items: Element[]): unknown }): ButtonSlot {
        return { add: (...items: Element[]) => { pick(this.normal).add(...items); pick(this.focused).add(...items.map((e) => e.clone())); return this } }
    }
    /** 平时的外观 */
    get default(): ButtonSlot { return this.both((b) => b.default) }
    /** 鼠标悬停（或获得焦点）时的外观 */
    get hover(): ButtonSlot { return this.both((b) => b.hover) }
    /** 按下时的外观 */
    get pressed(): ButtonSlot { return this.both((b) => b.pressed) }
    /** 始终显示的内容（加进两个版本） */
    override add(...items: Parameters<Panel['add']>): this {
        if (!this.focused) return super.add(...items)
        const children = this.normal.button.children
        const start = children.length
        this.normal.add(...items)
        this.focused.add(...children.slice(start).map(e => e.clone()))
        return this
    }
    /** 尺寸（像素）；两个版本同步 */
    override get size(): Size | undefined { return super.size }
    override set size(v: Size | [LengthLike | string, LengthLike | string] | undefined) {
        super.size = v
        if (this.normal) { this.normal.size = v; this.focused.size = v }
    }
}

/**
 * 页面函数得到的参数：props、state、computed 中的值（占位，编译为读取表单按钮的绑定）与 methods 中的方法（供 onClick 引用），
 * 页面函数从中解构需要的名字，例如 ({ greeting, buy })
 */
/** 界面的选项 */
export interface ScreenOptions {
    /** 界面 id，以 cui_ui: 开头 */
    id: string
    /** 国际版后台更新策略。包含 local 的页面默认等下一次服务端交互，其他页面默认自动刷新。 */
    updates?: 'auto' | 'interaction'
    /** 国际版按需查询动态物品外观。config.items 未提供该名称时调用。 */
    resolveItem?(name: string): string | number | undefined
    /** 简单属性可直接写类型，如 { title: String }。列表和计时器须写完整声明。 */
    props?: Record<string, PropSpec | StringConstructor | NumberConstructor | BooleanConstructor | typeof Item>
    /** 跨端动作名。国际版转发给 screen.on，网易客户端交给 OnAction。 */
    actions?: readonly string[]
    /** 初始状态（游戏中运行，每个玩家一份） */
    state?(): Record<string, unknown>
    /** 由状态计算的值 */
    computed?: Record<string, (this: any) => unknown>
    /** 方法：页面中用 new Button().onClick(方法) 绑定 */
    methods?: Record<string, (this: any, ...args: any[]) => unknown>
    /**
     * 第一次打开前。逻辑中可用：this.名字（props、state、computed、methods）、this.player、this.mc（@minecraft/server）、this.close()、
     * this.nextTick(回调)、this.emit(事件名, …)（脚本用 界面.on() 接收）、this.setInterval / this.setTimeout（界面关闭时自动取消）。
     * 界面文件在构建时会被 Node 导入，不能在开头导入游戏的脚本模块（@minecraft/*），用 this.mc
     */
    onOpen?(this: any): void
    /** 点击按钮、方法执行完之后，重新打开之前 */
    onUpdate?(this: any): void
    /** 玩家关闭表单，或调用 this.close() 后 */
    onClose?(this: any): void
    /**
     * 根页面函数在编译所选目标时执行。data 包含 props、actions 和国际版的 state、computed、methods。
     * 数据是占位（显示在控件上），方法用于 new Button().onClick(方法)。多页用 Router、选项卡用 Tabs，放进页面即可
     */
    page: PageFunction
    /** 携带版布局，共用本页的数据和动作，供网易编译与预览使用 */
    pocket?: PageFunction
}

/** 一项数据占用的按钮。混合图标按需增加一个传原生编号的按钮。 */
export interface PropSlot {
    index: number
    tag: string
    native?: { index: number, tag: string }
    rank?: { index: number, tag: string }
    flow?: { columns: number, column: number, row: number }[]
    rich?: RichPlan[]
}

type ProgressOperand = number | { slot: number }

/** 构建生成的清单：名字与按钮序号的对应 */
export interface ScreenManifest {
    id: string
    /** 页面含客户端交互。 */
    local?: boolean
    /** 国际版动态物品的名称表。贴图路径相对于资源包。 */
    items?: ItemCatalog
    /** 视图读取的数据：来源（prop / state / computed）、种类、占用的按钮、默认值（预览用） */
    data: { name: string, source: 'prop' | 'state' | 'computed', kind: DataKind, itemList?: boolean, slots: PropSlot[], default: unknown, timerSeconds?: number }[]
    /** 数值进度条使用的额外按钮：由脚本从原来的数字数据计算。 */
    progress?: (PropSlot & { value: ProgressOperand, max: ProgressOperand, default: number })[]
    /**
     * 按钮：tag 为普通版的标记，focusTag 为聚焦版的标记；method 与 args 为绑定的方法与参数。
     * 内置：__close（关闭）、__link（跳到 args[0]）、__back、__next、__prev（Router 的跳转）。page 为按钮所在的 Router 子页面（公共部分没有）
     */
    buttons: { index: number, tag: string, focusTag: string, method: string, args: unknown[], page?: string }[]
    /** Router 的子页面（按定义的顺序） */
    router?: { pages: string[] }
}

/** @internal 两种预览和脚本端共用，富文本只对声明过的文字字段展开。 */
export function writeDataSlot(out: Record<number, FormButtonSpec>, data: ScreenManifest['data'][number],
    slot: PropSlot, value: unknown, items?: ItemSource): string | undefined {
    if (slot.rich) {
        const source = value == null ? '' : String(value)
        const plain = [...source].filter(c => !InlineIcon.lookup(c)).join('')
        // 同一属性也可能供 Label、ItemRenderer 或可见性条件使用。
        const missing = slot.native && writeSlot(out, data, slot, plain, items)
        if (source && (!slot.native || !plain)) out[slot.index] = slot.tag + plain
        let issue = missing ? `无法显示物品 ${missing}，请检查 config.items 或 idAux` : undefined
        for (const plan of slot.rich) issue = writeRich(out, plan, source, items) ?? issue
        return issue
    }
    const missing = writeSlot(out, data, slot, value, items)
    if (missing) return `无法显示物品 ${missing}，请检查 config.items 或 idAux`
}

/** 由值推断数据的种类（state 的初始值、computed 的示例值） */
function kindOfValue(v: unknown): DataKind | undefined {
    if (v === null) return 'item' // 允许从空物品开始，稍后再提供名称、贴图或编号。
    if (typeof v === 'boolean') return 'flag'
    if (typeof v === 'string' || typeof v === 'number' || v instanceof Timer) return 'text'
    if (Array.isArray(v)) return 'list'
    if (v && typeof v === 'object' && ('icon' in v || typeof (v as { text?: unknown }).text === 'string')) return 'item'
    return undefined
}

/** props 声明 → 种类、默认值、列表长度 */
function readSpec(id: string, name: string, spec: unknown): { kind: DataKind, def: unknown, length: number } {
    const s = spec as PropSpec
    if (!s || typeof s !== 'object' || !('type' in s)) {
        throw new Error(`${id}：props.${name} 应写成声明，例如 { type: String, default: ${JSON.stringify(spec ?? '')} }`)
    }
    if (s.type === String || s.type === Number) return { kind: 'text', def: s.default ?? (s.type === Number ? 0 : ''), length: 1 }
    if (s.type === Boolean) return { kind: 'flag', def: s.default ?? false, length: 1 }
    if (s.type === Item) return { kind: 'item', def: s.default === undefined ? { text: '' } : s.default, length: 1 }
    if (s.type === Timer) {
        if (!(s.default instanceof Timer)) throw new Error(`${id}：props.${name} 的类型是 Timer，须写默认值，例如 default: Timer.idle(10)`)
        return { kind: 'text', def: s.default, length: 1 }
    }
    if (s.type === Array) {
        if (!Number.isInteger(s.max) || (s.max as number) < 1) throw new Error(`${id}：props.${name} 是列表，须写最多的项数 max`)
        return { kind: 'list', def: s.default ?? [], length: s.max as number }
    }
    throw new Error(`${id}：props.${name} 的 type 应是 String、Number、Boolean、Item、Array 或 Timer`)
}

/** @internal 国际版脚本和网页预览共用更新策略。 */
export function formUpdates(screen: Screen, manifest: ScreenManifest) {
    return screen.options.updates ?? (manifest.local ? 'interaction' : 'auto')
}

/** @internal props 声明的默认值（运行时：脚本没有传入时取它） */
export function _propDefault(id: string, name: string, spec: unknown): unknown { return readSpec(id, name, spec).def }

/** 脚本端运行时（bedrock-cui/runtime/screens 注册；核心模块不依赖游戏的脚本 API） */
interface ScreenRuntimeHook {
    open(screen: Screen, player: { readonly id: string }, props?: Record<string, unknown>): void
    patch(screen: Screen, player: { readonly id: string }, props: Record<string, unknown>, options?: { defer?: boolean }): boolean
    close(screen: Screen, player: { readonly id: string }): void
    isOpen(screen: Screen, player: { readonly id: string }): boolean
    nextTick(screen: Screen, player: { readonly id: string }, callback: () => void): boolean
}
let runtimeHook: ScreenRuntimeHook | undefined
/** @internal 由 bedrock-cui/runtime/screens 注册 */
export function _setScreenRuntime(r: ScreenRuntimeHook): void { runtimeHook = r }
// 同一页面可以同时出现在多个预览中。回调里的 patch 只更新发起点击的预览。
const previewHooks = new WeakMap<object, ScreenRuntimeHook>()
/** @internal 浏览器的模拟玩家只属于自己的预览，不覆盖游戏运行时。 */
export function _bindPreview(player: object, runtime: ScreenRuntimeHook) { previewHooks.set(player, runtime) }
const hook = (player: object): ScreenRuntimeHook => {
    const preview = previewHooks.get(player)
    if (preview) return preview
    if (!runtimeHook) throw new Error('界面的 open() / close() 只能在行为包脚本中使用：在脚本入口导入构建生成的 ./cui.generated.js')
    return runtimeHook
}

/** @internal 两端共用页面展开和客户端选项卡。仅国际版分配服务端按钮和路由。 */
export function expandNavigation(id: string, root: Element, data: unknown, renderPage: ReturnType<typeof pageBuilder>,
    server?: { alloc(): number, manifest: ScreenManifest, isHandler(name: string): boolean }, containerPrefix = '') {
    // 展开页面组：逐层调用子页面函数（组可以嵌套：Tabs 可以在 Router 的子页面里）
    type Group = { el: Router | Tabs, pages: Pages, order: string[], kind: 'router' | 'tabs' }
    const groups: Group[] = []
    const pageOf = new Map<Element, { group: Group, name: string }>()
    let router: Group | undefined
    let tabsCount = 0
    const kids = (el: Element): Element[] => [...el.children, ...Object.values((el as { slots?(): Record<string, Element> }).slots?.() ?? {})]
    const queue: Element[] = [root]
    while (queue.length) {
        const el = queue.shift()!
        if (!containerPrefix && el.props.cuiSlotKind === 'native')
            throw new Error(`${id}：普通页面不能绑定原生槽位。需要拖拽请将 ContainerPage 登记到 containers，仅复用布局请用 renderFormSlots()`)
        if ((el instanceof Router || el instanceof Tabs) && !groups.some((g) => g.el === el)) {
            const kind = el instanceof Router ? 'router' : 'tabs'
            if (kind === 'router' && !server) throw new Error(id + (containerPrefix ? '：原生容器' : '：网易画布') + '不支持服务端 Router，客户端切换请用 Tabs')
            if (kind === 'router' && router) throw new Error(`${id}：每个界面最多一个 Router`)
            const order = Object.keys(el.routes)
            const pages = new Pages(kind === 'router' ? 'page' : containerPrefix + (el.name ?? `tabs${tabsCount++}`))
            if (containerPrefix) pages.props.cuiContainerTabs = true
            if (server) pages._useAllocator(server.alloc)
            if (kind === 'router') pages.useServerPages()
            pages.startAt(el.start ?? order[0]).setSize(Size.full())
            const group: Group = { el, pages, order, kind }
            groups.push(group)
            if (kind === 'router') router = group
            for (const name of order) {
                const content = renderPage(el.routes[name], data)
                if (!(content instanceof Element)) throw new Error(`${id}：子页面「${name}」的页面函数应返回一个 Page`)
                pages.page(name).add(content)
                pageOf.set(content, { group, name })
            }
            el.add(pages)
        }
        queue.push(...kids(el))
    }

    // 解析与具体化：跳转元素找到所属的页面组；Router 中的跳转、Close、绑定了方法的 Button 编译为服务端按钮，Tabs 中的跳转编译为开关
    const ancestors = (el: Element): Element[] => { const out: Element[] = []; for (let p = el.parent; p; p = p.parent) out.push(p); return out }
    const contains = (a: Element, b: Element): boolean => { for (let p: Element | undefined = b; p; p = p.parent) if (p === a) return true; return false }
    /** 元素所在的子页面（由内向外），可选只看某一组 */
    const pagesAround = (el: Element): { group: Group, name: string }[] => ancestors(el).map((p) => pageOf.get(p)).filter((x): x is { group: Group, name: string } => !!x)
    const describe = (el: NavButton) => (el instanceof Link ? `new Link('${el.groupName ? el.groupName + ':' : ''}${el.target}')` : `new ${el.constructor.name}()`)
    const findGroup = (el: NavButton): Group => {
        const candidates = groups.filter((g) => (!el.groupName || g.el.name === el.groupName) && (!(el instanceof Link) || g.order.includes(el.target)))
        if (!candidates.length) throw new Error(`${id}：${describe(el)} 找不到所属的页面组${el instanceof Link ? `（没有含「${el.target}」的 Router / Tabs）` : ''}`)
        // 元素所在的子页面属于某个候选组：取最近的那个
        const own = pagesAround(el).find((p) => candidates.includes(p.group))
        if (own) return own.group
        // 公共部分：由内向外，第一层含有候选组的祖先决定
        for (const a of ancestors(el)) {
            const here = candidates.filter((g) => contains(a, g.el))
            if (here.length === 1) return here[0]
            if (here.length > 1) throw new Error(`${id}：${describe(el)} 可以属于多个页面组，请写成 new Link('组名:页名') 或 new ${el.constructor.name}('组名')（组名用页面组的 setName）`)
        }
        throw new Error(`${id}：${describe(el)} 找不到所属的页面组`)
    }
    const replace = (src: Element, dst: Element) => {
        const parent = src.parent!
        const i = parent.children.indexOf(src)
        ;(parent.children as Element[])[i] = dst
        dst.parent = parent
        src.parent = undefined
    }
    // 尺寸通过 setter 传递，确保普通态和聚焦态同步更新。
    const PLACE = [...GEOMETRY.filter(k => k !== 'size'), 'offsetX', 'offsetY', 'layer', 'visible'] as const
    const place = (src: Element, dst: Element) => {
        dst.name = src.name
        for (const k of PLACE) if ((src.props as Record<string, unknown>)[k] !== undefined) (dst.props as Record<string, unknown>)[k] = (src.props as Record<string, unknown>)[k]
        if (src.size !== undefined) dst.size = src.size
    }
    const take = (panel: Element): Element[] => { const items = [...panel.children]; for (const c of items) panel.remove(c); return items }
    const serverButton = (src: Button, method: string, args: unknown[], page: string | undefined, selected?: Expr) => {
        if (!server) return
        const index = server.alloc(), tag = `@b${index}|`, focusTag = `@b${index}|F`
        const sb = new ScreenButton(index, tag, focusTag)
        // 不让关闭按钮与普通动作争抢初始焦点。重开时仍优先聚焦上一次点击。
        if (method === '__close') {
            // 关闭动作不会重开，不能成为下一次显示时的焦点。
            sb.remove(sb.focused)
            sb.normal.setTag(tag).setFocusPrecedence(0)
        }
        if (src.focusPrecedence !== undefined) sb.normal.setFocusPrecedence(src.focusPrecedence)
        let control: Element = sb
        const enabled = src.enabled
        if (typeof enabled === 'object' && propIndices(enabled).size) {
            // 动作与数据分别占一个表单槽。禁用时只画普通态，避免内层数据槽接管点击。
            const active = new Panel().setVisible(enabled).add(sb)
            const disabled = new Panel().setVisible(enabled.not()).add(
                ...[...src.default.children, ...src.children].map(child => child.clone()))
            active.size = disabled.size = sb.size = src.size
            control = new Panel().add(active, disabled)
        } else if (enabled !== undefined) {
            sb.normal.button.setEnabled(enabled)
            sb.focused.button.setEnabled(enabled)
        }
        place(src, control)
        const visual = method === '__close' ? sb.normal : sb
        const d = take(src.default), h = take(src.hover), pr = take(src.pressed)
        if (d.length) visual.default.add(...d)
        if (h.length) visual.hover.add(...h)
        if (pr.length) visual.pressed.add(...pr)
        const always = [...src.children]
        for (const c of always) src.remove(c)
        if (always.length) visual.add(...always)
        if (selected && src instanceof NavButton && src.selected.children.length) sb.add(new Panel().setSize(Size.full()).setVisible(selected).add(...take(src.selected)))
        replace(src, control)
        server.manifest.buttons.push({ index, tag, focusTag, method, args, ...(page ? { page } : {}) })
    }
    const tabToggle = (src: NavButton, group: Group, target: string, step: boolean) => {
        const t = group.pages.link(target).setSize(Size.full())
        bindToggle(src, t)
        if (step) t.props.cuiTabsStep = true                        // 静态检查：客户端连续点击不可靠
        const d = take(src.default), h = take(src.hover), sel = take(src.selected)
        const selectedLook = sel.length ? sel : d.map((e) => e.clone())
        t.unchecked.add(...d)
        t.uncheckedHover.add(...(h.length ? h : d.map((e) => e.clone())))
        t.checked.add(...selectedLook)
        t.checkedHover.add(...selectedLook.map((e) => e.clone()))
        const wrap = new Panel()
        place(src, wrap)
        const always = [...src.children]
        for (const c of always) src.remove(c)
        // 公共图文放进开关，避免兄弟控件在预览中遮住点击。
        t.add(...always)
        wrap.add(t)
        replace(src, wrap)
    }
    const actions: Button[] = []
    const collect = (el: Element) => { if (el instanceof Button && (el instanceof NavButton || (server && el.binding))) actions.push(el); for (const c of kids(el)) collect(c) }
    collect(root)
    for (const el of actions) {
        const routerPage = router && pagesAround(el).find((p) => p.group === router)?.name
        if (!(el instanceof NavButton)) {
            const { method, args } = el.binding!
            if (server && !(el instanceof Close && method === '__close') && !server.isHandler(method)) {
                throw new Error(`${id}：国际版表单 ${el.name ?? el.type} 未声明动作 ${method}，请检查 actions 或 methods`)
            }
            serverButton(el, method, args, routerPage)
            continue
        }
        const group = findGroup(el)
        const ownPage = pagesAround(el).find((p) => p.group === group)?.name
        const at = ownPage ? group.order.indexOf(ownPage) : -1
        if (group.kind === 'router') {
            // 子页面里的 Prev / Next：首页 / 末页编译时隐藏；公共部分的由运行时在不可用时隐藏
            if ((el.nav === 'prev' && at === 0) || (el.nav === 'next' && at === group.order.length - 1)) { el.setVisible(false); continue }
            const target = el instanceof Link ? el.target : undefined
            serverButton(el, `__${el.nav}`, target ? [target] : [], ownPage, target ? group.pages.showing(target) : undefined)
        } else {
            if (el.nav === 'back') throw new Error(`${id}：选项卡（Tabs）中没有 Back：客户端不记录历史；需要返回时用 Router`)
            if (el instanceof Link) { tabToggle(el, group, el.target, false); continue }
            if (at < 0) throw new Error(`${id}：选项卡的公共部分不能放 new ${el.constructor.name}()：客户端不知道当前是哪一块，放进各块之中`)
            const target = group.order[at + (el.nav === 'next' ? 1 : -1)]
            if (!target) {
                // 首尾无目标的箭头只占布局位置，不能在网易画布中留下国际版的表单按钮。
                const hidden = new Panel()
                place(el, hidden)
                replace(el, hidden.setVisible(false))
                continue
            }
            tabToggle(el, group, target, true)
        }
    }
    return router
}

// 与运行时 this 上的内置成员和页面参数代理保留的字段一致。
const reservedFields = new Set(['player', 'close', 'nextTick', 'refresh', 'emit', 'setInterval', 'setTimeout', 'mc', 'then', 'toJSON'])

/** @internal 两种编译目标共用字段和动作声明。属性在每次构建时只解析一次。 */
export function pageFields(screen: Screen, state: Record<string, unknown> = {}) {
    const { id, props = {}, computed = {}, methods = {}, actions = [] } = screen.options
    const owner = new Map<string, 'props' | 'state' | 'computed' | 'methods' | 'actions'>()
    for (const [group, names] of [
        ['props', Object.keys(props)], ['state', Object.keys(state)], ['computed', Object.keys(computed)],
        ['methods', Object.keys(methods)], ['actions', actions],
    ] as const) {
        for (const name of names) {
            if (reservedFields.has(name)) throw new Error(`${id}：页面字段「${name}」是 CUI 保留名，请更换数据或动作名称`)
            if (owner.has(name)) throw new Error(`${id}：名字「${name}」同时出现在 ${owner.get(name)} 与 ${group} 中，名字不能重复`)
            owner.set(name, group)
        }
    }
    const declarations = new Map(Object.entries(props).map(([name, spec]) =>
        [name, { spec, ...readSpec(id, name, spec) }] as const))
    const isHandler = (name: string) => owner.get(name) === 'methods' || owner.get(name) === 'actions'
    return {
        owner, declarations, isHandler,
        argumentsFor: (read: (name: string) => unknown) => pageArguments(id, owner.keys(), key =>
            isHandler(key) ? { __method: key } satisfies MethodRef : read(key)),
    }
}

// 允许子组件用解构、剩余参数和展开语法传递字段。仅在取值时分配数据槽。
function pageArguments(id: string, names: Iterable<string>, read: (name: string) => unknown) {
    const fields: Record<string, unknown> = Object.create(null)
    for (const name of names) {
        Object.defineProperty(fields, name, { enumerable: true, get: () => read(name) })
    }
    return new Proxy(fields, {
        get(target, key) {
            if (typeof key !== 'string' || key === 'then' || key === 'toJSON') return undefined
            if (!Object.hasOwn(target, key)) throw new Error(`${id}：页面中使用了未定义的名字「${key}」，请检查数据和动作声明`)
            return target[key]
        },
    })
}

/** 一个界面 */
export class Screen {
    readonly pocket?: Screen
    readonly options: Omit<ScreenOptions, 'props'> & { props?: Record<string, PropSpec> }
    constructor(options: ScreenOptions) {
        const props = options.props && Object.fromEntries(Object.entries(options.props).map(([name, spec]) =>
            [name, typeof spec === 'function' ? { type: spec } : spec]))
        if (options.actions !== undefined && !Array.isArray(options.actions)) throw new Error(`${options.id}：actions 应是动作名数组`)
        const actions = new Set<string>()
        for (const name of options.actions ?? []) {
            if (typeof name !== 'string' || !/^[A-Za-z][A-Za-z0-9_]*$/.test(name) ||
                name in (options.methods ?? {}) || name === 'close' || actions.has(name) || Object.hasOwn(props ?? {}, name)) {
                throw new Error(`${options.id}：无效、重复或冲突的动作名称 ${String(name)}`)
            }
            actions.add(name)
        }
        this.options = { ...options, props, actions: options.actions && [...actions] }
        if (options.pocket) this.pocket = new Screen({ ...options, page: options.pocket, pocket: undefined })
        if (!options.id?.startsWith('cui_ui:')) throw new Error(`界面 id 必须以 cui_ui: 开头（收到 ${JSON.stringify(options.id)}）`)
        if (typeof options.page !== 'function') throw new Error(`${options.id}：缺少 page（根页面函数，例如 page: (data) => new Page()）`)
    }

    /** 界面 id */
    get id(): string { return this.options.id }

    /** 最近一次 build() 中创建的页面组（previewForm 用来写入起始页的翻页箭头） */
    private lastPages: Pages[] = []

    /** 多页时的路由表（build() 之后可用；浏览器预览用） */
    paging(): ServerPaging | undefined {
        const p = this.lastPages[0]?.serverPaging(this.id)
        return p && (p.arrows.length || p.stay !== undefined) ? p : undefined
    }

    /** 为玩家打开界面（行为包脚本中）；props 为传给界面的数据，未传的取 computed 或默认值。已打开时更新 props 并重新显示 */
    open(player: { readonly id: string }, props?: Record<string, unknown>): void { hook(player).open(this, player, props) }
    /** 只更新已打开界面的指定属性。defer 为 true 时留到下一次显示，不主动刷新。 */
    patch(player: { readonly id: string }, props: Record<string, unknown>, options?: { defer?: boolean }): boolean {
        return hook(player).patch(this, player, props, options)
    }
    /** 本轮界面更新处理完后，在下一次调度执行。关窗自动取消，不代表客户端已绘制。 */
    nextTick(player: { readonly id: string }, callback: () => void): boolean {
        return hook(player).nextTick(this, player, callback)
    }
    /** 关闭玩家的这个界面（之后调用 onClose） */
    close(player: { readonly id: string }): void { hook(player).close(this, player) }
    /** 玩家是否打开着这个界面 */
    isOpen(player: { readonly id: string }): boolean { return hook(player).isOpen(this, player) }

    private listeners = new Map<string, Set<(player: any, ...args: any[]) => unknown>>()
    /**
     * 接收界面逻辑中 this.emit(事件名, …) 发出的事件（行为包脚本中登记）：处理和游戏打交道的事，例如给物品、扣金币。
     * 处理函数得到玩家与 emit 的参数；可以是异步的。界面在事件处理完之后才重新打开，处理中对界面的更新（open() 传入新数据、修改状态）合并为一次。
     */
    on(event: string, handler: (player: any, ...args: any[]) => unknown): this {
        let set = this.listeners.get(event)
        if (!set) this.listeners.set(event, (set = new Set()))
        set.add(handler)
        return this
    }
    /** 取消 on() 登记的处理函数 */
    off(event: string, handler: (player: any, ...args: any[]) => unknown): this {
        this.listeners.get(event)?.delete(handler)
        return this
    }
    /** @internal 运行时取事件的处理函数 */
    _listeners(event: string): ((player: any, ...args: any[]) => unknown)[] { return [...(this.listeners.get(event) ?? [])] }

    /** 构建视图：返回控件树与清单（构建时调用） */
    build(screenIndex = 0): { root: Element, manifest: ScreenManifest } {
        const { id, props = {}, computed = {} } = this.options
        const stateInit = this.options.state?.call({}) ?? {}
        const { owner, declarations, isHandler, argumentsFor } = pageFields(this, stateInit)
        // computed 的示例值：用初始状态与 props 的默认值算一次（出错则为空文字），只用于推断种类与预览
        const sample: Record<string, unknown> = {}
        for (const [name, { def }] of declarations) sample[name] = def
        Object.assign(sample, stateInit)
        const failedSamples = new Set<string>()
        const sampleCtx: Record<string, unknown> = new Proxy(sample, {
            get(target, key) {
                if (typeof key !== 'string' || !Object.hasOwn(computed, key)) return Reflect.get(target, key)
                if (failedSamples.has(key)) return ''
                try { return computed[key].call(sampleCtx) }
                catch (error) {
                    failedSamples.add(key)
                    console.warn(`[bedrock-cui] ${id}：构建时无法计算 computed.${key}，按空文字推断类型。原因：${String(error)}`)
                    return ''
                }
            },
        })

        let next = 0
        const alloc = () => next++
        const manifest: ScreenManifest = { id, data: [], buttons: [] }
        const richPlans: RichPlan[] = []
        const bindProgress = (value: number | PropRef, max: number | PropRef): PropRef => {
            const operand = (input: number | PropRef): ProgressOperand => {
                if (typeof input === 'number') return input
                if (!(input instanceof PropRef) || input._bindProgress !== bindProgress) {
                    throw new Error(`${id}：ProgressBar 的数值参数应是数字或当前页面的数据`)
                }
                return { slot: input.index }
            }
            const v = operand(value), m = operand(max)
            const def = progressPermille(value instanceof PropRef ? value.defaultValue : value, max instanceof PropRef ? max.defaultValue : max)
            const index = alloc(), tag = `@p${index}|`
            ;(manifest.progress ??= []).push({ index, tag, value: v, max: m, default: def })
            return new PropRef('progress', index, tag)
        }
        // 数据通道：视图第一次用到某个名字时分配按钮
        const channels = new Map<string, PropRef | PropRef[]>()
        const channel = (name: string): PropRef | PropRef[] => {
            const hit = channels.get(name)
            if (hit) return hit
            const source = owner.get(name) === 'props' ? 'prop' : owner.get(name) as 'state' | 'computed'
            let kind: DataKind, def: unknown, length = 1
            if (source === 'prop') ({ kind, def, length } = declarations.get(name)!)
            else {
                def = source === 'state' ? stateInit[name] : sampleCtx[name]
                const k = kindOfValue(def)
                if (!k) throw new Error(`${id}：${source}.${name} 的值不是文字、数字、布尔值、{ text, icon }、列表或计时器，视图不能直接显示（用 computed 转为文字）`)
                kind = k
                if (kind === 'list') length = Math.max(1, (def as unknown[]).length)
            }
            const numeric = source === 'prop' ? props[name].type === Number : typeof def === 'number'
            const slots: PropSlot[] = [], refs: PropRef[] = []
            for (let i = 0; i < length; i++) {
                const index = alloc(), tag = `@p${index}|`
                const slot: PropSlot = { index, tag }
                slots.push(slot)
                const ref = new PropRef(kind === 'list' ? `${name}[${i}]` : name, index, tag, kind === 'flag')
                ref.defaultValue = kind === 'list' ? (def as unknown[])[i] : def
                ref._bindProgress = bindProgress
                if (kind === 'text' && !numeric && !(def instanceof Timer)) ref._bindRich = layout => {
                    const plans = slot.rich ??= []
                    const hit = plans.find(p => p.width === layout.width && p.lines === layout.lines &&
                        p.icons === layout.icons && p.lineGap === layout.lineGap)
                    if (hit) return hit
                    const plan: RichPlan = { ...layout, start: next }
                    next += 2 * richPieces(layout)
                    plans.push(plan)
                    richPlans.push(plan)
                    return plan
                }
                if (kind === 'list') ref._list = slots
                if (kind === 'list') ref._bindFlow = (position, count, columns) => {
                    if (position !== i || length !== count) throw new Error('Flow 需要按原顺序传入完整列表')
                    // 一份列表可用于多个布局。同列数共享坐标，间距留给各自的控件。
                    const layouts = slot.flow ??= []
                    let pair = layouts.find(p => p.columns === columns)
                    if (!pair) {
                        pair = { columns, column: alloc(), row: alloc() }
                        layouts.push(pair)
                    }
                    const axis = (index: number) => new PropRef(ref.propName, index, `@p${index}|`).number
                    return { column: axis(pair.column), row: axis(pair.row) }
                }
                // 纯数字沿用单个按钮。混合外观按源槽位分配一次，多个图标和按钮共享。
                if (!numeric) ref._bindItem = () => {
                    if (!slot.native) {
                        const index = alloc()
                        slot.native = { index, tag: `@p${index}|` }
                    }
                    return new PropRef(ref.propName, slot.native.index, slot.native.tag).number
                }
                refs.push(ref)
            }
            // 计时器：组件的速度按构建时的总时长决定，运行时据此检查传入的计时器
            manifest.data.push({ name, source, kind, slots, default: def,
                ...(kind === 'list' && props[name]?.of === Item ? { itemList: true } : {}),
                ...(def instanceof Timer ? { timerSeconds: def.seconds } : {}) })
            const out = kind === 'list' ? refs : refs[0]
            channels.set(name, out)
            return out
        }

        // 页面函数的参数：只有使用者定义的名字（数据占位与方法引用），框架不放任何东西进去
        const data = argumentsFor(channel)

        // 根控件也可以直接返回绑定动作的按钮，给展开后的控件留一个父节点。
        const renderPage = pageBuilder(() => { manifest.local = true }, screenIndex)
        const view = renderPage(this.options.page, data)
        const root = view instanceof Button ? new Panel().setSize(Size.full()).add(view) : view
        if (!(root instanceof Element)) throw new Error(`${id}：page 应返回一个 Page`)

        const router = expandNavigation(id, root, data, renderPage, { alloc, manifest, isHandler })

        // Router：「原地不动」按钮（当前页没有被点中的按钮时接住点击），清单记子页面的顺序
        if (router) {
            root.add(router.pages.stayButton())
            manifest.router = { pages: router.order }
        }
        // 新增的纵坐标追加在动作之后，旧页面的属性、内容和点击编号保持不变。
        for (const plan of richPlans) {
            plan.yStart = next
            next += richPieces(plan)
        }
        this.lastPages = router ? [router.pages] : []
        return { root, manifest }
    }

    /** @internal 动态图标只查当前显示的数据，允许联动包在运行时提供路径或编号。 */
    _items(manifest: ScreenManifest): ItemSource | undefined {
        const resolve = this.options.resolveItem
        return resolve ? name => manifest.items?.[name] ?? resolve(name) : manifest.items
    }

    /** 预览用的表单内容：数据的默认值按清单写进按钮（文字 = 标记 + 文字，图标），按钮写上标记 */
    previewForm(manifest = this.build().manifest): { buttons: string[], icons: string[] } {
        const buttons: string[] = [], icons: string[] = []
        const own: Record<number, FormButtonSpec> = {}
        const items = this._items(manifest)
        for (const d of manifest.data) {
            const values: unknown[] = d.kind === 'list' ? (d.default as unknown[]) : [d.default]
            d.slots.forEach((s, i) => {
                const v = values[i]
                writeDataSlot(own, d, s, v instanceof Timer ? v.toJSON() : v, items)
            })
            writeRanks(own, d.slots)
        }
        for (const [i, button] of Object.entries(own)) {
            buttons[+i] = buttonTextOf(button)
            icons[+i] = buttonIconOf(button) ?? ''
        }
        for (const p of manifest.progress ?? []) {
            buttons[p.index] = p.tag + p.default
            icons[p.index] = ''
        }
        // 初始状态的跳转按钮：没有历史（Back 隐藏）；公共部分的 Prev / Next 看起始页
        const order = manifest.router?.pages ?? []
        const start = this.lastPages[0]?.serverPaging(this.id).start
        const at = order.indexOf(start ?? '')
        for (const b of manifest.buttons) {
            if (b.method === '__back') continue
            if (b.page === undefined && ((b.method === '__prev' && at <= 0) || (b.method === '__next' && (at < 0 || at >= order.length - 1)))) continue
            buttons[b.index] = b.tag; icons[b.index] = ''
        }
        // 翻页箭头：起始页的箭头与「原地不动」按钮
        for (const p of this.lastPages) {
            const paging = p.serverPaging(this.id)
            if (!paging.arrows.length && paging.stay === undefined) continue
            const own: Record<number, FormButtonSpec> = {}
            buttons.forEach((t, i) => { if (t !== undefined) own[i] = t })
            pagingButtons(paging, paging.start, 'next', own).forEach((t, i) => { if (t) buttons[i] = t })
        }
        return { buttons: Array.from(buttons, (x) => x ?? ''), icons: Array.from(icons, (x) => x ?? '') }
    }
}

type ViewRef<T> = T extends readonly unknown[] ? PropRef[] : PropRef
type PageData<P, S, C extends Record<string, (...args: any[]) => unknown>, M, A extends string> =
    { [K in keyof P]: P[K] extends { type: ArrayConstructor } ? PropRef[] : PropRef } &
    { [K in keyof S]: ViewRef<S[K]> } &
    { [K in keyof C]: ViewRef<ReturnType<C[K]>> } &
    { [K in keyof M | A]: MethodRef }

/** 定义一个界面。页面参数按数据声明推导，动作与方法均可交给 onClick。 */
export function defineUI<
    P extends NonNullable<ScreenOptions['props']> = {},
    S extends Record<string, unknown> = {},
    C extends NonNullable<ScreenOptions['computed']> = {},
    M extends NonNullable<ScreenOptions['methods']> = {},
    A extends string = never,
>(options: Omit<ScreenOptions, 'props' | 'state' | 'computed' | 'methods' | 'actions' | 'page' | 'pocket'> & {
    props?: P
    state?(): S
    computed?: ScreenOptions['computed'] & C & ThisType<any>
    methods?: ScreenOptions['methods'] & M & ThisType<any>
    actions?: readonly A[]
    // 只从声明推导字段，避免独立的页面函数反向改变推断结果。
    page(data: NoInfer<PageData<P, S, C, M, A>>): Element
    pocket?(data: NoInfer<PageData<P, S, C, M, A>>): Element
}): Screen {
    return new Screen(options)
}
