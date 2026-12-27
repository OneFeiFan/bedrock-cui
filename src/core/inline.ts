/**
 * 行内图标：写进 Text 的文字里（模板字符串），编译时换成图片或物品控件——16×16 的贴图画进 8×8（或 16×16）界面像素，
 * 清晰、颜色正确、与文字同高；折行、行高由 CUI 的行内排版负责。
 *
 *   const DIAMOND = InlineIcon.of(Textures.DIAMOND)          // 8×8，与文字同高
 *   const BIG = InlineIcon.of(Textures.DIAMOND, 16)          // 16×16，所在行自动加高
 *   new Text(`合成需要 ${DIAMOND}×2`, 110, BODY)
 *
 * 为什么不用字形（真机 1.17.0–1.19.0）：emoji 字形页按 1:1 画——16 高（比文字高一倍）或缩成 8×8（模糊）；文字字形页按一半画、
 * 清晰，但颜色错乱（文字页的字形当单色遮罩画）。字形只适合服务端运行期发来的文字（CUI 事先不知道内容，无法排版）。
 *
 * 在文字里的写法是一个「记号字符」（补充私用区 U+F0000 起，游戏永远看不到）：它的字距登记进字体度量，折行时当作一个固定宽度的单位。
 */
import { registerGlyphWidth } from '../font/metrics.js'
import { DataRef, type ItemBinding, type PropRef } from './expr.js'
import { Texture } from './values.js'
import { SlotItem } from './slotData.js'

export type InlineIconSize = 8 | 16
type InlineSource = Texture | string | number | ItemBinding | SlotItem

export class InlineIcon {
    private static readonly bySource = new Map<string, InlineIcon>()
    private static readonly byMarker = new Map<string, InlineIcon>()
    /** 写进文字里的记号字符 */
    readonly marker: string

    private constructor(
        /** 固定图标保留贴图、名称或编号，动态图标只保留绑定表达式。 */
        readonly source: InlineSource,
        /** 画出来的边长（界面像素）：8 = 与文字同高；16 = 所在行加高到 16 */
        readonly size: InlineIconSize,
        /** 图标后面的间距（与字符一样 1 像素） */
        readonly gap: number,
    ) {
        this.marker = String.fromCodePoint(0xf0000 + InlineIcon.byMarker.size)
        InlineIcon.byMarker.set(this.marker, this)
        registerGlyphWidth(this.marker, this.advance)
    }

    /** 贴图图标的原始材质。物品图标使用 source 中的标识符或编号。 */
    get texture(): Texture | undefined { return this.source instanceof Texture ? this.source : undefined }

    /** 将贴图放到文字里。也可以用 icon() 插入物品。 */
    static of(texture: Texture | string, size: InlineIconSize = 8, gap = 1): InlineIcon & { readonly texture: Texture } {
        return InlineIcon._from(Texture.from(texture), size, gap) as InlineIcon & { readonly texture: Texture }
    }

    /** @internal 重用同一记号，避免重复构建页面时继续分配私用区字符。 */
    static _from(source: InlineSource, size: InlineIconSize, gap: number): InlineIcon {
        if (size !== 8 && size !== 16) throw new Error('行内图标尺寸应为 8 或 16')
        if (!Number.isFinite(gap)) throw new Error('行内图标间距需要有限数字')
        const key = JSON.stringify([source instanceof Texture ? ['texture', source.path] : source, size, gap])
        const cached = InlineIcon.bySource.get(key)
        if (cached) return cached
        const entry = new InlineIcon(source, size, gap)
        InlineIcon.bySource.set(key, entry)
        return entry
    }

    /** 占的宽度（界面像素）= 边长 + 间距 */
    get advance(): number { return this.size + this.gap }
    toString(): string { return this.marker }

    /** 某个字符是不是行内图标的记号 */
    static lookup(ch: string): InlineIcon | undefined { return InlineIcon.byMarker.get(ch) }
    /** 文字里有没有行内图标 */
    static within(text: string): boolean { for (const ch of text) if (InlineIcon.byMarker.has(ch)) return true; return false }
}

/** 在 Text 中插入物品、贴图或随页面数据及原生槽位变化的图标。 */
export function icon(source: Texture | string | number | PropRef | SlotItem, size: InlineIconSize = 8, gap = 1): InlineIcon {
    if (source instanceof SlotItem) return InlineIcon._from(source, size, gap)
    if (source instanceof DataRef) return InlineIcon._from(source._itemBinding, size, gap)
    if (typeof source === 'number' || (typeof source === 'string' && source.includes(':'))) {
        return InlineIcon._from(source, size, gap)
    }
    return InlineIcon.of(source, size, gap)
}
