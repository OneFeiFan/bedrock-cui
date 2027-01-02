# 旧日成就 · bedrock-cui 示例

用本仓库的 bedrock-cui 复刻 Java 1.11.2 最后一版旧成就系统。34 个节点保留原始名称、说明、依赖、坐标与普通/特殊框；网页预览和基岩版 JSON UI 来自同一棵组件树。拖动地图用 `Draggable`，打开节点详情用 `Tabs` 和 `Link`。详情在客户端切换，地图保持原位。

当前提供完整界面、独立玩家存档、14 项原条件的事件处理器和其余 20 项的可信事件接口。新增真实拾取、投掷钻石、矿车位移与凋灵附近玩家检测；物品栏和反弹火球的原生事件表现仍需实机确认。**普通生存游玩尚不能自然解锁整棵树。** 未覆盖的条件继续保留可信接口，不用背包持有或相似行为替代。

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

准备好资源后，也可以回到仓库根目录运行 `npm run example -- legacy_achievements`，打开同一个地图预览。

示例通过 `file:../..` 使用当前仓库，具有独立的依赖锁文件。若系统的 Python 命令不同，可设置 `PYTHON` 为解释器路径；准备脚本也会依次尝试 `python`、`python3` 和 Windows 的 `py -3`。

`assets:prepare` 从官方源下载并 SHA1 校验 Java 1.11.2 客户端及资源索引，生成原版贴图、重建背景和图标，再调用框架字体工具准备 GNU Unifont 16.0.04 与该客户端的 ASCII 字体。缓存位于 `.asset-cache/`，图片位于 `res/`，预览字体位于 `preview/font/`；这些生成文件不随源码提交。已有有效缓存会复用。

Unifont 镜像不可用时可指定本地文件：

```powershell
npm run assets:prepare -- --unifont C:/Downloads/unifont-16.0.04.hex.gz
```

此参数也支持 `.hex`、`.bdf` 和 `.bdf.gz`。重新准备字体时加 `--force-fonts`。原版素材的权利声明和来源见 [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md)、[data/asset-provenance.json](./data/asset-provenance.json) 及 `licenses/`；框架 MIT 许可不授予 Minecraft 素材的再分发权。

## 网页预览

`npm run dev` 在终端显示本地预览地址，默认 `http://127.0.0.1:5173`。按住地图空白处拖动，支持鼠标和触屏；点击图标打开详情，点击地图空白处收起详情；右上角“×”关闭界面。窗口内只保留这个关闭控件。网页外部可切换 1×/2×/3× 像素倍率，关闭后可点“重新打开”。演示只读显示 8 项示例进度。

子图标优先处理点击。详情使用 CUI 的客户端 `Tabs` / `Link`，打开、点击卡片或收起详情均不提交服务端表单，地图背景及累计拖动位置保持不变。卡片本身拦截点击，点击卡片外的地图区域收起；右上角关闭符号始终可用。地图不启用原生 contained 边界；关闭后重新打开可恢复初始位置。真正的服务端进度刷新仍会重新打开表单，此时客户端选项卡与拖动量会复位。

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

1.1.4 将全部 34 项详情改为同一表单内的客户端弹层，修复查看详情引起的整窗重开及地图拖动复位。继续使用 1.1.3 已验证可启动的稳定 server 2.10.0 / server-ui 2.0.0 依赖，保留独立检测器初始化、拾取兼容处理及全部原始条件。包 UUID 与存档键不变，可覆盖导入更新；已有成就无需清空。请退出世界后导入，在附加包管理中确认行为包、资源包均为 1.1.4，再重新进入世界。

1. 双击 `.mcaddon`，导入两个包。
2. 使用国际版 **26.70 或更高版本**，在测试世界同时启用“旧日成就 · 行为包”和“旧日成就 · 资源包”。两个包的清单都声明 `[1, 26, 70]`。脚本依赖正式版 `@minecraft/server` **2.10.0** 和 `@minecraft/server-ui` **2.0.0**，无需开启实验功能。
3. 以相应命令权限打开界面：

```mcfunction
# 独立演示状态，不读写玩家真实成就
/scriptevent legacy:preview

# 正式模式，读取当前玩家存档
/scriptevent legacy:open
```

命令末尾不需要加 `ui`。正式模式还提供“潜行 + 手持指南针 + 与方块交互”入口；不同方块的事件表现仍需实机确认。玩家进度保存到动态属性 `legacy:achievements_v1`，包含版本、时间戳及可选部分进度。损坏或未知版本的存档会保留原数据并报错。演示状态独立于正式存档，界面不提供手动授予或重置按钮。

### 只有“命令已发送”时

更新包后在游戏内以玩家身份执行 `/scriptevent legacy:status`。正常情况下会收到 `[legacy-achievements 1.1.4] 命令已接收`、初始化计数和存档读取结果；若部分检测器未启用，会列出具体事件与原因。此命令只诊断，不打开 UI 或修改成就。

若内容日志仍显示行为包 **1.1.2** 请求 `@minecraft/server 2.11.0`，当前世界仍在加载旧包。确认两个包均已升级为 **1.1.4**，退出并重进世界；无需开启测试版 API，也不要清除玩家存档。

若状态命令也只有游戏自带的“命令已发送”，说明没有取得本包的脚本回应，不能据此判断表单故障。请确认当前世界启用了新版行为包，并检查进入世界时的内容日志，尤其模块依赖、脚本导入及初始化错误。若状态命令有回复但 UI 仍不出现，请再测试 `/scriptevent legacy:preview` 并保留执行时的 `[bedrock-cui]` / `[legacy-achievements]` 日志；表单异步显示错误不一定产生“界面打开失败”聊天提示。不要清空成就存档来排查启动故障。

## 成就触发及集成

14 项事件处理器覆盖 `openInventory`、`mineWood`、`killCow`、`diamonds`、`blazeRod`、`diamondsToYou`、`onARail`、`ghast`、`killWither`、`killEnemy`、`snipeSkeleton`、`portal`、`theEnd`、`overpowered`。其中物品栏打开事件是否覆盖自身背包、反弹火球是否保留玩家归属，仍需目标客户端验证。其余 20 项需要玩法脚本确认真实行为后接入，完整规则及保守跳过的情况见 [scripts/INTEGRATION.md](./scripts/INTEGRATION.md)。每项准确条件见 [data/achievements.mjs](./data/achievements.mjs) 的 `criterionDescription`；原版显示说明可能比真实条件简略。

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
- 窗口随视口伸展，四周距屏幕至少 8 像素，最大 512×304；地图最大 504×280，左右及下边框各 4 像素。网页逻辑视口 400×300。保留原图坐标、24 像素网格与 26×26 节点框，使用薄像素边框与详情卡。
- 平面物品和节点框使用原始贴图；方块图标依据原模型/材质软件投影，光栅化可能有差异。背景以原纹理固定重建，原 Java 版会受玩家种子影响；金苹果没有动画附魔光泽。
- `npm test` 覆盖图结构/图标、编译诊断、布局、裁剪、详情交互、拖动语义、正式模式隔离、存档及触发器；`check:scripts` 检查游戏入口依赖图，`build` 检查资源引用与可打包脚本。
- 先构建再运行 `npm run test:pack`：直接读取最终归档的模块依赖、入口、界面注册表和真实表单运行时，仅模拟外部 Minecraft API。检查依赖与目标客户端及固定类型版本一致，并覆盖缺失事件、订阅/属性读取/定时器抛错、状态回应、聊天占用重试、演示隔离及关闭。它可发现源测试中的界面桩未覆盖的启动问题，仍不证明目标客户端的原生行为。
- 开发过程已验证真实 Chromium 的鼠标/触屏拖动和详情交互。尚未完成 Minecraft 国际版 PC/安卓实机验证；网页通过不能替代游戏验证。

界面入口为 `ui/achievements.screen.mjs`，正式进度服务为 `scripts/tracker.js`，游戏入口为 `scripts/index.js`。`npm run dev:inspect` 可打开框架自带检查工具；`node scripts/render-preview.mjs` 可在 `dev/` 生成静态布局预览，属于引擎渲染而非游戏截图。
