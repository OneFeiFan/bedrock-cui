import type { ScreenManifest, PropSlot } from './screen.js'
import type { FormButtonSpec } from './serverPagesShared.js'

// 已核对过的原版值。其他标识符交给当前编译目标解析。
export const blocks = {
    'minecraft:crafting_table': 3801088,
    'minecraft:chest': 3538944,
    'minecraft:furnace': 3997696,
    'minecraft:stonecutter_block': -12910592,
    'minecraft:grass_block': 131072,
} as const

export type ItemCatalog = Record<string, string | number>
export type ItemSource = ItemCatalog | ((name: string) => string | number | undefined)

const isIdAux = (value: unknown): value is number =>
    typeof value === 'number' && Number.isInteger(value) && value >= -2147483648 && value <= 2147483647

/** 静态声明遇到非法编号立即报错。运行时缺失图标则清空旧图并向脚本报告。 */
export function checkIdAux(value: number): number {
    if (!isIdAux(value)) throw new Error('ItemRenderer 需要 32 位有符号整数 idAux，收到 ' + String(value))
    return value
}

/** 表单文字保留给数量或名称。图标和原生编号每次从同一个值生成，切换时清空另一种外观。 */
export function itemFields(value: unknown, items?: ItemSource, keepText = false) {
    const object = value && typeof value === 'object' ? value as { text?: unknown, icon?: unknown } : undefined
    // 旧列表里允许混排普通文字。裸字符串只把物品名、路径和数字当作图标。
    const plain = typeof value === 'string' && !value.includes(':') && !value.includes('/') && !/^-?\d+$/.test(value)
    const source = object ? object.icon : plain ? undefined : value
    let resolved = source
    if (typeof source === 'string' && source.includes(':')) {
        resolved = (typeof items === 'function' ? items(source) : items?.[source]) ?? blocks[source as keyof typeof blocks]
    } else if (typeof source === 'string' && /^-?\d+$/.test(source)) {
        resolved = Number(source)
    }
    const native = isIdAux(resolved)
    return {
        text: object ? String(object.text ?? '') : keepText || plain ? String(value ?? '') : '',
        icon: typeof resolved === 'string' ? resolved : '',
        id: native ? resolved : 0,
        missing: source != null && !native && typeof resolved !== 'string' ? String(source) : undefined,
    }
}

/** 静态预览和脚本端共用同一份表单编码，返回缺少外观的名称供调用方提示。 */
export function writeSlot(out: Record<number, FormButtonSpec>, data: ScreenManifest['data'][number],
    slot: PropSlot, value: unknown, items?: ItemSource): string | undefined {
    if (value === undefined || value === null || value === false || value === '') {
        if (slot.native) out[slot.native.index] = slot.native.tag + '0'
        return
    }
    const isItem = data.kind === 'item' || data.itemList
    if (slot.native || isItem || typeof value === 'object') {
        const fields = itemFields(value, items, !isItem && data.kind === 'text')
        const text = slot.tag + fields.text
        out[slot.index] = fields.icon ? { text, icon: fields.icon } : text
        if (slot.native) out[slot.native.index] = slot.native.tag + fields.id
        return fields.missing
    }
    out[slot.index] = value === true ? slot.tag : slot.tag + String(value)
}

/** 和 present 共用同一判定，序号仅用于位置，事件仍使用源列表下标。 */
export function writeRanks(out: Record<number, FormButtonSpec>, slots: PropSlot[]) {
    if (!slots[0]?.flow && !slots[0]?.rank) return
    let n = 0
    for (const slot of slots) {
        const rank = out[slot.index] !== undefined ? n++ : -1
        if (slot.rank) out[slot.rank.index] = slot.rank.tag + rank // 兼容已有清单
        for (const { columns, column, row } of slot.flow ?? []) {
            out[column] = `@p${column}|` + (rank % columns)
            out[row] = `@p${row}|` + Math.floor(rank / columns)
        }
    }
}
