import { Align, Column, ContainerPage, Image, Justify, Panel, Row, Slot, SlotGrid } from 'bedrock-cui'
import { text } from '../vanilla.mjs'

// 与原试验台共用方块和槽号。箭头是装饰，所有槽都允许存取。
const group = (name, width, height, content) => new Column()
    .setSize(width, height).setGap(4).setAlign(Align.CENTER)
    .add(text(name).setSize(width, 11).setAlign('center'), content)
const arrow = () => new Image('textures/ui/arrow_inactive').setSize(22, 15)
const materials = side => new SlotGrid(0, 3, 3).setCellSize(side).setGap(1)
const buffer = () => new Slot(9).setCellSize(26)
const samples = () => new Row().setSize(80, 46).setGap(6).setAlign(Align.CENTER).add(
    new Slot(10).setCellSize(28),
    new SlotGrid(11, 2, 2).setCellSize(22).setGap(2),
)

// 经典布局从左到右排列，容器连同背包和边框为 248 × 202。
export const wide = new ContainerPage('lab_bench', '材料分拣台', 15).setSize(234, 86).add(
    new Row().setRect(4, 0, 226, 85).setJustify(Justify.SPACE_BETWEEN).setAlign(Align.CENTER).add(
        group('材料', 56, 71, materials(18)), arrow(),
        group('中转', 32, 41, buffer()), arrow(),
        group('样本', 80, 61, samples()),
    ),
).setPocketLayout(new Panel().setSize(184, 140).add(
    group('材料', 80, 95, materials(26)).setRect(0, 0, 80, 95),
    group('中转', 80, 41, buffer()).setRect(104, 0, 80, 41),
    group('样本', 80, 61, samples()).setRect(104, 60, 80, 61),
    text('可自由存取').setRect(0, 105, 80, 12).setAlign('center'),
))
