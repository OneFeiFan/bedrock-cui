# 旧日成就 · bedrock-cui 示例

用本仓库的 bedrock-cui 复刻 Java 1.11.2 最后一版旧成就系统。34 个节点保留原始名称、说明、依赖、坐标与普通/特殊框；网页预览和基岩版 JSON UI 来自同一棵组件树。地图使用框架的原生双轴 `Draggable`。

当前提供完整界面、独立玩家存档、5 项自动检测和其余 29 项的可信事件接口，适合预览及玩法集成。**普通生存游玩尚不能自然解锁整棵树。** 起始项“打开物品栏”也需要外部事件接入或管理员按真实行为测试授予。

## 从干净仓库开始

需要 Node.js 22.15 或更高版本（推荐 24）、Python 3.9 或更高版本，以及首次准备资源时的网络。先在仓库根目录安装、编译框架，再安装这个示例：

```powershell
# 仓库根目录
npm ci
npm run build
cd examples/legacy_achievements
npm ci
python -m pip install -r requirements.txt
npm run assets:prepare
npm run dev
```

示例通过 `file:../..` 使用当前仓库，具有独立的依赖锁文件。若系统的 Python 命令不同，可设置 `PYTHON` 为解释器路径；准备脚本也会依次尝试 `python`、`python3` 和 Windows 的 `py -3`。

`assets:prepare` 从官方源下载并 SHA1 校验 Java 1.11.2 客户端及资源索引，生成原版贴图、重建背景和图标，再调用框架字体工具准备 GNU Unifont 16.0.04 与该客户端的 ASCII 字体。缓存位于 `.asset-cache/`，图片位于 `res/`，预览字体位于 `preview/font/`；这些生成文件不随源码提交。已有有效缓存会复用。

Unifont 镜像不可用时可指定本地文件：

```powershell
npm run assets:prepare -- --unifont C:/Downloads/unifont-16.0.04.hex.gz
```

此参数也支持 `.hex`、`.bdf` 和 `.bdf.gz`。重新准备字体时加 `--force-fonts`。原版素材的权利声明和来源见 [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md)、[data/asset-provenance.json](./data/asset-provenance.json) 及 `licenses/`；框架 MIT 许可不授予 Minecraft 素材的再分发权。

## 网页预览

`npm run dev` 在终端显示本地预览地址，默认 `http://127.0.0.1:5173`。按住地图空白处拖动，支持鼠标和触屏；点击图标打开详情；方向按钮按 24 像素移动；“全图”显示远处分支；可切换 1×/2×/3× 像素倍率。演示授予遵守前置条件，重置后恢复 8 项示例进度。

子图标优先处理点击。原生拖动量保留在客户端，点击详情、方向按钮或其它方法按钮会重新打开表单并复位拖动量，网页预览同步模拟这一行为。地图不启用原生 contained 边界；拖离后可点“归位”找回。

构建可独立运行的静态网页：

```powershell
npm run preview:build
node dev-web/serve.mjs
```

通过 HTTP 访问，直接双击 `index.html` 会受浏览器模块限制。`dev-web/` 包含本地准备的 Minecraft 素材及字体，分享或公开托管前需自行确认素材使用范围。

## 构建及导入基岩版

```powershell
npm test
npm run check:scripts
npm run build
```

生成 `dev/LegacyAchievements.mcaddon`、解包后的行为包/资源包及 `dev/build-report.json`。构建报告及包清单中的框架版本读取自实际安装的 bedrock-cui。脚本只生成示例目录内的文件，不自动部署到 Minecraft 安装目录。

1. 双击 `.mcaddon`，导入两个包。
2. 在测试世界同时启用“旧日成就 · 行为包”和“旧日成就 · 资源包”。最低目标引擎为 1.21.90，运行时使用稳定的 `@minecraft/server` 2.0.0、`@minecraft/server-ui` 2.0.0。
3. 以相应命令权限打开界面：

```mcfunction
# 独立演示状态，不读写玩家真实成就
/scriptevent legacy:preview ui

# 正式模式，读取当前玩家存档
/scriptevent legacy:open ui
```

正式模式还提供“潜行 + 手持指南针 + 与方块交互”入口；不同方块的事件表现仍需实机确认。玩家进度保存到动态属性 `legacy:achievements_v1`，包含版本、时间戳及可选部分进度。损坏或未知版本的存档会保留原数据并报错。演示状态独立于正式存档；正式模式隐藏演示控件，并拒绝伪造或过期的演示授予动作。

## 成就触发及集成

自动检测的 5 项为 `killEnemy`、`snipeSkeleton`、`portal`、`theEnd`、`overpowered`。其余 29 项需要玩法脚本确认真实行为后接入，完整规则见 [scripts/INTEGRATION.md](./scripts/INTEGRATION.md)。每项准确条件见 [data/achievements.mjs](./data/achievements.mjs) 的 `criterionDescription`；原版显示说明可能比真实条件简略。

```js
import { recordCriterion, recordAchievementProgress } from './tracker.js'

// 必须由确认发生了原始行为的可信事件调用。
recordCriterion(player, 'openInventory')
recordAchievementProgress(player, 'onARail', 500, 1000)
```

只有已获得前置时才授予，未满足前置的事件不排队补发；部分进度达到目标值也不隐式授予。管理员可按顺序验证：

```mcfunction
/scriptevent legacy:criterion openInventory
/scriptevent legacy:criterion mineWood
/scriptevent legacy:criterion buildWorkBench
```

本示例保留旧条件，没有用“持有物品”代替合成或拾取，也没有用杀龙代替离开末地/字幕条件。这些是附加包自定义成就，不向微软账号发放平台成就。

## 复刻范围与验证边界

- 34 项图结构、前置、坐标和特殊框对照 SHA1 校验后的官方 1.11.2 客户端核对；中英文显示文案从对应官方资源提取。“当猪飞的时候”使用最终坐标 `(9,-3)`。
- 窗口 256×202、裁剪区 224×155、网格间距 24、节点框 26×26；为触屏和手柄补充方向按钮及详情卡。
- 平面物品、窗口、框和按钮使用原始贴图；方块图标依据原模型/材质软件投影，光栅化可能有差异。背景以原纹理固定重建，原 Java 版会受玩家种子影响；金苹果没有动画附魔光泽。
- `npm test` 覆盖图结构/图标、编译诊断、布局、裁剪、详情交互、拖动语义、正式模式隔离、存档及触发器；`check:scripts` 检查游戏入口依赖图，`build` 检查资源引用与可打包脚本。
- 开发过程已验证真实 Chromium 的鼠标/触屏拖动和详情交互。尚未完成 Minecraft 国际版 PC/安卓实机验证；网页通过不能替代游戏验证。

界面入口为 `ui/achievements.screen.mjs`，正式进度服务为 `scripts/tracker.js`，游戏入口为 `scripts/index.js`。`npm run dev:inspect` 可打开框架自带检查工具；`node scripts/render-preview.mjs` 可在 `dev/` 生成静态布局预览，属于引擎渲染而非游戏截图。
