import { Element, Image, _snapshot, type LayoutOptions } from '../core/element.js'
import { DataRef, type Expr, type ItemBinding, type PropRef } from '../core/expr.js'
import { Texture } from '../core/values.js'
import { blocks, checkIdAux } from '../core/item.js'
import { SlotItem } from '../core/slotData.js'

export type RenderItem = string | number | Texture | PropRef | SlotItem

/** 显示物品外观。原生容器也可传入 slot(i).item 显示该格的只读镜像。 */
export class ItemRenderer extends Element {
    private mixed?: ItemBinding
    get type(): 'panel' | 'image' | 'item_renderer' {
        if (this.mixed) return 'panel'
        return this.props.texture === undefined ? 'item_renderer' : 'image'
    }
    private source!: RenderItem

    constructor(item: RenderItem) {
        super()
        this.item = item
        this.setSize(16, 16)
    }

    /** 物品标识符、贴图、完整 idAux 或随页面数据切换的图标 */
    get item(): RenderItem { return this.source }
    set item(value: RenderItem) {
        const texture = value instanceof Texture || (typeof value === 'string' && value.startsWith('textures/'))
        if (!texture && !(value instanceof SlotItem) && !(value instanceof DataRef) && typeof value !== 'string') checkIdAux(value)
        if (typeof value === 'string' && !texture && !/^[a-z0-9_.-]+:[a-z0-9_.-]+$/.test(value)) {
            throw new Error('ItemRenderer 需要带命名空间的物品名或完整 idAux，收到 ' + value)
        }
        this.mixed = undefined
        delete this.props.itemRendererData
        delete this.props.itemIdAux
        delete this.props.itemName
        delete this.props.texture
        if (texture) {
            this.props.texture = Texture.from(value).path
        } else if (typeof value === 'string') {
            this.props.itemName = value
            this.props.itemIdAux = blocks[value as keyof typeof blocks]
        } else if (value instanceof SlotItem) this.props.itemRendererData = value.data
        else if (value instanceof DataRef) this.bind(value._itemBinding)
        else this.props.itemIdAux = value
        this.source = value
    }
    setItem(value: RenderItem): this { this.item = value; return this }

    private bind(binding: ItemBinding) {
        this.mixed = binding.texture ? binding : undefined
        if (this.mixed) delete this.props.itemIdAux
        else this.props.itemIdAux = binding.id
        return this
    }

    /** @internal 行内图标复用构建页面时已登记的表达式。 */
    static _bound(binding: ItemBinding) { return new ItemRenderer(0).bind(binding) }

    /** @internal 贴图和原生控件各自读取一个槽，外层容器保留布局和独立的可见性条件。 */
    _expand(path: string, props: LayoutOptions) {
        if (!this.mixed?.texture) return _snapshot(this.children, path)
        const { texture, id } = this.mixed
        const { image, native } = itemLayers(texture, id)
        image.setName('texture')
        native.setName('native')
        image.props.size = native.props.size = props.size
        return _snapshot([image, native, ...this.children], path)
    }
}

/** @internal 物品格、独立图标和行内图标共用同一对互斥显示条件。 */
export function itemLayers(texture: Expr, id: Expr) {
    const image = new Image(texture).setVisible(texture.ne(''))
    const native = ItemRenderer._bound({ id }).setVisible(id.ne(0))
    return { image, native }
}

/** @internal 网页预览与静态 HTML 共用的占位图。 */
export const ITEM_PLACEHOLDER = '<svg width="100%" height="100%" viewBox="0 0 32 32" aria-hidden="true"><path fill="#bcd2df" d="M16 .5 30 7.5 16 14.5 2 7.5Z"/><path fill="#7996ac" d="M2 7.5 16 14.5V31.5L2 24.5Z"/><path fill="#486479" d="M30 7.5 16 14.5V31.5L30 24.5Z"/></svg>'
