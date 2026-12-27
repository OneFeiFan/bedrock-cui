import { ref, type Expr } from './expr.js'

/** 真实物品的只读外观，交给 ItemRenderer 或 icon() 显示。 */
export class SlotItem {
    constructor(readonly data: Expr) {}
}

/** 只读取原生槽位已有的显示数据。数量文字可能为空，不能用于库存判断。 */
export interface SlotData {
    readonly selected: Expr
    readonly countText: Expr
    readonly item: SlotItem
    readonly durability: SlotMeter
    readonly storage: SlotMeter
}

interface SlotMeter {
    readonly visible: Expr
    readonly value: Expr
    readonly max: Expr
}

export const slotPrefix = 'cui_read_slot_'

/** @internal 只构造表达式。编译时按实际引用的字段为原生格子生成数据源。 */
export function slotReader(id: string, count: number) {
    const slots = new Map<number, SlotData>()
    return (index: number): SlotData => {
        if (!Number.isInteger(index) || index < 0 || index >= count)
            throw new Error('读取的原生槽号越界 ' + index)
        const previous = slots.get(index)
        if (previous) return previous
        const control = slotPrefix + id + '_' + index
        const read = (property: string) => ref(property, {kind: 'control', control})
        const meter = (field: string) => ({
            visible: read(field + '_visible'),
            value: read(field + '_current_amount'),
            max: read(field + '_total_amount'),
        })
        const slot = {
            selected: read('#is_selected_slot'),
            countText: read('#inventory_stack_count'),
            item: new SlotItem(read('#item_renderer_data')),
            durability: meter('#item_durability'),
            storage: meter('#item_storage'),
        }
        slots.set(index, slot)
        return slot
    }
}
