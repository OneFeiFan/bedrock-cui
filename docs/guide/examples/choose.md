# 按操作选择示例

按[快速上手](../quick-start.md#运行仓库里的示例)准备好依赖和贴图。在仓库根目录执行 `npm run example -- 目录名`。例如 `npm run example -- local_catalog` 打开材料目录。用 Ctrl+C 关闭预览。

想改布局先看 [Grid](../elements.md#控件) 和 [Row](../layout.md#弹性布局)，想改交互先看 [local 和 reactive](../interaction.md)，想改物品外观先看[文字中的图标](../text.md#文字中的图标)。每组示例的配置入口和游戏包构建命令见[示例说明](../../../examples/README.md)。

## 先看物品交互

| 想试什么 | 打开哪个例子 | 应该看到什么 |
|---|---|---|
| 对比点选和拖放 | [slot_gallery](../../../examples/slot_gallery) | 工作台和木桶共用 27 个编号，只有木桶会改变真实库存 |
| 给机器安排真实槽位 | [native_container](../../../examples/native_container) | 材料、中转、样本各占一块区域。普通选择页沿用位置，格子由按钮代替 |
| 在确认前改变选择 | [local_catalog](../../../examples/local_catalog) | 选中高亮在客户端切换，确认才发出原编号 |
| 处理两次点选 | [form_slots](../../../examples/form_slots) | 示例脚本把数据从来源格移到目标格，背包不变 |

原生分堆、合堆和库存保存需要在对应游戏中检查。先看[原生容器接入与限制](../container.md)，再对接自己的方块。

## 编写普通页面

| 想试什么 | 打开哪个例子 | 关注的代码 |
|---|---|---|
| 展开说明、提交报名 | [notice_board](../../../examples/notice_board) | `local` 控制显示，`actions` 通知脚本 |
| 桌面和携带版使用不同格宽 | [shared_page](../../../examples/shared_page) | 网易画布切换布局后，第二格仍发出 `pick(1)`。对照[国际版响应式对象](../../../examples/shared_page/bedrock.mjs)和[网易画布更新](../../../examples/shared_page/MaterialPanel.py) |
| 跨列和自动换行 | [layout_gallery](../../../examples/layout_gallery) | `Grid` 分配位置，`Row` 控制换行 |
| 同一件物品同时出现在大图和文字里 | [item_icons](../../../examples/item_icons) | `ItemRenderer` 和 `icon()` 使用同一份物品外观 |
| 一次更新多处图标 | [dynamic_icons](../../../examples/dynamic_icons) | 国际版表单的计算属性 |
| 过滤空项和重新排列图文 | [live_recipe](../../../examples/live_recipe) | 国际版表单使用 `Flow` 和 `RichText`，可见位置改变后仍提交原编号 |

## 接入工程

- [sapdon-project](../../../examples/sapdon-project) 展示怎样把两页小书接入 Sapdon。
- [cui_toggle_test](../../../examples/cui_toggle_test) 可以对照本地翻页、脚本翻页、动画和计时器。
- [legacy_achievements](legacy-achievements.md) 展示完整的成就地图。请先[准备地图资源](../../../examples/legacy_achievements/README.md)。拖动地图后切换详情，地图位置会保留。
