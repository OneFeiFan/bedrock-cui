# CUI 九页示例包

按[示例索引](../README.md)准备预览贴图后，在仓库根目录运行 `npm run example -- cui_toggle_test`（也可用 `npm run dev`）。在预览中选择页面，先从测试书的「钻石剑」打开配方，再用书签回目录。翻页和查看详情都在客户端完成。

## 游戏入口

在仓库根目录运行 `npm run test-pack`，输出为 `examples/cui_toggle_test/dev/cui_toggle_test.mcaddon`。只在独立测试世界中启用双包。数据示例可以给玩家添加物品。测试书使用字形页 `E2`，和使用相同字形页的其他资源包可能冲突。

下表的指令由玩家执行，需要相应的命令权限。物品使用事件没有触发时，可直接用指令打开。

| 物品 | 指令 | 查看内容 |
|---|---|---|
| 书 | `/scriptevent cui:open` | [测试书](ui/toggle-book.mjs)的翻页、背包快照、图标和拖动 |
| 纸 | `/scriptevent cui:responsive` | [配方卡片](ui/responsive-demo.mjs)的伸缩布局和滚动说明 |
| 绿宝石 | `/scriptevent cui:props` | [数据示例](ui/props-demo.screen.mjs)的默认物品和脚本传值。使用绿宝石时会传入物品 |
| 羽毛 | `/scriptevent cui:pages` | [脚本导航](ui/pages-lab.screen.mjs)的返回历史，切页会重开表单 |
| 钟 | `/scriptevent cui:anim` | [动画](ui/anim-lab.screen.mjs)的透明度、裁剪、尺寸和位移 |
| 指南针 | `/scriptevent cui:progress` | [收集进度](ui/progress-lab.screen.mjs)从 3/8 开始，点击在本地加一，满额后可重置到 0。重新打开从 3/8 开始，不改背包 |
| 紫水晶碎片 | `/scriptevent cui:timer` | [十秒计时](ui/timer-lab.screen.mjs)的开始、暂停、继续和重置 |
| 望远镜 | `/scriptevent cui:measure` | [测量](ui/measure-lab.screen.mjs)的偏移和裁剪单位 |
| 红石粉 | `/scriptevent cui:compare` | [条件显示](ui/compare-lab.screen.mjs)的数值、文字和跨字段判断 |

页面统一在 [cui.config.mjs](cui.config.mjs) 登记。打开入口、读取背包和发放奖励见 [scripts/index.js](scripts/index.js)。由玩家执行 `/scriptevent cui:dump` 可查看最近的运行记录。
