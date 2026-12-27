import { Label, Panel } from '../core/element.js'
import { PropRef, isExpr, type Expr } from '../core/expr.js'
import { Anchor, Texture } from '../core/values.js'
import { itemFields, type ItemSource } from '../core/item.js'
import type { FormButtonSpec } from '../core/serverPagesShared.js'
import { GLYPH_TOP, LINE_HEIGHT, textWidth, withMetricsProfile } from '../font/metrics.js'
import { ItemRenderer } from './itemRenderer.js'
import { layoutInline, Text } from './richtext.js'

export interface RichTextOptions {
    /** 文本区域宽度（像素） */
    width: number
    /** 最多显示几行，默认 1 */
    lines?: number
    /** 整段最多显示几个图标，默认 1 */
    icons?: number
    /** 行间额外的像素数 */
    lineGap?: number
}

export type RichLayout = Required<RichTextOptions>
export type RichPlan = RichLayout & { start: number, yStart?: number }

// 每行最多一段起始文字，每个图标最多再分出一段。每段分别传横坐标、纵坐标和内容。
export const richPieces = (p: RichLayout) => p.lines + 2 * p.icons
const height = (p: RichLayout) => p.lines * (p.icons ? 16 : LINE_HEIGHT) + (p.lines - 1) * p.lineGap
const tag = (i: number) => '@r' + i + '|'

/** 本地条件切换两段预排图文。国际版表单还可传入文字属性，在运行时重新排版。 */
export class RichText extends Panel {
    private readonly plan?: RichPlan
    private built = false

    constructor(content: PropRef | {when: Expr, then: string, else: string}, options: RichTextOptions) {
        super()
        const { width, lines = 1, icons = 1, lineGap = 0 } = options
        const p = { width, lines, icons, lineGap }
        const h = height(p)
        if (!Object.values(p).every(Number.isSafeInteger) || width < 1 || lines < 1 || icons < 0 || lineGap < 0 ||
            width * h > 1073741823 || (icons && width < 8)) {
            throw new Error('RichText 需要正整数宽度、行数和非负整数图标数、行间距，显示图标至少需要 8 像素宽')
        }
        this.setSize(width, h).setClip()
        if (content instanceof PropRef && content._bindRich) {
            this.plan = content._bindRich(p)
        } else if (content && typeof content === 'object' && 'when' in content && isExpr(content.when)) {
            const branch = (text: string, visible: Expr) => {
                const view = new Text(text, width).setLineGap(lineGap)
                if (view.lines.length > lines || view.lines.flat().filter(piece => 'icon' in piece).length > icons)
                    throw new Error('RichText 本地图文超出 lines 或 icons，请调整尺寸或上限')
                return view.setAnchor(Anchor.TOP_LEFT).setVisible(visible)
            }
            this.add(branch(content.then, content.when), branch(content.else, content.when.not()))
        } else throw new Error('RichText 需要国际版 defineUI 的文字属性，或本地条件 {when, then, else}')
    }

    protected override beforeFinalize() {
        if (!this.plan || this.built) return
        const { start, yStart, width, lines, icons } = this.plan
        if (yStart === undefined) throw new Error('RichText 需要在页面构建完成后展开')
        const h = height(this.plan)
        const point = () => new Panel().setAnchor(Anchor.TOP_LEFT).setSize(1, 1)
        // 各轴独立绑定，避免在 JSON UI 中对同一字符串反复做除法与取余。
        for (let i = 0; i < richPieces(this.plan); i++) {
            const index = start + 2 * i
            const x = new PropRef('x', index, tag(index)).number
            const y = new PropRef('y', yStart + i, tag(yStart + i)).number
            const value = new PropRef('content', index + 1, tag(index + 1))
            const place = point().setVisible(x.gte(0)).setOffset(x, 0)
            if (i < lines + icons) {
                place.add(point().setOffset(0, y).add(new Label(value).setLocalize(false).setRect(0, 0, width, LINE_HEIGHT)))
            } else {
                // 大图标的纵坐标加上区域高度。只在大图层做一次减法。
                const binding = { id: value.number, texture: value.icon }
                place.add(
                    point().setVisible(y.lt(h)).setOffset(0, y).add(ItemRenderer._bound(binding).setRect(0, 0, 8, 8)),
                    point().setVisible(y.gte(h)).setOffset(0, y.minus(h)).add(ItemRenderer._bound(binding).setRect(0, 0, 16, 16)),
                )
            }
            this.add(place)
        }
        this.built = true
    }
}

/** 只写入已经排好的段，不把模板里的私用区字符交给游戏。 */
export function writeRich(out: Record<number, FormButtonSpec>, p: RichPlan, content: string, items?: ItemSource) {
    // 沿用 Text 保守的字宽档案，防止在手机上文字盖住下一个图标。
    return withMetricsProfile('android', () => {
        const rows = layoutInline(content, p.width)
        // 已发布的旧清单把两个坐标合在一个位置槽中。
        const firstIcon = p.start + 2 * (p.lines + p.icons)
        const end = p.start + 2 * richPieces(p)
        function position(i: number, x: number, y: number) {
            if (p.yStart === undefined) out[i] = tag(i) + (p.width * y + Math.round(x))
            else {
                const row = p.yStart + (i - p.start) / 2
                out[i] = tag(i) + Math.round(x)
                out[row] = tag(row) + y
            }
            return i + 1
        }
        let text = p.start, image = firstIcon, top = 0, issue: string | undefined
        for (let i = p.start; i < end; i += 2) position(i, -1, 0)
        for (const row of rows.slice(0, p.lines)) {
            const tall = row.some(piece => 'icon' in piece && piece.icon.size === 16)
            const textY = top + (tall ? 4 - GLYPH_TOP : 0)
            let x = 0
            for (const piece of row) {
                if ('text' in piece) {
                    if (text >= firstIcon || x >= p.width) return '文字超出 RichText 的可用宽度'
                    const at = position(text, x, textY)
                    out[at] = tag(at) + piece.text
                    text += 2
                    x += textWidth(piece.text)
                    if (x > p.width) issue = '文字超出 RichText 的可用宽度'
                } else {
                    if (image >= end) return '图标超出 RichText 的 icons 上限'
                    const { source, size, advance } = piece.icon
                    if (x + size > p.width) return '图标超出 RichText 的可用宽度'
                    const y = size === 16 ? top + height(p) : textY + GLYPH_TOP
                    const fields = itemFields({ icon: source instanceof Texture ? source.path : source }, items)
                    if (fields.missing) issue = '找不到图标 ' + fields.missing + '，请检查 config.items'
                    const at = position(image, x, y)
                    out[at] = { text: tag(at) + fields.id, icon: fields.icon }
                    image += 2
                    x += advance
                }
            }
            top += (tall ? 16 : LINE_HEIGHT) + p.lineGap
        }
        return rows.length > p.lines ? '文字超出 RichText 的 lines 上限' : issue
    })
}
