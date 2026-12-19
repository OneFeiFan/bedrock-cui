import { Anchor, Color, ContainerPage, Label, Slot, SlotGrid } from 'bedrock-cui'

const caption = (text, x, y, width) => new Label(text).setColor(Color.hex('38464b')).setLocalize(false)
    .setAnchor(Anchor.TOP_LEFT).setOffset(x, y).setSize(width, 10)

// 一份布局，两个目标。示例只演示物品存取，15 格都能自由读写。
export const page = new ContainerPage('lab_bench', '原生容器试验台', 15).setSize(162, 68).add(
    caption('材料', 0, 0, 54),
    new SlotGrid(0, 3, 3).setOffset(0, 13),
    caption('中转', 68, 0, 32),
    new Slot(9).setOffset(70, 31),
    caption('样本', 107, 0, 52),
    new Slot(10).setOffset(108, 31),
    new SlotGrid(11, 2, 2).setOffset(126, 22),
)
