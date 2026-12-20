import { Element, Panel } from '../core/element.js'
import { DataRef, type PropRef } from '../core/expr.js'
import { Anchor } from '../core/values.js'

/** 按原顺序排列列表中的有值项。空位不占格子，点击回调仍使用源列表下标。 */
export class Flow extends Panel {
    constructor(items: readonly PropRef[], options: { columns: number, gap?: number, lineGap?: number },
        render: (item: PropRef, index: number) => Element) {
        super()
        const { columns, gap = 0, lineGap = gap } = options
        if (!Number.isInteger(columns) || columns < 1 || ![gap, lineGap].every(n => Number.isInteger(n) && n >= 0)) {
            throw new Error('Flow 需要正整数列数和非负整数间距')
        }
        if (!items.length || !(items[0] instanceof DataRef)) throw new Error('Flow 需要完整的页面列表')
        let width = 0, height = 0
        items.forEach((item, i) => {
            if (!(item instanceof DataRef) || item._list !== items[0]._list) throw new Error('Flow 需要同一个页面列表')
            const rank = item._flowIndex(i, items.length)
            const cell = render(item, i)
            const [w, h] = cell?.props.size ?? []
            if (!(cell instanceof Element) || ![w, h].every(n => Number.isInteger(n) && n > 0) ||
                (i && (w !== width || h !== height))) {
                throw new Error('Flow 第 ' + i + ' 项需要与其他项相同的正整数像素宽高')
            }
            width = w
            height = h
            // 国际版按自身宽高、网易按父宽高解释绑定偏移。两层均为 1 像素。
            const row = rank.div(columns)
            const column = rank.minus(row.times(columns))
            const position = new Panel().setSize(1, 1).setAnchor(Anchor.TOP_LEFT).setVisible(rank.gte(0))
                .setOffset(column.times(w + gap), row.times(h + lineGap))
            position.add(cell.setAnchor(Anchor.TOP_LEFT))
            this.add(new Panel().setRect(0, 0, 1, 1).add(position))
        })
        // 给后续数据预留足够空间，外部布局不会随列表增减而抖动。
        const cols = Math.min(columns, items.length), rows = Math.ceil(items.length / columns)
        this.setSize(cols * (width + gap) - gap, rows * (height + lineGap) - lineGap)
    }
}
