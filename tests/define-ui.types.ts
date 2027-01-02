import { reactive, defineConfig, compileContainer, ContainerPage, defineContainer, Panel, ProgressBar, Slot, ItemCell, local, signal, Flow, RichText, defineUI, Page, Item, Button, Label, Grid, Text, icon, ItemRenderer, Row, Align, Justify, type ScreenOptions } from 'bedrock-cui'

defineUI({
    id: 'cui_ui:types',
    props: { title: { type: String }, goods: { type: Array, of: Item, max: 3 } },
    state() { return { count: 0 } },
    computed: { names() { return ['A', 'B'] } },
    methods: { change() { this.count++ } },
    actions: ['pick'],
    pocket: ({ goods, pick }) => new Button().onClick(pick, 1).add(new Label(goods[1])),
    page({ title, goods, count, names, change, pick }) {
        // @ts-expect-error 普通值没有列表方法
        title.map(String)
        // @ts-expect-error 数据不能传给 onClick
        new Button().onClick(count)
        return new Page().add(new Label(title), new Label(names[0]), new Button().onClick(change),
            ...goods.map((v, i) => new Button().onClick(pick, i).add(new Label(v))))
    },
})
defineUI({ id: 'cui_ui:empty',
    // @ts-expect-error 未声明的属性
    page: ({ typo }) => new Label(typo),
})
const reactiveBox = defineContainer({
    id: 'reactive', title: '清单', slotCount: 1,
    hopper: {input: [{face: 1, slots: [0]}], output: false},
    page(profile) {
        const mark = local(false)
        return new Panel().setSize(profile === 'classic' ? 120 : 160, 40).add(
            new Slot(0), new Button().setRect(28, 0, 60, 18).onClick(mark.toggle),
            new ProgressBar(mark.value.times(1), 1).setRect(28, 22, 60, 5))
    },
})
const png: Uint8Array = compileContainer(reactiveBox, 'netease').textures['textures/bedrock_cui/solid.png']
const script: string = compileContainer(reactiveBox, 'netease').server
const output: boolean | undefined = compileContainer(reactiveBox, 'netease').block.components['netease:block_container']?.hopper?.output
// @ts-expect-error 不能按槽号指定漏出
reactiveBox.setHopper({input: false, output: [0]})
const monitor = defineContainer({
    id: 'meter', title: '工具', slotCount: 1,
    page(profile, slot) {
        const tool = slot(0)
        const { value, max, visible } = tool.durability
        return new Panel().setSize(120, 60).add(new Slot(0),
            new ItemRenderer(tool.item), new Label(tool.countText),
            new ProgressBar(value, max).setVisible(visible), ProgressBar.timed(5),
            new Flow([visible, tool.selected], { columns: 2 }, condition => new Label('X').setVisible(condition)),
            new RichText({ when: visible, then: `${icon(tool.item)}`, else: '无' }, {width: 48}))
    },
})
compileContainer(monitor, 'netease', 'standalone', { items: { 'demo:chip': 'textures/demo/chip' } })
const box = new ContainerPage('box', '盒', 2)
compileContainer(box, 'bedrock').block.components
box.renderFormSlots(index => new Label(index.toString()))
box.renderSlots(index => new Label(index.toString()))
const picker = defineUI({ id: 'cui_ui:picker', page: () => new Page() })
defineConfig({ namespace: 'inventory', screens: [picker], containers: [box], inventoryRoutes: [
    { inventory: 'demo:box', native: box, target: 'netease' },
    { inventory: 'demo:box', form: picker, target: 'bedrock' },
    // @ts-expect-error 普通页面不能声明原生库存
    { inventory: 'demo:bad', native: picker },
    // @ts-expect-error 不能同时接管一个库存
    { inventory: 'demo:bad', native: box, form: picker },
    // @ts-expect-error 独立原生容器只支持网易
    { inventory: 'demo:bad', native: box, target: 'bedrock', host: 'standalone' },
] })
// @ts-expect-error 内容函数需要返回一个控件
box.renderFormSlots(index => index)
// @ts-expect-error 编译原生容器不会生成物品转移表单
compileContainer(box, 'bedrock', 'form')
const standalone = compileContainer(box, 'netease', 'standalone')
// @ts-expect-error 独立容器没有方块物品锁模块
standalone.server
standalone.screenName.toUpperCase()
// @ts-expect-error 独立画布不生成方块
standalone.block
// @ts-expect-error 国际版正式版没有独立原生容器
compileContainer(box, 'bedrock', 'standalone')
defineUI({
    id: 'cui_ui:cell_types',
    props: { icon: { type: Item }, selected: { type: Number } },
    page: ({ icon, selected }) => new ItemCell(icon).setSlotStyle(selected.number.eq(0)),
})

declare const existing: ScreenOptions
defineUI(existing)

defineUI({
    id: 'cui_ui:groups',
    props: { title: String, ready: Boolean, count: Number, badge: Item, tags: { type: Array, max: 2 } },
    actions: ['join'],
    page({ title, ...rest }) {
        // @ts-expect-error 直接声明的文字属性仍是占位值
        title.map(String)
        return new Page().add(new Label(title).setVisible(rest.ready),
            [rest.tags.map(tag => new Label(tag)), false, null, ['报名']] as const,
            new Button().onClick(rest.join).add(new ItemRenderer(rest.badge), new Label(rest.count)))
    },
})
defineUI({ id: 'cui_ui:invalid_list',
    // @ts-expect-error 列表须写 max
    props: { names: Array }, page: () => new Page(),
})

function detached({ coinText, buy }: { coinText: any, buy: any }) {
    return new Page().add(new Label(coinText), new Button().onClick(buy))
}
defineUI({
    id: 'cui_ui:detached',
    state() { return { coins: 2 } },
    computed: { coinText() { return String(this.coins) } },
    methods: { buy() { this.coins-- } },
    page: detached,
})

defineUI({
    id: 'cui_ui:actions',
    props: { title: { type: String } },
    actions: ['pick'],
    // @ts-expect-error 拼错的动作不能反过来扩大 actions 的类型
    page: ({ pik }) => new Button().onClick(pik),
})

defineUI({
    id: 'cui_ui:logic',
    computed: { names() { return ['A'] } },
    methods: { open() { this.emit('open') } },
    page(data) {
        // @ts-expect-error computed 列表元素也是占位符
        data.names[0].toUpperCase()
        // @ts-expect-error 不存在的方法
        data.missing()
        return new Label(data.names[0])
    },
})

defineUI({
    id: 'cui_ui:gallery',
    props: { block: { type: Number } },
    page: ({ block }) => new Grid(3).setGap(3, 4).add(
        new ItemRenderer(block).setGridSpan(2),
        new Row().setWidth(50).setWrap().setLineGap(3).setJustify(Justify.SPACE_EVENLY)
            .add(new ItemRenderer('minecraft:chest').setAlignSelf(Align.END))),
})
new ItemRenderer('example:core')
new Text(`合成 ${icon('example:core', 16)} + ${icon('textures/items/diamond')}`)
icon('textures/items/diamond').texture?.path
// @ts-expect-error 物品参数只接受名称、编号或页面属性
new ItemRenderer({ name: 'example:core' })
// @ts-expect-error 只支持 8 和 16 像素
icon('example:core', 24)

defineUI({
    id: 'cui_ui:dynamic_icons',
    props: { part: { type: Item }, outputs: { type: Array, of: Item, max: 2 } },
    page: ({ part, outputs }) => new Page().add(
        new ItemRenderer(part),
        new Text(`输入 ${icon(part, 16)} 产出 ${icon(outputs[0])}`),
    ),
})

const live = defineUI({
    id: 'cui_ui:live',
    props: { parts: { type: Array, of: Item, max: 3 }, message: { type: String } },
    actions: ['choose'],
    page: ({ parts, message, choose }) => new Page().add(
        new Flow(parts, { columns: 2, gap: 4 }, (item, i) =>
            new Button().setSize(20, 20).onClick(choose, i).add(new ItemRenderer(item))),
        new RichText(message, { width: 96, lines: 2, icons: 2 }),
    ),
})
const patched: boolean = live.patch({ id: 'user' }, { message: 'hello' }, { defer: true })
// @ts-expect-error Flow 需要列表
new Flow('list', { columns: 2 }, () => new Label(''))

defineUI({
    id: 'cui_ui:local_types',
    updates: 'interaction',
    resolveItem(name) { return name === 'other:item' ? 'textures/other/item' : undefined },
    page() {
        const selected = local(0), open = local(false)
        // @ts-expect-error 本地组里的值必须同类型
        selected.select('other')
        return new Page().add(
            new Button().onClick(selected.select(0)),
            new Button().onClick(open.toggle),
            new Label('on').setVisible(open.value.and(selected.is(0))),
        )
    },
})
live.open({ id: 'user' }, { message: signal('请选择材料') })

defineConfig({ namespace: 'test', netease: {}, containers: [reactiveBox, { page: reactiveBox, target: 'netease', host: 'standalone' }] })
// @ts-expect-error 国际版正式版不提供独立原生容器
defineConfig({ namespace: 'test', containers: [{ page: reactiveBox, target: 'bedrock', host: 'standalone' }] })
const stock = reactive({ count: 0, cells: ['apple'] })
stock.count++
stock.cells.push('bread')
// @ts-expect-error 代理保留字段的原始类型
stock.cells.push(42)
