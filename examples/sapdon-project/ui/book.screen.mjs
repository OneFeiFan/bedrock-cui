import { Anchor, Close, Color, Image, Label, Link, Page, Paragraph, Size, Tabs, defineUI } from 'bedrock-cui'

const ink = Color.hex('#404040')

function chapter(title, body, target, caption) {
    const link = new Link(target).setRect(154, 110, 68, 18)
    link.default.add(new Label(caption).setColor(ink))
    link.hover.add(new Label(caption).setColor(Color.hex('#167222')))
    return new Page().add(
        new Label(title).setRect(16, 34, 208, 12).setColor(ink),
        new Paragraph(body, 208).setAnchor(Anchor.TOP_LEFT).setOffset(16, 54).setColor(ink),
        link,
    )
}

// 传入玩家名后，翻页只改变客户端当前显示的内容。
export default defineUI({
    id: 'cui_ui:book',
    props: { reader: { type: String, default: '旅行者' } },
    page({ reader }) {
        return new Page().setSize(240, 138).add(
            new Image('textures/ui/dialog_background_opaque').setSize(Size.full()).setKeepRatio(false),
            new Label(reader).setRect(16, 12, 194, 12).setColor(ink).setLocalize(false),
            new Tabs({
                p1: () => chapter('第一站 · 林地', '沿小路穿过白桦林。到石桥后向左转，河边有一座小木屋。', 'p2', '下一页 >'),
                p2: () => chapter('第二站 · 码头', '日落前从码头出发，沿河岸的灯笼返回村庄。', 'p1', '< 上一页'),
            }).setLayer(1),
            new Close().setRect(214, 6, 18, 18).setLayer(2).add(new Label('×').setColor(ink)),
        )
    },
})
