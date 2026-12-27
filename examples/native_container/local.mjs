import {
    Anim, Color, Link, Page, Panel, Paragraph, ProgressBar, Slot, SlotGrid,
    Tabs, Text, TextStyle, defineContainer, icon, local,
} from 'bedrock-cui'
import { button, buttonStyle, text } from '../vanilla.mjs'

const ink = TextStyle.of(Color.hex('#404040'))
function tab(key, title) {
    const link = new Link(key).setStyle(buttonStyle)
    link.default.add(text(title))
    link.hover.add(text(title).setColor(Color.WHITE))
    link.selected.add(text('§2' + title))
    return link
}

// 按下只改变核对标记，进度不读取库存，也不向服务端提交操作。
function list() {
    const names = ['材料', '中转', '样本']
    const marks = names.map(() => local(false))
    const [a, b, c] = marks.map(mark => mark.value.times(1))
    const done = marks[0].value.and(marks[1].value).and(marks[2].value)
    return new Page().add(
        names.map((name, i) => button(name).setRect(i * 55, 1, 52, 18).onClick(marks[i].toggle)),
        new ProgressBar(a.plus(b).plus(c), 3).setName('progress').setRect(1, 25, 102, 6)
            .setTrack(Color.hex('#656565')).setHead(Color.hex('#a2ed72'), 2),
        text('点击核对').setRect(111, 23, 51, 11).setVisible(done.not()),
        text('§2已完成').setRect(111, 23, 51, 11).setVisible(done),
    )
}

function notes() {
    // 标签页只切换说明和清单，15 个真实槽位一直在同一位置。
    return new Panel().setSize(162, 55).add(
        tab('list', '核对清单').setRect(0, 0, 80, 17),
        tab('help', '使用说明').setRect(82, 0, 80, 17),
        new Tabs({
            list,
            help: () => new Page().add(
                new Text(`${icon('minecraft:chest', 16)}  拖动物品自由存取`, 162, ink).setRect(0, 0, 162, 16),
                new Paragraph('清单仅作标记，关窗后重置。', 162, ink).setRect(0, 20, 162, 14),
            ),
        }).setRect(0, 19, 162, 36),
    )
}

export const checklist = defineContainer({
    id: 'lab_bench', title: '材料分拣台', slotCount: 15,
    page(profile) {
        const pocket = profile === 'pocket'
        const step = pocket ? 24 : 18
        const width = step * 9
        const y = step * 3
        return new Panel().setSize(width, y + 62).add(
            new SlotGrid(0, 3, 3).setCellSize(step),
            new Slot(9).setCellSize(step).setOffset(step * 4, step),
            new Slot(10).setCellSize(step).setOffset(step * 6, step),
            new SlotGrid(11, 2, 2).setCellSize(step).setOffset(step * 7, step / 2),
            notes().setRect((width - 162) / 2, y + 5, 162, 55).setAnims(Anim.alpha(0, 1, 0.15)),
        )
    },
})
