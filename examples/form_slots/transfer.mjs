// 仅用于演示的服务端快照。接入真实库存时，业务端校验玩家、版本、槽号和堆叠规则。
export function tapSlot({ cells, selected }, index) {
    const valid = i => Number.isInteger(i) && i >= 0 && i < 3
    if (!valid(index)) return { hint: '该位置只读' }
    if (selected === index) return { selected: -1, hint: '已取消' }
    if (selected === -1) return cells[index]
        ? { selected: index, hint: '点空位放入，点原格取消' }
        : { hint: '空槽，请先选物品' }
    if (!valid(selected) || !cells[selected]) return { selected: -1, hint: '来源已变，请重选' }
    if (cells[index]) return { hint: '请选择空槽' }
    const next = cells.slice()
    next[index] = next[selected]
    next[selected] = null
    return { cells: next, selected: -1, hint: '已放入，可点选取回' }
}
