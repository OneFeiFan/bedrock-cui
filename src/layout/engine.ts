/**
 * 排版引擎：按 JSON UI 的规则算出每个控件的位置与尺寸（纯函数；预览与单测共用）。
 *
 *   位置   = 父矩形上的 anchor_from 点 + offset − 自身的 anchor_to 点（缺省都是 center）
 *   尺寸   = 见 units.ts（default / % / %c / %cm / %x / %y / fill / 混合表达式）
 *   stack  = 沿排列方向依次摆放，交叉方向按锚点；visible=false 的子控件不占位置；fill 平分剩余空间；
 *            %c 在两个方向上都是子控件之和（真机），贴合最宽的子控件用 %cm
 *   grid   = 格子 = 网格尺寸 / 行列数；子控件按 gridPos（缺省按序号行优先）落格，在格子里按锚点
 *   layer  = 相对父控件累加；同层按文档顺序
 *   clip   = clips_children：子孙裁剪到本控件矩形
 *   image  = keep_ratio 缺省 true：按贴图宽高比缩到矩形内并居中（九宫格贴图例外，直接拉伸）
 *   label  = default 尺寸取文字尺寸；宽度确定、高度 default 时按宽度折行
 */
import { sampleAnims, type Anim } from '../core/anim.js'
import { asBool, evalExpr, isExpr, type EvalEnv, type Expr, type Source, type Value } from '../core/expr.js'
import type { Anchor, DragDirection, RNode, Size } from '../core/node.js'
import { SOLID_TEXTURE, Texture } from '../core/values.js'
import { LINE_HEIGHT, measureText } from '../font/metrics.js'
import { evalOffset, evalTerms, parseSize, usesChildren, usesSelf, type SizeSpec } from './units.js'

export interface Rect { x: number, y: number, w: number, h: number }

export interface TextureInfo {
    /** 贴图像素尺寸（keep_ratio 要用；不知道时按拉伸画） */
    size?: [number, number]
    /** 九宫格边宽（贴图 .json 的 nineslice_size，单位是 base_size 的格） */
    nineslice?: number | [number, number, number, number]
    /**
     * 逻辑尺寸（贴图 .json 的 base_size）。高清贴图的像素数是它的整数倍：原版 cell_image.png 是 10×10、base_size [5,5]，
     * nineslice_size 1 = 贴图上 2 个像素、界面上 1 个像素。缺省 = size。
     */
    baseSize?: [number, number]
}

/** 九宫格四边 [左, 上, 右, 下] */
export type Edges = [number, number, number, number]
const edges = (n: number | Edges): Edges => (Array.isArray(n) ? n : [n, n, n, n])

/** 求值作用域：所在的集合项（FormButton 里读 #form_button_text 用） */
export interface Scope { collection?: { name: string, index: number } }

export interface LayoutEnv {
    viewport: [number, number]
    /** 动画开始后经过的秒数（预览播放动画；不给时控件保持初始状态） */
    time?: () => number
    textures?: (path: string) => TextureInfo | undefined
    /** 滚动区域的滚动量（预览里接鼠标滚轮） */
    scrollOffset?: (path: string) => number
    /** 原生拖动控件独立于 offset 的累计位移（预览中的客户端状态）。 */
    dragOffset?: (path: string) => [number, number]
    /** 读数据来源（预览里接信号；单测里给固定值） */
    data?: (name: string, source: Source, scope: Scope) => Value
    /** 按钮 / 开关当前的鼠标状态（预览里由鼠标决定） */
    buttonState?: (path: string) => 'default' | 'hover' | 'pressed'
    /** 开关是否选中（预览里由开关组状态决定） */
    toggleChecked?: (n: RNode) => boolean
    /** 忽略动态的 visible（lint 用：所有页面都排出来检查） */
    forceVisible?: boolean
    /** @internal Pocket 换算要量出开关的所有状态，包括未选中和悬停。 */
    allStates?: boolean
    translate?: (key: string) => string
}

export interface Box {
    node: RNode
    rect: Rect
    z: number
    order: number
    clip?: Rect
    /** 按钮 / 开关状态子树里的控件（状态名） */
    state?: string
    /** 滚动区域：视口高、内容高、当前滚动量 */
    scroll?: { view: number, content: number, offset: number }
    /** 拖动区域：已按方向和 contained 归一化的累计位移。 */
    drag?: { direction: DragDirection, offset: [number, number], max?: [number, number] }
    /** 能否交互（按钮 / 开关；禁用的不参与鼠标判定） */
    enabled?: boolean
    scope: Scope
    /** 物品渲染器实际读取的 idAux */
    itemIdAux?: number
    // image
    texture?: string
    /** 非九宫格图集上的取样区域，单位为贴图像素。 */
    uv?: Rect
    /** 实际画出贴图的矩形（keep_ratio 之后） */
    draw?: Rect
    /** 九宫格边宽：界面像素（画到屏幕上的宽度） */
    nineslice?: Edges
    /** 九宫格切图位置：贴图像素（= 边宽 × 贴图尺寸 / base_size） */
    slice?: Edges
    clipRatio?: number
    // label
    lines?: string[]
    children: Box[]
}

const ANCHOR_POINT: Record<Anchor, [number, number]> = {
    top_left: [0, 0], top_middle: [0.5, 0], top_right: [1, 0],
    left_middle: [0, 0.5], center: [0.5, 0.5], right_middle: [1, 0.5],
    bottom_left: [0, 1], bottom_middle: [0.5, 1], bottom_right: [1, 1],
}

class Engine {
    private order = 0
    constructor(private readonly env: LayoutEnv) { }

    private evalEnv(scope: Scope): EvalEnv {
        return {
            ref: (name, source) => this.env.data?.(name, source, scope) ?? '',
            variable: () => undefined,
        }
    }

    value<T extends Value>(v: T | Expr | undefined, scope: Scope, fallback: T): T {
        if (v === undefined) return fallback
        return (isExpr(v) ? evalExpr(v, this.evalEnv(scope)) : v) as T
    }

    visible(n: RNode, scope: Scope): boolean {
        const v = n.props.visible
        if (v === undefined) return true
        if (this.env.forceVisible && isExpr(v)) return true
        return isExpr(v) ? asBool(evalExpr(v, this.evalEnv(scope))) : Boolean(v)
    }

    childScope(n: RNode, scope: Scope): Scope {
        return n.type === 'collection_item' ? { ...scope, collection: { name: n.props.collection, index: n.props.index } } : scope
    }

    labelText(n: RNode, scope: Scope): string {
        const t = String(this.value(n.props.text, scope, ''))
        return n.props.localize && this.env.translate ? this.env.translate(t) : t
    }

    /** 当前显示的状态名（按钮：default / hover / pressed；开关：unchecked / checked / *_hover，悬停态没内容时用普通态） */
    slotName(n: RNode, scope: Scope): string | undefined {
        if (!n.slots) return undefined
        const mouse = this.env.buttonState?.(n.path) ?? 'default'
        if (n.type === 'button') return mouse === 'default' || n.slots[mouse]?.length ? mouse : 'default'
        if (n.type === 'toggle') {
            if (!this.enabled(n, scope)) return n.props.lockedVisible === false ? '__locked_empty' : (this.env.toggleChecked?.(n) ? 'checked' : 'unchecked')
            const base = this.env.toggleChecked?.(n) ? 'checked' : 'unchecked'
            return mouse !== 'default' && n.slots[`${base}_hover`]?.length ? `${base}_hover` : base
        }
        return undefined
    }

    /** 能否交互（按钮 / 开关） */
    enabled(n: RNode, scope: Scope): boolean {
        const v = n.props.enabled
        if (v === undefined) return true
        return isExpr(v) ? asBool(evalExpr(v, this.evalEnv(scope))) : Boolean(v)
    }

    /** 子控件（含按钮 / 开关当前状态的子树） */
    kids(n: RNode, scope: Scope): RNode[] {
        if (this.env.allStates && n.slots) return [...Object.values(n.slots).flat(), ...n.children]
        const st = this.slotName(n, scope)
        return st ? [...(n.slots![st] ?? []), ...n.children] : n.children
    }

    /** 自身尺寸（需要时会量子控件） */
    size(n: RNode, pw: number, ph: number, scope: Scope, inStack?: 'vertical' | 'horizontal'): [number, number] {
        const sw = parseSize(n.props.size?.[0]), sh = parseSize(n.props.size?.[1])
        const fill = (s: SizeSpec) => (s.kind === 'fill' ? { kind: 'expr', terms: [{ unit: '%', value: 100 }] } as SizeSpec : s)
        let w = 0, h = 0
        // label 的 default：文字尺寸（宽度确定时按宽度折行）
        if (n.type === 'label') {
            const scale = n.props.fontScale ?? 1
            const text = this.labelText(n, scope)
            const fixedW = sw.kind === 'default' ? undefined : this.axis(fill(sw), pw, 0, 0, 0, 0)
            const m = measureText(text, scale, fixedW ?? Infinity)
            w = fixedW ?? m.width
            // 行距（line_padding，真机 1.20.0）：每一行都多占 n（文字在行里居中：上下各 n/2），控件高 = 行数 × (10 + n)
            const gap = (n.props.lineSpacing ?? 0) * m.lines.length
            h = sh.kind === 'default' ? m.height + gap : this.axis(fill(sh), ph, 0, 0, w, 0)
            return this.clamp(n, w, h, pw, ph)
        }
        const def = { kind: 'expr', terms: [{ unit: '%', value: 100 }] } as SizeSpec
        const SW = sw.kind === 'default' ? def : fill(sw), SH = sh.kind === 'default' ? def : fill(sh)
        // 先算不依赖子控件的部分（%x / %y 依赖另一轴：先算没有依赖的那一轴）
        const needKids = usesChildren(SW) || usesChildren(SH)
        const first = (cw = 0, ch = 0, cmw = 0, cmh = 0) => {
            if (usesSelf(SW, '%y') && !usesSelf(SH, '%x')) {
                h = this.axis(SH, ph, ch, cmh, 0, 0)
                w = this.axis(SW, pw, cw, cmw, 0, h)
            } else {
                w = this.axis(SW, pw, cw, cmw, 0, 0)
                h = this.axis(SH, ph, ch, cmh, w, 0)
            }
        }
        first()
        if (needKids) {
            const [cw, ch, cmw, cmh] = this.extent(n, w, h, scope)
            first(cw, ch, cmw, cmh)
        }
        void inStack
        return this.clamp(n, Math.max(0, w), Math.max(0, h), pw, ph)
    }

    /** 最小 / 最大尺寸（min_size / max_size，相对父控件） */
    clamp(n: RNode, w: number, h: number, pw: number, ph: number): [number, number] {
        const lim = (v: number, i: 0 | 1, parent: number) => {
            const mn = n.props.minSize?.[i], mx = n.props.maxSize?.[i]
            const val = (x: unknown) => this.axis(parseSize(x as Size) as SizeSpec, parent, 0, 0, 0, 0)
            if (mn !== undefined) v = Math.max(v, val(mn))
            if (mx !== undefined) v = Math.min(v, val(mx))
            return v
        }
        return [lim(w, 0, pw), lim(h, 1, ph)]
    }

    private axis(s: SizeSpec, parent: number, children: number, childrenMax: number, selfX: number, selfY: number): number {
        if (s.kind !== 'expr') return parent
        return evalTerms(s.terms, { parent, children, childrenMax, sibling: parent, selfX, selfY })
    }

    /** 子控件的范围：[总宽, 总高, 最大宽, 最大高]（stack 沿方向求和） */
    private extent(n: RNode, w: number, h: number, scope: Scope): [number, number, number, number] {
        const s = this.childScope(n, scope)
        const kids = this.kids(n, scope).filter((c) => this.visible(c, s))
        const sizes = kids.map((c) => this.size(c, w, h, s))
        const maxW = Math.max(0, ...sizes.map((z) => z[0])), maxH = Math.max(0, ...sizes.map((z) => z[1]))
        if (n.type === 'stack') {
            // 真机（2026-11，提示框过宽）：stack 的 %c 在**两个方向上都是子控件之和**——交叉方向也求和；
            // 要贴合最宽 / 最高的子控件请用 %cm
            const sumW = sizes.reduce((a, z) => a + z[0], 0), sumH = sizes.reduce((a, z) => a + z[1], 0)
            return [sumW, sumH, maxW, maxH]
        }
        return [maxW, maxH, maxW, maxH]
    }

    /** 在父矩形里定位一个控件并排它的子控件 */
    place(n: RNode, parent: Rect, scope: Scope, z: number, clip: Rect | undefined, size?: [number, number]): Box | undefined {
        if (!this.visible(n, scope)) return undefined
        // 动画：尺寸与位置在这里取当前值，透明度、颜色、裁剪比例在 finish() 中
        const anim = this.env.time && n.props.anims ? sampleAnims(n.props.anims as (Anim | string)[], this.env.time()) : undefined
        if (anim?.size) size = anim.size
        if (anim?.offset) n = { ...n, props: { ...n.props, offset: anim.offset, offsetX: undefined } }
        const [w, h] = size ?? this.size(n, parent.w, parent.h, scope)
        const from = ANCHOR_POINT[(n.props.anchorFrom ?? n.props.anchor ?? 'center') as Anchor]
        const to = ANCHOR_POINT[(n.props.anchorTo ?? n.props.anchor ?? 'center') as Anchor]
        // 位置绑定的单位是自身的宽（高）（真机）：值乘以自身尺寸
        const ox = n.props.offsetX !== undefined ? Number(this.value(n.props.offsetX, scope, 0)) * w : evalOffset(n.props.offset?.[0], parent.w)
        const oy = n.props.offsetY !== undefined ? Number(this.value(n.props.offsetY, scope, 0)) * h : evalOffset(n.props.offset?.[1], parent.h)
        const rect = { x: parent.x + from[0] * parent.w + ox - to[0] * w, y: parent.y + from[1] * parent.h + oy - to[1] * h, w, h }
        return this.finish(n, rect, scope, z, clip, parent)
    }

    finish(n: RNode, rect: Rect, scope: Scope, z: number, clip: Rect | undefined, parent: Rect): Box {
        const anim = this.env.time && n.props.anims ? sampleAnims(n.props.anims as (Anim | string)[], this.env.time()) : undefined
        if (anim && (anim.alpha !== undefined || anim.color || anim.clipRatio !== undefined)) {
            const p: Record<string, unknown> = { ...n.props }
            if (anim.alpha !== undefined) p.alpha = anim.alpha
            if (anim.color) p.color = anim.color
            if (anim.clipRatio !== undefined) p.clipRatio = anim.clipRatio
            n = { ...n, props: p }
        }
        const myZ = z + (n.props.layer ?? 0)
        let drag: Box['drag']
        if (n.type === 'draggable') {
            const direction: DragDirection = n.props.dragDirection ?? 'both'
            const delta = this.env.dragOffset?.(n.path) ?? [0, 0]
            const finite = (v: number) => Number.isFinite(v) ? v : 0
            let dx = direction === 'both' || direction === 'horizontal' ? finite(delta[0]) : 0
            let dy = direction === 'both' || direction === 'vertical' ? finite(delta[1]) : 0
            const max: [number, number] | undefined = n.props.dragContained
                ? [Math.max(0, parent.w - rect.w), Math.max(0, parent.h - rect.h)] : undefined
            if (max) { dx = Math.min(max[0], Math.max(0, dx)); dy = Math.min(max[1], Math.max(0, dy)) }
            drag = { direction, offset: [dx, dy], ...(max ? { max } : {}) }
            rect = { ...rect, x: rect.x + dx, y: rect.y + dy }
        }
        const box: Box = { node: n, rect, z: myZ, order: this.order++, clip, scope, children: [] }
        if (drag) box.drag = drag
        if (n.type === 'button' || n.type === 'toggle' || n.type === 'draggable') box.enabled = this.enabled(n, scope)
        const childClip = n.props.clip || n.type === 'scroll' ? intersect(clip, rect) : clip
        const s = this.childScope(n, scope)
        if (n.type === 'item_renderer') box.itemIdAux = Number(this.value(n.props.itemIdAux, scope, 0))
        if (n.type === 'image') {
            const tex = String(this.value(n.props.texture, scope, ''))
            const info = this.env.textures?.(tex) ?? Texture.info(tex)
            box.texture = tex
            const nine = n.props.nineslice ?? info?.nineslice
            if (nine !== undefined) {
                const e = edges(nine)
                const size = info?.size, base = n.props.baseSize ?? info?.baseSize ?? size
                const kx = size && base ? size[0] / base[0] : 1, ky = size && base ? size[1] / base[1] : 1
                box.nineslice = e
                box.slice = [e[0] * kx, e[1] * ky, e[2] * kx, e[3] * ky]
            }
            box.draw = rect
            const keep = n.props.keepRatio ?? tex !== SOLID_TEXTURE     // 内置纯白贴图缺省拉伸铺满
            if (!box.nineslice && n.props.uvSize) {
                const [x, y] = n.props.uv ?? [0, 0]
                const [w, h] = n.props.uvSize
                if (w > 0 && h > 0) box.uv = {x, y, w, h}
            }
            if (keep && !box.nineslice && info?.size) {
                const [w, h] = box.uv ? [box.uv.w, box.uv.h] : info.size
                const k = Math.min(rect.w / w, rect.h / h)
                const dw = w * k, dh = h * k
                box.draw = { x: rect.x + (rect.w - dw) / 2, y: rect.y + (rect.h - dh) / 2, w: dw, h: dh }
            }
            if (n.props.clipRatio !== undefined) box.clipRatio = Number(this.value(n.props.clipRatio, scope, 0))
        }
        if (n.type === 'label') {
            const sw = parseSize(n.props.size?.[0])
            box.lines = measureText(this.labelText(n, scope), n.props.fontScale ?? 1, sw.kind === 'default' ? Infinity : rect.w).lines
        }
        // 子控件
        const kids = this.kids(n, scope)
        const stateOf = (c: RNode) => (n.slots && !n.children.includes(c) ? this.slotName(n, scope) : undefined)
        if (n.type === 'stack') {
            const vertical = (n.props.orientation ?? 'vertical') === 'vertical'
            const visibleKids = kids.filter((c) => this.visible(c, s))
            const sizes = visibleKids.map((c) => (parseSize(c.props.size?.[vertical ? 1 : 0]).kind === 'fill' ? undefined : this.size(c, rect.w, rect.h, s)))
            const used = sizes.reduce((a, z) => a + (z ? (vertical ? z[1] : z[0]) : 0), 0)
            const fills = sizes.filter((z) => !z).length
            const share = fills ? Math.max(0, (vertical ? rect.h : rect.w) - used) / fills : 0
            let cursor = 0
            visibleKids.forEach((c, i) => {
                let sz = sizes[i]
                if (!sz) {
                    const other = this.size(c, rect.w, rect.h, s)
                    // fill 平分到的份额也受 min / max 约束
                    sz = this.clamp(c, vertical ? other[0] : share, vertical ? share : other[1], rect.w, rect.h)
                }
                // 交叉方向按锚点，排列方向按游标
                // 交叉方向的锚点缺省 center（与其它控件一致）；排列方向由游标决定，锚点不起作用
                const from = ANCHOR_POINT[(c.props.anchorFrom ?? c.props.anchor ?? 'center') as Anchor]
                const to = ANCHOR_POINT[(c.props.anchorTo ?? c.props.anchor ?? 'center') as Anchor]
                const ox = evalOffset(c.props.offset?.[0], rect.w), oy = evalOffset(c.props.offset?.[1], rect.h)
                const r = vertical
                    ? { x: rect.x + from[0] * rect.w + ox - to[0] * sz[0], y: rect.y + cursor + oy, w: sz[0], h: sz[1] }
                    : { x: rect.x + cursor + ox, y: rect.y + from[1] * rect.h + oy - to[1] * sz[1], w: sz[0], h: sz[1] }
                cursor += vertical ? sz[1] : sz[0]
                const b = this.finish(c, r, s, myZ, childClip, rect)
                b.state = stateOf(c)
                box.children.push(b)
            })
            return box
        }
        if (n.type === 'grid') {
            const [cols, rows] = n.props.dims as [number, number]
            const cw = rect.w / cols, ch = rect.h / rows
            kids.forEach((c, i) => {
                const [col, row] = (c.props.gridPos as [number, number] | undefined) ?? [i % cols, Math.floor(i / cols)]
                const cell = { x: rect.x + col * cw, y: rect.y + row * ch, w: cw, h: ch }
                const b = this.place(c, cell, s, myZ, childClip)
                if (b) { b.state = stateOf(c); box.children.push(b) }
            })
            return box
        }
        if (n.type === 'scroll') {
            // 内容宽 = 区域宽 − 滚动条（8：边距 2 + 条 4 + 边距 2，原版缺省）；高度按内容；按滚动量上移
            const cw = Math.max(0, rect.w - SCROLLBAR)
            const content = kids.filter((c) => this.visible(c, s)).reduce((h, c) => Math.max(h, this.size(c, cw, rect.h, s)[1]), 0)
            const offset = Math.min(Math.max(0, this.env.scrollOffset?.(n.path) ?? 0), Math.max(0, content - rect.h))
            box.scroll = { view: rect.h, content, offset }
            const inner = { x: rect.x, y: rect.y - offset, w: cw, h: Math.max(rect.h, content) }
            for (const c of kids) {
                const b = this.place(c, inner, s, myZ, childClip)
                if (b) box.children.push(b)
            }
            return box
        }
        for (const c of kids) {
            const b = this.place(c, rect, s, myZ, childClip)
            if (b) { b.state = stateOf(c); box.children.push(b) }
        }
        return box
    }
}

/** 滚动条占的宽度（原版 scrolling_panel 缺省：左边距 2 + 条 4 + 右边距 2） */
export const SCROLLBAR = 8

export function intersect(a: Rect | undefined, b: Rect): Rect {
    if (!a) return b
    const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y)
    return { x, y, w: Math.max(0, Math.min(a.x + a.w, b.x + b.w) - x), h: Math.max(0, Math.min(a.y + a.h, b.y + b.h) - y) }
}

/** 排版：根控件放在视口里 */
export function layout(roots: RNode[], env: LayoutEnv): Box[] {
    const e = new Engine(env)
    const vp = { x: 0, y: 0, w: env.viewport[0], h: env.viewport[1] }
    return roots.map((r) => e.place(r, vp, {}, 0, undefined)).filter((b): b is Box => !!b)
}

/**
 * 按绘制顺序展平——游戏的规则（真机 1.3.0 / 1.4.0 / 1.22.0 的叠放实验一起推出来的）：
 *   · 先按层级（相对父控件累加的 layer）；
 *   · **同一层里按「材质」分批画**：所有文字是一批，每种贴图各是一批；**各批的先后 = 这一批在控件树里（文档顺序、深度优先）第一次出现的先后**；
 *   · 同一批里按文档顺序。
 * 所以同层的底板与文字谁在上，看这一层里是文字先出现还是这种贴图先出现——与这一行自己的书写顺序无关
 * （1.22.0：0 层先出现紫色底板 → 0 层的字都在上面；1 层先出现标题文字 → 1 层的紫色底板盖住 1 层的字）。
 */
export function drawOrder(boxes: Box[]): Box[] {
    const out: Box[] = []
    const visit = (b: Box) => { out.push(b); b.children.forEach(visit) }
    boxes.forEach(visit)
    const first = new Map<string, number>()
    out.forEach((b, i) => { const k = batchKey(b); if (k && !first.has(`${b.z}|${k}`)) first.set(`${b.z}|${k}`, i) })
    const batch = (b: Box) => { const k = batchKey(b); return k ? first.get(`${b.z}|${k}`)! : -1 }
    return out.sort((a, b) => a.z - b.z || batch(a) - batch(b) || a.order - b.order)
}

/** 绘制批次：文字一批；图片按贴图分批；其它控件不画东西 */
export function batchKey(b: Box): string | undefined {
    if (b.node.type === 'label') return 'text'
    if (b.node.type === 'item_renderer') return 'item_renderer'
    if (b.node.type === 'image') return `image:${b.texture ?? ''}`
    return undefined
}

/** 找一个路径的控件（测试用） */
export function findBox(boxes: Box[], pathOrName: string): Box | undefined {
    for (const b of drawOrder(boxes)) if (b.node.path === pathOrName || b.node.path.endsWith(`/${pathOrName}`) || b.node.name === pathOrName) return b
    return undefined
}

export { LINE_HEIGHT }
