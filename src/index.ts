// 页面与项目配置
export { defineUI, Screen, Item, type ScreenOptions, type ScreenManifest, type PropSpec, type MethodRef } from './core/screen.js'
export { defineConfig, type CuiConfig, type ContainerEntry, type InventoryRoute, type CuiScreen, type CuiPreviewForm, type NeteaseOptions } from './core/config.js'
export { Page, Router, Tabs, Link, Back, Next, Prev, Close, NavButton, type PageFunction } from './core/pageElements.js'
export type { ServerPaging } from './core/serverPagesShared.js'

// 组件与样式
export { Element, Panel, Draggable, Stack, Grid, Image, Label, Raw, Button, ButtonStyle, Toggle, Row, Column, Scroll } from './core/element.js'
export type { DragDirection } from './core/node.js'
export { Length, Size, Vec2, Anchor, Color, Insets, Texture, TextStyle, Justify, Align, type LengthLike, type TextAlign } from './core/values.js'
export { Paragraph } from './components/text.js'
export { Text } from './components/richtext.js'
export { RichText, type RichTextOptions } from './components/liveText.js'
export { icon, type InlineIconSize } from './core/inline.js'
export { Glyph, GlyphSheet, type GlyphIconOptions } from './core/glyphs.js'
export { Flow } from './components/flow.js'
export { ItemCell } from './components/itemCell.js'
export { ItemRenderer, type RenderItem } from './components/itemRenderer.js'
export { ProgressBar } from './components/timers.js'
export { Timer } from './core/timer.js'
export { Anim, type AnimType, type AnimEasing } from './core/anim.js'

// 绑定与状态
export { Expr, ref, toggleState, type ExprLike } from './core/expr.js'
export { local, type LocalAction } from './core/local.js'
export { reactive, signal, Signal, computed, batch } from './core/reactivity.js'

// 原生容器
export {
    defineContainer, ContainerPage, Slot, SlotGrid, compileContainer, mergeContainerFiles,
    type ContainerTarget, type HopperRules, type CompiledContainer, type CompiledStandaloneContainer,
} from './mc/container.js'
export type { SlotData, SlotItem } from './core/slotData.js'

// 文字度量与检查结果
export { measureText, textWidth, setMetricsProfile, withMetricsProfile, type MetricsProfile, type TextMetrics } from './font/metrics.js'
export { autoSpace, wrapText, paginate, type WrapOptions, type PaginateOptions } from './font/rich.js'
export type { TextureInfo } from './layout/engine.js'
export type { LintIssue } from './mc/lint.js'
