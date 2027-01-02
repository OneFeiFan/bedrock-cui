import { Column, Element, Grid, Image, Panel, Raw, Row, Stack, snapshotRoot } from '../core/element.js'
import { Anchor, Size, SOLID_TEXTURE, Texture } from '../core/values.js'
import { compileExpr, isExpr } from '../core/expr.js'
import type { Anim } from '../core/anim.js'
import { Close, Tabs } from '../core/pageElements.js'
import { slotReader, slotPrefix, type SlotData } from '../core/slotData.js'
import { checkIdAux, type ItemSource } from '../core/item.js'
import { pageBuilder } from '../core/local.js'
import { expandNavigation } from '../core/screen.js'
import { walk, type RNode } from '../core/node.js'
import { layout, type Box, type Rect } from '../layout/engine.js'
import { evalOffset, parseSize, usesChildren } from '../layout/units.js'
import { compileSnapshots, type CompileResult } from './compile.js'
import { blockSlotScript } from './containerServer.js'

export type ContainerTarget = 'bedrock' | 'netease'
type Json = Record<string, unknown>
const cell = 18
type RenderSlot = (index: number, side: number, background?: Texture) => Element
type Profile = 'classic' | 'pocket'

/** 方块的静态漏斗权限。按面指定输入时，每个面只能声明一次。 */
export interface HopperRules {
    input: boolean | readonly {face: number, slots: readonly number[]}[]
    output: boolean
}

interface NativeHopper {
    input: boolean
    input_slot?: {face: number, slot: number[]}[]
    output: boolean
}

function hopperConfig(rules: HopperRules, count: number): NativeHopper {
    if (!rules || typeof rules.output !== 'boolean' || Object.keys(rules).some(k => k !== 'input' && k !== 'output'))
        throw new Error('漏斗权限需要 input 和布尔值 output')
    const {input, output} = rules
    if (typeof input === 'boolean') return {input, output}
    // 网易会把空列表解释为允许全部。错误的白名单不能扩大权限。
    if (!Array.isArray(input) || !input.length) throw new Error('漏斗 input 请用布尔值或非空的输入面列表')
    const faces = new Set<number>()
    const input_slot = Array.from(input, rule => {
        const {face, slots} = rule ?? {}
        if (!Number.isInteger(face) || face < 0 || face > 5 || faces.has(face))
            throw new Error('漏斗输入面须为 0–5 的整数且不能重复')
        faces.add(face)
        if (!Array.isArray(slots) || !slots.length || new Set(slots).size !== slots.length ||
            !Array.from(slots).every(i => Number.isInteger(i) && i >= 0 && i < count))
            throw new Error('漏斗输入槽号不能为空、重复或超出容器容量')
        return {face, slot: [...slots]}
    })
    return {input: true, input_slot, output}
}

/** 在页面函数中使用 local()。两套布局共用容量和槽号，页面函数只在构建时执行。 */
export function defineContainer(options: {
    id: string
    title: string
    slotCount: number
    hopper?: HopperRules
    page: (profile: Profile, slot: (index: number) => SlotData) => Panel
}): ContainerPage {
    const {id, title, slotCount, page} = options
    function build(profile: Profile) {
        const key = id + '_' + profile
        const root = pageBuilder(undefined, key)(() => page(profile, slotReader(key, slotCount)), undefined)
        if (!(root instanceof Panel) || root.parent || root instanceof ContainerPage || root instanceof SlotGrid)
            throw new Error('defineContainer 的页面函数应返回独立的 Panel')
        dimensions(root)
        return root
    }
    const classic = build('classic')
    const result = new ContainerPage(id, title, slotCount).setSize(...dimensions(classic)).add(classic)
        .setPocketLayout(build('pocket'))
    if (options.hopper !== undefined) result.setHopper(options.hopper)
    return result
}

/** 共用工作区。原生容器和普通页面可以复用槽位的位置与编号。 */
export class ContainerPage extends Panel {
    private pocketLayout?: Panel
    private hopperRules?: NativeHopper

    /** 返回独立的网易方块配置，避免多个方块共用可变的槽号数组。 */
    get hopper(): NativeHopper | undefined {
        const rules = this.hopperRules
        if (!rules?.input_slot) return rules && {...rules}
        return {...rules, input_slot: rules.input_slot.map(({face, slot}) => ({face, slot: [...slot]}))}
    }

    /** 仅网易方块支持。省略时沿用引擎默认值。 */
    setHopper(rules: HopperRules): this {
        this.hopperRules = hopperConfig(rules, this.slotCount)
        return this
    }

    constructor(readonly id: string, readonly title: string, readonly slotCount: number) {
        super()
        this.setSize(162, Math.ceil(slotCount / 9) * cell)
    }

    /** 可选的携带版工作区。沿用页面的容量和槽号，两端都用这份排布。 */
    setPocketLayout(panel: Panel): this {
        if (!(panel instanceof Panel) || panel.parent || panel instanceof ContainerPage || panel instanceof SlotGrid)
            throw new Error('携带版工作区请使用独立的 Panel')
        for (let p: Element | undefined = this; p; p = p.parent)
            if (p === panel) throw new Error('携带版工作区不能包含主页面')
        this.pocketLayout = panel
        return this
    }

    /** 普通页面只复用布局与槽号。返回的控件没有原生库存和拖拽能力。 */
    renderFormSlots(render: RenderSlot, profile: Profile = 'classic'): Panel {
        return renderBody(this.layoutFor(profile), this.slotCount, render)
    }

    /** @deprecated 仅复用布局。普通页面请改用 renderFormSlots，原生拖拽请直接登记 ContainerPage。 */
    renderSlots(render: RenderSlot, profile: Profile = 'classic'): Panel {
        return this.renderFormSlots(render, profile)
    }

    /** 返回指定工作区的原始声明。未单独排版时两种模式共用经典工作区。 */
    layoutFor(profile: Profile): Panel {
        if (profile !== 'classic' && profile !== 'pocket') throw new Error('布局须为 classic 或 pocket')
        return profile === 'pocket' && this.pocketLayout ? this.pocketLayout : this
    }
}

/** 从 first 开始按行连续排列，默认每格 18 像素。 */
export class SlotGrid extends Panel {
    private spacing: readonly [number, number] = [0, 0]
    private background?: Texture

    constructor(readonly first: number, readonly columns: number, readonly rows: number) {
        super()
        if (![first, columns, rows].every(Number.isSafeInteger) || first < 0 ||
            columns < 1 || rows < 1 || columns * rows > 108) throw new Error('原生槽位索引或行列数无效')
        this.props.cuiSlotKind = 'native'
        this.setAnchor(Anchor.TOP_LEFT).setSize(columns * cell, rows * cell)
    }

    /** 横向与纵向间距，单位为像素，默认均为 0。 */
    get gap(): readonly [number, number] { return this.spacing }
    /** 单格的像素边长，默认 18，须为正整数。 */
    get cellSize(): number {
        const [w, h] = this.size?.toJSON() ?? []
        const [x, y] = this.spacing
        const side = typeof w === 'number' ? (w - x * (this.columns - 1)) / this.columns : NaN
        if (!Number.isSafeInteger(side) || side < 1 || h !== side * this.rows + y * (this.rows - 1))
            throw new Error('槽位须为边长为正整数的正方形，请使用 setCellSize')
        return side
    }
    setCellSize(side: number): this {
        if (!Number.isSafeInteger(side) || side < 1) throw new Error('槽位边长须为正整数')
        const [x, y] = this.spacing
        return this.setSize(this.columns * side + (this.columns - 1) * x, this.rows * side + (this.rows - 1) * y)
    }
    setGap(x: number, y = x): this {
        if (![x, y].every(n => Number.isSafeInteger(n) && n >= 0)) throw new Error('槽位间距须为非负整数')
        const side = this.cellSize
        this.spacing = [x, y]
        return this.setCellSize(side)
    }
    /** 整组共用的格底贴图，未设置时沿用原生外观。 */
    get slotBackground(): Texture | undefined { return this.background }
    /** 用贴图路径或 Texture 设置整组格底。 */
    setBackground(texture: Texture | string): this {
        this.background = Texture.from(texture)
        return this
    }
}

export class Slot extends SlotGrid {
    constructor(index: number) { super(index, 1, 1) }
}

/** 网易独立原生容器。打开时使用 screenName，槽位属于玩家的共享 UI 集合。 */
export interface CompiledStandaloneContainer {
    screenName: string
    slotCount: number
    files: CompiledContainer['files']
    textures: CompiledContainer['textures']
    issues: CompiledContainer['issues']
}

export interface CompiledContainer {
    /** 可选写入行为包的 BlockSlots 服务端模块源码。国际版为 JS，网易为 Python。 */
    server: string
    /** 仅合并对应字段，保留方块的其他描述、组件与方块实体属性。 */
    block: {
        description: {base_block?: string}
        components: Json & {
            'minecraft:block_entity'?: {container: {slot_count: number, title: string, show_ui_on_interaction: boolean}}
            'netease:block_container'?: {container_size: number, screen_name: string, custom_description: string, hopper?: NativeHopper}
        }
    }
    /** 自定义画布的资源包路径，按顺序追加至 ui/_ui_defs.json。国际版只接入原生网格时跳过这些文件。 */
    files: Record<string, Json>
    /** 按资源包相对路径写入的内置贴图，无需登记到 _ui_defs。 */
    textures: Record<string, Uint8Array>
    issues: CompileResult['issues']
}

function dimensions(panel: Panel): [number, number] {
    const [w, h] = panel.size?.toJSON() ?? []
    if (typeof w !== 'number' || typeof h !== 'number' || !Number.isFinite(w + h) || w <= 0 || h <= 0)
        throw new Error('工作区需要明确的正数像素宽高')
    return [w, h]
}

function checkPlacement(el: Element) {
    if ((el.visible !== undefined && el.visible !== true) || (el.enabled !== undefined && el.enabled !== true) ||
        el.alpha === 0 || el.props.raw || el.clip || el.props.offsetX || el.props.offsetY || el.props.anims?.length) {
        throw new Error('不能隐藏或改写原生槽位，快捷转移仍能向隐藏格放入物品')
    }
}

// 先排版空槽组，再填入各目标的控件。槽位按页面坐标检查，跨分组也不能重叠。
function renderBody(source: Panel, count: number, render: RenderSlot, prefix?: string): Panel {
    const viewport = dimensions(source)
    if (!Number.isInteger(count) || count < 1 || count > 108) throw new Error('工作区容量应为 1–108')
    const body = source.clone()
    if (prefix) expandNavigation(prefix, body, {}, pageBuilder(undefined, prefix), undefined, prefix + '_')
    const groups: SlotGrid[] = []
    const used = new Set<number>()
    function visit(el: Element, inState = false) {
        if (prefix && el instanceof Close && el.binding?.method === '__close') {
            el.setPressedName('button.menu_exit')
            el.props.cuiClose = true
        }
        if (!(el instanceof SlotGrid)) {
            el.children.forEach(child => visit(child, inState))
            for (const state of Object.values(el.slots() ?? {})) visit(state, true)
            return
        }
        if (el.props.cuiSlotKind === 'form')
            throw new Error(`${prefix ?? '工作区'}：renderFormSlots（旧名 renderSlots）已把原生槽位换成普通控件，无法拖拽物品。请用原始 ContainerPage 和 Slot/SlotGrid 编译`)
        if (inState) throw new Error('原生槽位不能放在开关或按钮的状态中')
        if (el.children.length || el.props.padding || el.props.grow || el.minSize || el.maxSize)
            throw new Error('槽位组请用 setCellSize 和 setGap 设置固定尺寸，不可添加子控件')
        for (let parent: Element | undefined = el; parent; parent = parent.parent) {
            checkPlacement(parent)
            if (parent instanceof Tabs) throw new Error('原生槽位不能放在 Tabs 里，请只切换说明区')
            if ((parent instanceof Row || parent instanceof Column || parent instanceof Stack) &&
                parent.children.some(child => isExpr(child.visible)))
                throw new Error('原生槽位所在的行列不能随开关重排，请将切换内容放入固定大小的 Panel')
            if (!(parent instanceof Panel || parent instanceof Grid || parent instanceof Stack ||
                parent instanceof Row || parent instanceof Column))
                throw new Error('槽位请放在 Panel、Grid、Row、Column 或 Stack 中')
        }
        for (let i = 0; i < el.rows * el.columns; i++) {
            const index = el.first + i
            if (index >= count || used.has(index)) throw new Error('槽号越界或重复 ' + index)
            used.add(index)
        }
        el.props.cuiSlotGroup = groups.length
        groups.push(el)
    }
    visit(body)
    if (used.size !== count) throw new Error(`${prefix ?? '工作区'}：存在未显示的槽位，快捷转移可能把物品放入隐藏格。请用 Slot 或 SlotGrid 声明全部槽号，按钮和图标不能代替原生槽位`)

    const [root] = layout([snapshotRoot(body, 'body')], {viewport})
    const positions: Rect[] = []
    function locate(box: Box) {
        const id = box.node.props.cuiSlotGroup
        if (id !== undefined) positions[id] = box.rect
        box.children.forEach(locate)
    }
    locate(root)
    const cells: Rect[] = []
    groups.forEach((grid, id) => {
        delete grid.props.cuiSlotGroup
        if (prefix) delete grid.props.cuiSlotKind
        else grid.props.cuiSlotKind = 'form'
        const rect = positions[id]
        const [w, h] = dimensions(grid)
        if (!rect || rect.w !== w || rect.h !== h) throw new Error('布局隐藏了槽位组或改变了格子尺寸')
        const {first, columns, rows, cellSize: side, gap: [gx, gy]} = grid
        for (let i = 0; i < columns * rows; i++) {
            const index = first + i
            const dx = (i % columns) * (side + gx), dy = Math.floor(i / columns) * (side + gy)
            const x = rect.x - root.rect.x + dx, y = rect.y - root.rect.y + dy
            if (!Number.isFinite(x + y) || x < 0 || y < 0 || x + side > viewport[0] || y + side > viewport[1])
                throw new Error('槽位不能超出页面 ' + index)
            if (cells.some(r => x < r.x + r.w && x + side > r.x && y < r.y + r.h && y + side > r.y))
                throw new Error('槽位重叠 ' + index)
            cells.push({x, y, w: side, h: side})
            const item = render(index, side, grid.slotBackground)
            if (!(item instanceof Element) || item.parent || item === source || item === body)
                throw new Error('每个槽位需要一个独立的控件')
            grid.add(item.setName('slot_' + index).setAnchor(Anchor.TOP_LEFT).setOffset(dx, dy).setSize(side, side))
        }
    })
    return body
}

const use = (template: string, props: Json = {}) => ({[template]: props})

function desktop(ns: string, title: string, width: number, height: number) {
    const controls = [
        use('heading@common.section_heading_label', {
            anchor_from: 'top_left', anchor_to: 'top_left', offset: [7, 6],
            size: [width - 18, 12], text: title, localize: false,
        }),
        use('body@' + ns + '.body'),
        use('inventory@common.inventory_panel_bottom_half_with_label', width === 162 ? {} : {
            size: [176, 93], anchor_from: 'bottom_middle', anchor_to: 'bottom_middle',
        }),
        use('hotbar@common.hotbar_grid_template'),
        use('hold@common.inventory_take_progress_icon_button'),
        use('flying@common.flying_item_renderer', {layer: 15}),
    ]
    return {type: 'panel', controls: [
        use('helpers@common.container_gamepad_helpers'),
        use('selected_item_details_factory@common.selected_item_details_factory'),
        use('item_lock_notification_factory@common.item_lock_notification_factory'),
        use('root@common.root_panel', {size: [width + 14, height + 116], layer: 1, controls: [
            use('frame@common.common_panel', {$close_button_layer: 8}),
            {content: {type: 'panel', layer: 5, controls}},
            use('selected@common.inventory_selected_icon_button'),
            use('cursor@common.gamepad_cursor_button'),
        ]}),
    ]}
}

const percent = (part: number, total: number) => +(100 * part / total).toFixed(5)

// 动画链可以循环，同一段也可能被两套布局共用。只在携带版副本上换算长度。
function scaleAnim(anim: Anim, parent: number[], sizeBasis: number[], seen = new Map<Anim, Anim>()): Anim {
    const cached = seen.get(anim)
    if (cached) return cached
    const basis = anim.type === 'size' ? sizeBasis : anim.type === 'offset' ? parent : undefined
    const scale = (v: Anim['from']) => basis && Array.isArray(v)
        ? v.map((n, i) => typeof n === 'number' && basis[i] ? percent(n, basis[i]) + '%' : n) : v
    const copy = Object.assign(Object.create(Object.getPrototypeOf(anim)), anim, {from: scale(anim.from), to: scale(anim.to)})
    seen.set(anim, copy)
    if (anim.next) copy.next = scaleAnim(anim.next, parent, sizeBasis, seen)
    return copy
}

// 在布局组件展开后换算，Row 的间距、Grid 的单元格和嵌套面板用各自的父尺寸。
function scalePocket(root: RNode, width: number, height: number) {
    const [tree] = layout([root], {viewport: [width, height], forceVisible: true, allStates: true})
    function resize(box: Box) {
        const {w, h} = box.rect
        const [cols, rows] = box.node.props.dims ?? [1, 1]
        const parent = [w / cols, h / rows]
        // 父级按内容定宽或定高时，子项尺寸再按父级换算就会循环依赖。偏移不参与测量。
        const sizeBasis = parent.map((length, axis) =>
            usesChildren(parseSize(box.node.props.size?.[axis])) ? 0 : length)
        for (const child of box.children) {
            const p = child.node.props
            if (p.anims) p.anims = p.anims.map((a: Anim | string) => typeof a === 'string' ? a : scaleAnim(a, parent, sizeBasis))
            for (const key of ['size', 'offset', 'minSize', 'maxSize']) {
                if (!p[key]) continue
                // anchored_offset 的单位是控件自身尺寸，另一轴也必须保留数值。
                if (key === 'offset' && (p.offsetX || p.offsetY)) continue
                p[key] = p[key].map((value: number | string, axis: number) => {
                    const length = key === 'offset' ? parent[axis] : sizeBasis[axis]
                    if (!length) return value
                    if (typeof value === 'number') return percent(value, length) + '%'
                    if (typeof value !== 'string' || !value.includes('px')) return value
                    if (usesChildren(parseSize(value))) return value
                    const pixels = key === 'size' ? (axis ? child.rect.h : child.rect.w) : evalOffset(value, length)
                    return percent(pixels, length) + '%'
                })
            }
            resize(child)
        }
    }
    resize(tree)
    root.props.size = ['100%', percent(height, width) + '%x']
}

// 真实槽位和只读渲染器都要在各自的集合上下文中指定索引。
function slotStack(collection: string, item: Raw) {
    return new Stack('horizontal').setRaw('collection_name', collection).add(item)
}

function nativeBody(body: Panel, name: string, id: string, ns: string, collection: string, overlays: Json): RNode {
    const root = snapshotRoot(body, name)
    const sources = new Map<string, {fields: Set<string>, mirrors: RNode[]}>()
    const cells = new Map<string, Json>()
    const profile = name === 'body' ? 'classic' : 'pocket'
    const key = slotPrefix + id + '_' + profile + '_'
    const target = collection === 'container_items' ? '国际版方块' : collection === 'netease_container' ? '网易方块' : '网易独立'
    const context = `${target}容器 ${id}/${profile}`
    walk([root], node => {
        if ((node.type === 'button' && !node.props.cuiClose) || node.props.collection === 'form_buttons')
            throw new Error(`${context}/${node.path}：原生容器不能派发表单按钮事件或读取表单数据。切换显示可用 local，提交表单动作请用 defineUI`)
        if (node.type === 'raw' && node.props.json.$item_collection_name === collection &&
            ['common.container_item','common.pocket_ui_container_item'].includes(node.props.template))
            cells.set(key + node.props.json.collection_index, node.props.json)
        for (const [prop, value] of Object.entries(node.props)) {
            if (!isExpr(value)) continue
            const {globals, collections, controls} = compileExpr(value)
            for (const {control, property} of controls) {
                if (!control.startsWith(slotPrefix)) continue
                node.props.cuiNativeSource = true
                if (!sources.has(control)) sources.set(control, {fields: new Set(), mirrors: []})
                const source = sources.get(control)!
                if (prop === 'itemRendererData') source.mirrors.push(node)
                else source.fields.add(property)
            }
            if (globals.some(key => key === '#form_text' || key === '#title_text' || key.startsWith('#form_button_')) ||
                collections.some(c => c.collection === 'form_buttons'))
                throw new Error(`${context}/${node.path}：原生容器不能读取表单数据。显示槽位数据请用 slot(i)`)
        }
    })
    for (const [control, {fields, mirrors}] of sources) {
        const cell = cells.get(control)
        if (!cell) throw new Error('只能读取当前容器布局里的槽位 ' + control)
        // 26.71 通过 view 转发 #item_renderer_data 会显示空白。让原版渲染器直接
        // 读取集合，外层保留原控件的位置、可见性和动画，不复制槽位按钮。
        for (const mirror of mirrors) {
            const item = new Raw({
                collection_index: cell.collection_index, $item_collection_name: collection,
                $item_renderer_binding_condition: 'always',
            }, 'common.item_renderer').setName('item').setSize(Size.full()).setLayer(0)
            mirror.type = 'panel'
            delete mirror.props.itemRendererData
            mirror.children.unshift(snapshotRoot(slotStack(collection, item).setSize(Size.full()), 'cui_mirror'))
        }
        // 数量、耐久等普通读数仍共享原格的装饰层。
        if (!fields.size) continue
        const overlay = name + '_read_' + cell.collection_index
        cell.$cell_overlay_ref = ns + '.' + overlay
        overlays[overlay] = {type: 'panel', controls: [{[control]: {
            type: 'panel', size: [1,1],
            bindings: Array.from(fields, binding_name => ({
                binding_type: 'collection', binding_collection_name: collection, binding_name, binding_condition: 'always',
            })),
        }}]}
    }
    return root
}

function pocket(ns: string, title: string, width: number, height: number) {
    // 左栏保留原生背包。右栏按九格宽度等比居中，超出视口时可滚动。
    return {type: 'panel', controls: [
        use('helpers@common.container_gamepad_helpers', {layer: 3}),
        use('background@pocket_containers.background_panel', {layer: 0}),
        use('header@pocket_containers.header_area', {layer: 2, $container_title: title, $localize_title: true}),
        use('bag@pocket_containers.half_screen', {$container_size: 36, $pane_collection: 'combined_hotbar_and_inventory_items'}),
        {machine: {
            type: 'panel', size: ['50%', '100% - 27px'], offset: [0, 27],
            anchor_from: 'top_middle', anchor_to: 'top_left', layer: 1,
            controls: [use('layout@common.scrolling_panel', {
                size: ['94%', percent(height, width) + '%x + 2px'], max_size: [9 * 28, '95%'],
                $scrolling_content: ns + '.pocket_body', $show_background: false,
                $allow_scrolling_even_when_content_fits: false,
            })],
        }},
        use('selected_item_details_factory@common.selected_item_details_factory'),
        use('item_lock_notification_factory@common.item_lock_notification_factory'),
        use('cursor@common.gamepad_cursor_button'),
        use('selected@common.inventory_selected_icon_button'),
        use('hold@common.inventory_take_progress_icon_button'),
        use('flying@common.flying_item_renderer', {layer: 12}),
    ]}
}

/** 默认生成方块容器。国际版正式版用 block 接入库存，files 中的自定义画布须在目标版本实测。网易独立原生容器用 standalone。 */
export function compileContainer(page: ContainerPage, target: ContainerTarget, host?: 'block', options?: {items: ItemSource}): CompiledContainer
export function compileContainer(page: ContainerPage, target: 'netease', host: 'standalone', options?: {items: ItemSource}): CompiledStandaloneContainer
export function compileContainer(page: ContainerPage | { id?: string }, target: ContainerTarget, host: string = 'block', options?: {items: ItemSource}): CompiledContainer | CompiledStandaloneContainer {
    if (!(page instanceof ContainerPage))
        throw new Error(`${page?.id ?? target}：原生拖拽需要原始 ContainerPage 和 Slot/SlotGrid，请勿传入普通页面或 renderFormSlots 的布局副本`)
    if (host === 'form') throw new Error(`${page.id}：点选表单请使用 defineUI 和 page.renderFormSlots()（旧名 renderSlots）组合 ItemCell，物品转移由项目处理`)
    if (host !== 'block' && host !== 'standalone') throw new Error('未知的容器宿主')
    if (options !== undefined && (!options?.items || Object.keys(options).some(k => k !== 'items')))
        throw new Error('原生容器只接受 items 映射，无需传入表单选项')
    const standalone = host === 'standalone'
    if (standalone && target === 'bedrock') {
        throw new Error("国际版正式版不支持独立原生容器。需要方块容器时请显式使用 compileContainer(page, 'bedrock', 'block')。普通表单请用 defineUI。")
    }
    if (target !== 'netease' && target !== 'bedrock') throw new Error('未知的容器平台')
    const {id, title, slotCount} = page
    if (!/^[a-z][a-z0-9_]*$/.test(id)) throw new Error('容器 id 请用小写英文、数字和下划线，以字母开头')
    if (!title.trim() || /^[#$]/.test(title)) throw new Error('请提供可见的容器标题')
    const netease = target === 'netease'
    const max = netease ? 108 : 54
    if (!Number.isInteger(slotCount) || slotCount < 1 || slotCount > max)
        throw new Error(target + ' 容器工作区容量应为 1–' + max)
    const hopper = page.hopper
    if (hopper !== undefined && (!netease || standalone))
        throw new Error(`${target}/${host} ${id}.hopper：漏斗权限仅适用于网易方块容器。请单独给网易方块设置规则，当前目标无法执行该规则`)
    const ns = (standalone ? 'cui_ui_container_' : 'cui_container_') + id
    const collection = standalone ? 'netease_ui_container' : netease ? 'netease_container' : 'container_items'
    // 原生目标每格都有独立的集合上下文，分组不改变槽号。
    const skins = new Map<string, string>()
    const backgrounds: [string, RNode][] = []
    function render(pocket: boolean): RenderSlot {
        return (index, side, background) => {
            const props: Json = {collection_index: index, $item_collection_name: collection}
            if (pocket || side !== cell) {
                const icon = pocket ? '86%' : Math.max(1, side - 2)
                props.$cell_image_size = ['100%', '100%']
                props.$item_renderer_panel_size = ['100%', '100%']
                props.$item_renderer_size = [icon, icon]
            }
            if (background) {
                if (!skins.has(background.path)) {
                    const name = 'skin_' + skins.size
                    skins.set(background.path, ns + '.' + name)
                    const image = new Image(background).setSize(Size.full()).setKeepRatio(false).setLayer(1)
                    backgrounds.push([name, snapshotRoot(image, name)])
                }
                props.$background_images = skins.get(background.path)
            }
            return slotStack(collection, new Raw(props, pocket ? 'common.pocket_ui_container_item' : 'common.container_item')
                .setName('item').setSize(side, side))
        }
    }
    const body = renderBody(page.layoutFor('classic'), slotCount, render(false), ns + '_classic')
    const [width, height] = dimensions(body)
    const inner = Math.max(162, width)
    body.setAnchor(Anchor.TOP_LEFT).setOffset(7 + (inner - width) / 2, 20)
    const touch = renderBody(page.layoutFor('pocket'), slotCount, render(true), ns + '_pocket')
        .setAnchor(Anchor.TOP_CENTER).setOffset(0, 0)
    const [pw, ph] = dimensions(touch)
    const overlays: Json = {}
    const scaled = nativeBody(touch, 'pocket_body', id, ns, collection, overlays)
    scalePocket(scaled, pw, ph)
    const items = options?.items
    const {json, issues} = compileSnapshots(ns, [
        ['body', nativeBody(body, 'body', id, ns, collection, overlays)], ['pocket_body', scaled], ...backgrounds,
    ], {resolveItem(name, builtin) {
        const value = (typeof items === 'function' ? items(name) : items?.[name]) ?? builtin
        if (typeof value === 'number') return checkIdAux(value)
        if (typeof value === 'string' && value.trim()) return value
        throw new Error('容器中的 ' + name + ' 需要贴图路径或完整 idAux，方块材质请用 CuiApp.compileContainer')
    }})
    Object.assign(json, overlays)
    if (height + 116 > 240) issues.push({
        rule: 'container-height', level: 'warning', path: ns,
        message: '桌面容器总高度为 ' + (height + 116) + '，请在目标 GUI 缩放下核对上下边缘',
    })
    json.desktop = desktop(ns, title, inner, height)
    json.pocket = pocket(ns, title, pw, ph)
    const files: Record<string, Json> = {['ui/' + ns + '.json']: json}
    const textures: Record<string, Uint8Array> = {}
    if (JSON.stringify(json).includes(SOLID_TEXTURE)) textures[SOLID_TEXTURE + '.png'] = solidPng()
    const profiles = [
        {requires: '$desktop_screen', $screen_content: ns + '.desktop',
            $screen_bg_content: 'common.screen_background', $screen_background_alpha: 0.4},
        {requires: '$pocket_screen', $screen_content: ns + '.pocket'},
    ]
    if (netease) {
        json['screen@common.inventory_screen_common'] = {close_on_player_hurt: true, variables: profiles}
        if (standalone) return {files, textures, issues, screenName: ns + '.screen', slotCount}
        return {files, textures, issues, server: blockSlotScript(target, slotCount), block: {
            description: {base_block: 'netease_container'},
            components: {'netease:block_container': {
                container_size: slotCount, screen_name: ns + '.screen', custom_description: title,
                ...(hopper === undefined ? {} : {hopper}),
            }},
        }}
    }

    // 标题键同时用于原生网格的译文和可选画布的匹配。相同容量不能共用匹配条件。
    const key = 'cui.container.' + id
    if (key.length > 256) throw new Error('国际版容器标题键过长')
    const result = {files, textures, issues, server: blockSlotScript(target, slotCount), block: {
        description: {},
        components: {'minecraft:block_entity': {
            container: {slot_count: slotCount, title: key, show_ui_on_interaction: true},
        }},
    }}
    return {...result, files: mergeContainerFiles(result)}
}

const screenPath = 'ui/data_driven_container_screen.json'

// 与表单同一张 2×2 纯白 PNG。容器入口也可在浏览器中调用，不引入 Node 的 zlib。
function solidPng() {
    return Uint8Array.of(
        137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82,0,0,0,2,0,0,0,2,8,6,0,0,0,114,182,13,36,
        0,0,0,14,73,68,65,84,120,156,99,248,15,5,12,48,6,0,143,130,15,241,60,165,86,81,0,0,0,0,73,69,78,68,174,66,96,130,
    )
}

/** 同一资源包有多个容器时统一生成国际版入口，避免后写入的页面覆盖前面的匹配规则。 */
export function mergeContainerFiles(...containers: (CompiledContainer | CompiledStandaloneContainer)[]): CompiledContainer['files'] {
    const files: CompiledContainer['files'] = {}
    const groups = new Map<number, string[]>()
    for (const container of containers) {
        for (const [path, file] of Object.entries(container.files)) {
            if (path === screenPath) continue
            if (path in files) throw new Error('容器页面重复注册 ' + path)
            files[path] = file
        }
        if (!('block' in container)) continue
        const host = container.block.components['minecraft:block_entity']?.container
        if (!host) continue
        const id = host.title.slice('cui.container.'.length)
        if (host.title !== 'cui.container.' + id || !/^[a-z][a-z0-9_]*$/.test(id) ||
            !container.files['ui/cui_container_' + id + '.json'] || !Number.isInteger(host.slot_count))
            throw new Error('请在修改方块配置前合并容器文件')
        const ids = groups.get(host.slot_count) ?? []
        ids.push(id)
        groups.set(host.slot_count, ids)
    }
    if (!groups.size) return files

    // 26.71 的 requires 能判断容量，标题要在控件实例化后通过属性绑定读取。
    const screen: Json = {namespace: 'data_driven_container'}
    const routes: Json[] = []
    for (const [size, ids] of groups) {
        const matches = ids.map(id => "(#cui_title = 'cui.container." + id + "')")
        const anyMatch = matches.reduce((a, b) => '(' + a + ' or ' + b + ')')
        for (const layout of ['desktop', 'pocket']) {
            const name = 'cui_' + layout + '_' + size
            routes.push({requires: `($${layout}_screen and ($container_size = ${size}))`,
                $screen_content: 'data_driven_container.' + name})
            screen[name] = {type: 'panel', controls: [
                use('vanilla@data_driven_container.' + layout + '_panel',
                    titleBinding('(not ' + anyMatch + ')', true)),
                ...ids.map((id, index) => use('custom_' + id + '@cui_container_' + id + '.' + layout,
                    titleBinding(matches[index], false))),
            ]}
        }
    }
    screen.screen = {modifications: ['insert_front', 'insert_back'].map(operation =>
        ({array_name: 'variables', operation, value: routes}))}
    files[screenPath] = screen
    return files
}

function titleBinding(expression: string, visible: boolean) {
    return {
        visible, property_bag: {'#cui_title': '$container_title'},
        bindings: [{binding_type: 'view', source_property_name: expression, target_property_name: '#visible'}],
    }
}
