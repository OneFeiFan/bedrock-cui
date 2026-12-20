import type { Element } from '../core/element.js'
import { measureText } from '../font/metrics.js'

interface Line { children: Element[], width: number, height: number }

/** JSON UI 没有运行期换行的 stack_panel。只在构建时能确定尺寸时分行。 */
export function wrapRows(children: Element[], width: number, gap: number, path: string): Line[] {
    if (!Number.isFinite(width) || width <= 0) throw new Error(path + '：换行需要固定的像素宽度，扣除内边距后应大于 0')
    const lines: Line[] = []
    for (const child of children) {
        const p = child.props
        // 条件显示的控件仍参与分行，保留两端动作槽号，运行时只改变本行内的可见性。
        let [w, h] = p.size ?? []
        const auto = (n: unknown) => n === undefined || n === 'default'
        if (child.type === 'label' && typeof p.text === 'string' && !p.localize && (auto(w) || auto(h))) {
            const m = measureText(p.text, p.fontScale ?? 1, typeof w === 'number' ? w : Infinity)
            if (auto(w)) w = m.width
            if (auto(h)) h = m.height + (p.lineSpacing ?? 0) * m.lines.length
        }
        if (p.grow || !Number.isFinite(w) || !Number.isFinite(h) || w < 0 || h < 0) {
            throw new Error(path + '/' + (child.name ?? child.type) + '：换行项请用像素设置宽高，不能用 setGrow()。静态文字可自动测量')
        }
        for (const bounds of [p.minSize, p.maxSize]) {
            if (bounds && !bounds.every(Number.isFinite)) throw new Error(path + '：换行项的尺寸上下限请用像素设置')
        }
        if (p.minSize) { w = Math.max(w, p.minSize[0]); h = Math.max(h, p.minSize[1]) }
        if (p.maxSize) { w = Math.min(w, p.maxSize[0]); h = Math.min(h, p.maxSize[1]) }
        if (w > width) throw new Error(path + '/' + (child.name ?? child.type) + '：换行项宽度超过可用行宽 ' + width)
        let line = lines.at(-1)
        if (!line || line.width + gap + w > width) {
            line = { children: [], width: 0, height: 0 }
            lines.push(line)
        }
        line.width += (line.children.length ? gap : 0) + w
        line.height = Math.max(line.height, h)
        line.children.push(child)
    }
    return lines
}
