import { Element, Panel, Stack } from '../core/element.js'
import { DataRef, isExpr, lit, type Expr, type PropRef } from '../core/expr.js'
import { Anchor } from '../core/values.js'

/** 按原顺序排列页面列表的有值项，或本地条件为真的项。点击回调仍使用源列表下标。 */
export class Flow<T extends Expr = PropRef> extends Panel {
    constructor(items: readonly T[], options: { columns: number, gap?: number, lineGap?: number },
        render: (item: T, index: number) => Element) {
        super()
        const { columns, gap = 0, lineGap = gap } = options
        if (!Number.isInteger(columns) || columns < 1 || ![gap, lineGap].every(n => Number.isInteger(n) && n >= 0)) {
            throw new Error('Flow 需要正整数列数和非负整数间距')
        }
        if (!Array.isArray(items) || !items.length || items.some(item => !isExpr(item)))
            throw new Error('Flow 需要完整的页面列表或本地显示条件数组')
        const first = items[0]
        const data = first instanceof DataRef
        // 单行、单列直接让原版堆叠布局收起隐藏项，无需为每一项计算前面有几个可见项。
        const vertical = columns === 1
        const line = !data && (vertical || items.length <= columns)
            ? new Stack(vertical ? 'vertical' : 'horizontal').setAnchor(Anchor.TOP_LEFT) : undefined
        let count = lit(0)
        let width = 0, height = 0
        items.forEach((item, i) => {
            if (item instanceof DataRef ? !(first instanceof DataRef) || item._list !== first._list : data)
                throw new Error('Flow 需要同一个页面列表，不能混入本地条件')
            const cell = render(item, i)
            const [w, h] = cell?.props.size ?? []
            if (!(cell instanceof Element) || ![w, h].every(n => Number.isInteger(n) && n > 0) ||
                (i && (w !== width || h !== height))) {
                throw new Error('Flow 第 ' + i + ' 项需要与其他项相同的正整数像素宽高')
            }
            width = w
            height = h
            if (line) {
                line.add(new Panel().setSize(vertical ? w : w + gap, vertical ? h + lineGap : h)
                    .setVisible(item).add(cell.setAnchor(Anchor.TOP_LEFT)))
                return
            }
            const { column, row } = item instanceof DataRef ? item._flowPosition(i, items.length, columns)
                : {column: count.mod(columns), row: count.div(columns)}
            if (!data) count = count.plus(item.times(1))
            // 国际版分别读取行、列，避免客户端在同一表达式中重复解析序号。
            // 网易的动态偏移按父尺寸计算，两个方向都保留 1 像素的参照。
            const x = new Panel().setSize(1, 1).setAnchor(Anchor.TOP_LEFT).setOffset(column.times(w + gap), 0)
            const y = new Panel().setSize(1, 1).setAnchor(Anchor.TOP_LEFT).setVisible(data ? row.gte(0) : item).setOffset(0, row.times(h + lineGap))
            this.add(new Panel().setRect(0, 0, 1, 1).add(x.add(y.add(cell.setAnchor(Anchor.TOP_LEFT)))))
        })
        // 给后续数据预留足够空间，外部布局不会随列表增减而抖动。
        const cols = Math.min(columns, items.length), rows = Math.ceil(items.length / columns)
        if (line) this.add(line.setSize(vertical ? width : cols * (width + gap), vertical ? rows * (height + lineGap) : height))
        this.setSize(cols * (width + gap) - gap, rows * (height + lineGap) - lineGap)
    }
}
