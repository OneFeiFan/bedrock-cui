import { local, signal, Flow, RichText, defineUI, Page, Item, Button, Label, Grid, Text, icon, InlineIcon, ItemRenderer, Row, Align, Justify, type ScreenOptions } from 'bedrock-cui'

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
declare const existing: ScreenOptions
defineUI(existing)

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
InlineIcon.of('textures/items/diamond').texture.path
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
