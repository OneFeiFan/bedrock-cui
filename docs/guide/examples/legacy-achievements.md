# 旧日成就

[examples/legacy_achievements](../../../examples/legacy_achievements/README.md) 将 Java 1.11.2 最后一版旧成就系统移植为基岩版自定义界面。34 项成就保留原始名称、说明、前置关系、图坐标与触发条件。

地图使用 [Draggable](../dragging.md) 处理客户端拖动，外层面板裁剪视口。窗口最大 512×304，地图左右及下边框各 4 像素，只保留右上角“×”关闭控件。点击图标打开详情，点击空白处收起详情。网页与游戏界面由同一份组件树生成。

## 开发

先在仓库根目录运行 `npm ci`，再按[示例 README](../../../examples/legacy_achievements/README.md) 安装示例依赖与准备资源。资源准备需要 Python 3、Pillow 与网络；Mojang 贴图和预览字体不保存在源码仓库中。

准备完成后，在仓库根目录运行：

```bash
npm run example -- legacy_achievements  # 网页预览
npm run example:achievements:test   # 存档、触发器与界面测试
npm run example:achievements:build  # dev/LegacyAchievements.mcaddon
```

安装包生成在 `examples/legacy_achievements/dev/`。预构建附加包与可独立运行的静态网页预览见 [GitHub Releases](https://github.com/OneFeiFan/bedrock-cui/releases)。

## 玩法接入

示例使用稳定 `@minecraft/server` 2.10.0、`@minecraft/server-ui` 2.0.0，无需测试版 API。1.1.3 修正了旧包请求客户端不可用的 2.11.0 而无法启动的问题。包含玩家独立存档、14 项原条件的事件处理器和其余 20 项的可信玩法事件接口；物品栏打开及反弹火球的原生事件表现仍需实机确认。游戏入口为 `/scriptevent legacy:open`，演示入口为 `/scriptevent legacy:preview`，末尾无需加 `ui`。完整条件与接口见[接入说明](../../../examples/legacy_achievements/scripts/INTEGRATION.md)。这些自定义成就不向微软账号发放平台成就。

网页拖动与交互、UI 编译、脚本类型与安装包结构已验证。国际版 PC 与安卓游戏内效果尚待实机确认。拖动量属于客户端，服务端按钮方法重开表单时复位；其范围见[拖动状态](../dragging.md#状态范围与预览复位)。

若打开命令只有“命令已发送”，可运行 `/scriptevent legacy:status`，查看包版本、命令接收确认、检测器初始化失败项与存档状态。事件不受支持时会停用对应检测器，打开入口独立保留。若状态命令也没有本包回复，应检查当前世界启用的包和进入世界时的内容日志。构建后运行 `npm --prefix examples/legacy_achievements run test:pack` 可对最终安装包执行集成测试；它模拟外部宿主，不等于实机验证。
