// 示例共用的原版外观。每次调用都创建新的控件，避免不同页面共享同一个节点。
import { Anchor, Button, ButtonStyle, Close, Color, Image, Label, Size } from 'bedrock-cui'

const closeStyle = new ButtonStyle({
    default: 'textures/ui/close_button_default',
    hover: 'textures/ui/close_button_hover',
    pressed: 'textures/ui/close_button_pressed',
})
export const buttonStyle = new ButtonStyle({
    default: 'textures/ui/button_borderless_light',
    hover: 'textures/ui/button_borderless_lighthover',
    pressed: 'textures/ui/button_borderless_lightpressed',
})
export const backdrop = () => new Image('textures/ui/dialog_background_opaque').setSize(Size.full()).setKeepRatio(false)
export const closeButton = () => new Close().setSize(18, 18).setAnchor(Anchor.TOP_RIGHT).setOffset(-3, 2).setStyle(closeStyle)
export const text = value => new Label(value).setColor(Color.hex('#404040')).setLocalize(false)

// 原版浅灰底用深字，绿色悬停和按下态用白字。每一态都保留文字的显隐条件。
export function button(...captions) {
    const control = new Button().setStyle(buttonStyle)
    for (const value of captions) {
        const label = value instanceof Label ? value : text(value)
        control.default.add(label)
        control.hover.add(label.clone().setColor(Color.WHITE))
        control.pressed.add(label.clone().setColor(Color.WHITE))
    }
    return control
}

// local 开关把 pressed 当作持续选中态。文字已经表达状态时，松开后恢复普通外观。
export function switchButton(...captions) {
    const control = button(...captions)
    for (const child of [...control.pressed.children]) control.pressed.remove(child)
    return control
}
