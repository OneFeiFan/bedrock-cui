import type { Element } from '../core/element.js'
import type { Size } from '../core/node.js'

type Cell = { x: number, y: number, w: number, h: number }
const positive = (n: number) => Number.isSafeInteger(n) && n > 0

export function checkDims(columns: number, rows?: number) {
    if (!positive(columns) || (rows !== undefined && !positive(rows))) throw new Error('网格列数和行数必须是正整数')
}

/** 先留出手动定位的格子，再按子控件的顺序放置其余项。只记录已用的矩形。 */
export function planGrid(children: Element[], columns: number, rows: number | undefined, path: string) {
    const used: Cell[] = []
    const cells: Cell[] = []
    let height = 1, nextX = 0, nextY = 0
    const overlap = (a: Cell) => used.find(b =>
        a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h)
    for (const manual of [true, false]) {
        children.forEach((child, i) => {
            const pos = child.gridPos
            if (!!pos !== manual) return
            const where = path + '/' + (child.name ?? i)
            const [w, h] = child.gridSpan ?? [1, 1]
            if (!positive(w) || !positive(h) || w > columns) throw new Error(where + '：跨格数量须为正整数，不能超出网格列数')
            const cell = { x: pos?.[0] ?? 0, y: pos?.[1] ?? 0, w, h }
            if (pos) {
                if (!pos.every(n => Number.isSafeInteger(n) && n >= 0) || cell.x + w > columns) throw new Error(where + '：网格位置越界')
                if (overlap(cell)) throw new Error(where + '：网格位置与其他控件重叠')
            } else {
                cell.x = nextX
                cell.y = nextY
                // 整行都放不下时，直接跳到挡住它的矩形中最先腾出空间的一行。
                let nextFree = cell.x ? cell.y + 1 : Infinity
                for (;;) {
                    if (cell.x + w > columns) {
                        cell.x = 0
                        cell.y = nextFree
                        nextFree = Infinity
                    }
                    const hit = overlap(cell)
                    if (!hit) break
                    cell.x = hit.x + hit.w
                    nextFree = Math.min(nextFree, hit.y + hit.h)
                }
                nextX = cell.x + w
                nextY = cell.y
            }
            if (!Number.isSafeInteger(cell.y + h)) throw new Error(where + '：网格行号超出范围')
            height = Math.max(height, cell.y + h)
            if (rows !== undefined && height > rows) throw new Error(where + '：网格行数不足')
            used.push(cell)
            cells[i] = cell
        })
    }
    return { cells, rows: rows ?? height }
}

// 每一格的步长 = (父尺寸 + 间距) / 格数。跨格时只扣掉末尾的一段间距。
export function track(count: number, total: number, gap: number, extent = false): Size {
    const pct = +(100 * count / total).toFixed(6)
    const px = +(gap * (count / total - (extent ? 1 : 0))).toFixed(6)
    if (pct === 0) return px
    return pct + '%' + (px === 0 ? '' : px > 0 ? ' + ' + px + 'px' : ' - ' + -px + 'px')
}
