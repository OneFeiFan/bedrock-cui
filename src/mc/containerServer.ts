import type { ContainerTarget } from './container.js'

// 只修改方块当前物品的移动锁。任务归属、卸载恢复和拆机由持有任务的服务端负责。
export function blockSlotScript(target: ContainerTarget, count: number): string {
    if (target === 'bedrock') return `import { ItemLockMode } from '@minecraft/server'

export class BlockSlots {
    constructor(container) {
        this.container = container
    }

    setItemLocked(index, locked) {
        if (!Number.isInteger(index) || index < 0 || index >= ${count} || typeof locked !== 'boolean')
            throw new TypeError('Invalid slot or lock state')
        if (this.container.size !== ${count}) throw new Error('Unexpected container size')
        const slot = this.container.getSlot(index)
        if (!slot.hasItem()) throw new Error('Empty slot')
        const current = slot.lockMode
        const next = locked ? ItemLockMode.slot : ItemLockMode.none
        if (current === next) return false
        if (current !== ItemLockMode.none && current !== ItemLockMode.slot)
            throw new Error('Item already has another lock mode')
        slot.lockMode = next
        if (slot.lockMode !== next) throw new Error('Item lock readback failed')
        return true
    }
}
`
    return `from copy import deepcopy

_LOCK = 'minecraft:item_lock'


class BlockSlots(object):
    def __init__(self, items, pos, dimension):
        self.items, self.pos, self.dimension = items, pos, dimension

    def setItemLocked(self, index, locked):
        if type(index) is not int or not 0 <= index < ${count} or type(locked) is not bool:
            raise ValueError('Invalid slot or lock state')
        items, pos, dim = self.items, self.pos, self.dimension
        if items.GetContainerSize(pos, dim) != ${count}:
            raise ValueError('Unexpected container size')
        item = deepcopy(items.GetContainerItem(pos, index, dim, True))
        if not item or not item.get('count'):
            raise ValueError('Empty slot')
        tags = item.get('userData') or {}
        mode = tags.get(_LOCK, {'__type__': 1, '__value__': 0})
        if mode.get('__type__') != 1 or mode.get('__value__') not in (0, 1):
            raise ValueError('Item already has another lock mode')
        if bool(mode['__value__']) == locked:
            return False
        if locked:
            tags[_LOCK] = {'__type__': 1, '__value__': 1}
        else:
            del tags[_LOCK]
        item['userData'] = tags
        if not items.SpawnItemToContainer(item, index, pos, dim):
            raise RuntimeError('Item lock write failed')
        after = items.GetContainerItem(pos, index, dim, True)
        if not after or (after.get('userData') or {}) != tags or any(
                after.get(k) != item.get(k) for k in ('newItemName', 'newAuxValue', 'count', 'extraId', 'durability')):
            raise RuntimeError('Item lock readback failed')
        return True
`
}
