import { Label, Panel } from '../core/element.js'
import { PropRef } from '../core/expr.js'
import { Anchor, Texture } from '../core/values.js'
import { itemFields, type ItemSource } from '../core/item.js'
import type { FormButtonSpec } from '../core/serverPagesShared.js'
import { GLYPH_TOP, LINE_HEIGHT, textWidth, withMetricsProfile } from '../font/metrics.js'
import { ItemRenderer } from './itemRenderer.js'
import { layoutInline } from './richtext.js'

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
export type RichPlan = RichLayout & { start: number }

// 每行最多一段起始文字，每个图标最多再分出一段。每段用两个按钮分别传位置和内容。
export const richSlots = (p: RichLayout) => 2 * (p.lines + 2 * p.icons)
const height = (p: RichLayout) => p.lines * (p.icons ? 16 : LINE_HEIGHT) + (p.lines - 1) * p.lineGap
const tag = (i: number) => '@r' + i + '|'

/** 国际版表单中的运行时图文。文字、样式和 icon() 的位置随数据重新排版。 */
export class RichText extends Panel {
    constructor(content: PropRef, options: RichTextOptions) {
        super()
        if (!(content instanceof PropRef) || !content._bindRich) {
            throw new Error('RichText 需要国际版 defineUI 的文字属性。跨端固定句式请用 Text 和 icon(属性)')
        }
        const { width, lines = 1, icons = 1, lineGap = 0 } = options
        const p = { width, lines, icons, lineGap }
        const h = height(p)
        if (!Object.values(p).every(Number.isSafeInteger) || width < 1 || lines < 1 || icons < 0 || lineGap < 0 ||
            width * h > 1073741823 || (icons && width < 8)) {
            throw new Error('RichText 需要正整数宽度、行数和非负整数图标数、行间距，显示图标至少需要 8 像素宽')
        }
        const start = content._bindRich(p)
        this.setSize(width, h).setClip()
        // 用同一位置值传两个坐标，避免一个 JSON UI 控件读取两个表单项。
        for (let i = 0; i < richSlots(p); i += 2) {
            const index = start + i
            const pos = new PropRef('position', index, tag(index)).number
            const value = new PropRef('content', index + 1, tag(index + 1))
            const y = pos.div(width)
            const place = new Panel().setAnchor(Anchor.TOP_LEFT).setSize(1, 1)
                .setVisible(pos.gte(0)).setOffset(pos.minus(y.times(width)), y.minus(y.div(h).times(h)))
            if (i < 2 * (lines + icons)) {
                place.add(new Label(value).setLocalize(false).setRect(0, 0, width, LINE_HEIGHT))
            } else {
                const binding = { id: value.number, texture: value.icon }
                place.add(
                    ItemRenderer._bound(binding).setRect(0, 0, 8, 8).setVisible(pos.lt(width * h)),
                    ItemRenderer._bound(binding).setRect(0, 0, 16, 16).setVisible(pos.gte(width * h)),
                )
            }
            this.add(place)
        }
    }
}

/** 只写入已经排好的段，不把模板里的私用区字符交给游戏。 */
export function writeRich(out: Record<number, FormButtonSpec>, p: RichPlan, content: string, items?: ItemSource) {
    // 沿用 Text 保守的字宽档案，防止在手机上文字盖住下一个图标。
    return withMetricsProfile('android', () => {
        const rows = layoutInline(content, p.width)
        const firstIcon = p.start + 2 * (p.lines + p.icons)
        const end = p.start + richSlots(p)
        let text = p.start, image = firstIcon, top = 0, issue: string | undefined
        for (let i = p.start; i < end; i += 2) out[i] = tag(i) + '-1'
        for (const row of rows.slice(0, p.lines)) {
            const tall = row.some(piece => 'icon' in piece && piece.icon.size === 16)
            const textY = top + (tall ? 4 - GLYPH_TOP : 0)
            let x = 0
            for (const piece of row) {
                if ('text' in piece) {
                    if (text >= firstIcon || x >= p.width) return '文字超出 RichText 的可用宽度'
                    out[text] = tag(text) + (p.width * textY + Math.round(x))
                    out[text + 1] = tag(text + 1) + piece.text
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
                    out[image] = tag(image) + (p.width * y + Math.round(x))
                    out[image + 1] = { text: tag(image + 1) + fields.id, icon: fields.icon }
                    image += 2
                    x += advance
                }
            }
            top += (tall ? 16 : LINE_HEIGHT) + p.lineGap
        }
        return rows.length > p.lines ? '文字超出 RichText 的 lines 上限' : issue
    })
}
