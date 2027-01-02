# 更新记录

## 未发布

- 手册按页面选择、项目配置、交互和平台接入重新编排。用 `npm run example -- 目录名` 启动源码示例，组件参考列出设置参数和原生槽位用法。

- 在 `containers` 里登记原生页面，项目编译、Sapdon 构建和浏览器预览共用配置。用 `compileContainers(target)` 单独取得方块配置和独立容器信息。
- 普通页面可直接接收 `reactive()` 对象。脚本修改字段和列表后按原有策略更新页面。`ItemCell` 与 `ItemRenderer` 共用贴图和原生图标的切换逻辑。

- `CuiApp` 在选定目标后构建页面。只编译网易画布时跳过国际版表单和 JS 状态初始化。两端共用字段与动作校验，`actions` 独立于 `methods`。预览日志显示共用动作的接收位置和国际版后台更新策略。

- **内测接口调整**。行内图标统一从 `bedrock-cui` 导入 `icon`，原 `InlineIcon.of(texture, size, gap)` 改为 `icon(texture, size, gap)`。根入口不再导出底层编译、布局求值、字形解析和运行时注入等实现。构建项目使用 `bedrock-cui/node` 的 `CuiApp`，编译单个网易画布使用 `bedrock-cui/netease` 的 `compileNeteaseScreen`。见[根入口清单](docs/guide/reference/api-core.md)和[示例索引](docs/guide/examples/choose.md)。

- 两端共用 `defineUI`、`Tabs` 和 `local`。网易携带版可调整动作与进度条顺序，编译器仍检查槽号、参数和字段。修复按钮转换丢失禁用条件、预览读取开关时丢失数据槽的问题。
- 新增 `ItemRenderer`、`ItemCell` 和行内 `icon()`，支持附加包物品、原生编号、动态贴图和数量。国际版可配置 `items` 或运行时解析物品名。
- 网格支持跨格、间距和自动补行。`Row` 支持换行，`Flow` 可跳过空项并保留原槽号。新增按钮样式和数值进度条。
- 国际版可用信号、`patch` 和 `updates` 合并更新，支持 `RichText` 和可选的重复模板合并。网易画布新增 `PatchCuiData`。浏览器预览可切换布局、检查控件和更新数据。
- 更新开发手册、入门模板和示例，补充公共接口的类型检查及跨端回归。

## 0.26.5（2026-12-08）

- 旧成就示例升级至 1.1.4：34 项详情改用客户端 Tabs / Link，在同一表单内打开与收起，保留背景与地图累计拖动位置；卡片接住点击与拖动，右上角关闭符号仍可用。成就原条件、14 项检测器、20 项可信接口、存档键及稳定 API 依赖不变。
- 修复界面构建替换 Button / Link 时丢失显式控件名称的问题；客户端 Link 的常驻外观保留在开关输入子树内，避免预览中图标遮挡链接、无法点击。
- 示例测试使用真实 mountPreview 的指针与开关处理，断言详情操作无表单提交、显示次数不增加、鼠标与触摸拖动位移不复位，并检查最终归档中的原生开关。真正的服务端刷新仍会重开表单；新版原生交互尚待 Minecraft 客户端复测。

## 0.26.4（2026-12-07）

- 旧成就示例升级至 1.1.3：根据客户端内容日志，将行为包的 `@minecraft/server` 依赖从不可用的 2.11.0 改为该客户端实际提供的稳定 2.10.0，修复脚本上下文创建失败、所有命令均无包内回应的启动阻断。无需开启测试版 API；成就原条件及检测器保持不变。
- 示例开发类型同步固定为 server 2.10.0、server-ui 2.0.0；构建从同一配置生成清单并校验已安装类型版本，防止类型检查与包声明脱节。新增最终归档的依赖兼容回归检查。
- 此次已取得实际客户端的模块版本错误日志；修正后的包仍需客户端重进世界复测，模拟宿主不能证明游戏中的显示效果。

## 0.26.3（2026-12-07）

- 旧成就示例升级至 1.1.2：先注册打开/诊断命令，再初始化检测器与指南针入口。各项事件读取、订阅与矿车定时器分别保护，某项初始化失败不再阻断其他入口；不可用检测器明确停用，不改变原始成就条件。
- 新增 `/scriptevent legacy:status`，回复构建时注入的真实包版本、命令接收确认、初始化失败项及存档读取状态；诊断不打开界面、不修改存档。
- 新增 9 项直接加载最终 `.mcaddon` 行为脚本的集成测试，覆盖真实界面注册与表单运行时、启动故障隔离、聊天占用重试、损坏存档演示及关闭行为，并接入 CI。测试只模拟 Minecraft 宿主 API，尚未完成游戏实机复测，也尚未取得用户客户端的启动异常日志。

## 0.26.2（2026-12-07）

- 旧成就示例升级至 1.1.1：针对拾取木头时报告的 `TypeError: value is not iterable`，拾取与丢弃事件改为按长度、索引读取物品列表，不再依赖原生集合的迭代器或数组方法。保留真实拾取、原树种、前置成就及钻石投掷者归属规则。
- 事件错误补充具体订阅名称及调用栈；缺失或损坏的物品列表明确报错，不覆盖存档或改用背包持有推断。
- 新增 4 项回归测试，覆盖无可用迭代器的木头拾取、多物品拾取、钻石投掷/赠送及异常数据诊断。模拟宿主复现与验证通过；用户所报客户端的具体触发点仍需新版调用栈或实机复测确认。

## 0.26.1（2026-12-07）

- 网页预览内置 `Texture.SOLID` 的纯色绘制，独立预览无需另行提供白色贴图；保留调用方贴图覆盖、着色和透明度。修复薄边框及连接线显示缺失贴图的问题。
- 修复网页预览点击 `Close` 或在按钮方法中调用 `this.close()` 后缺少关闭通知的问题，宿主现在能够同步隐藏界面；普通刷新不会误报关闭。
- 旧成就示例升级至 1.1.0：使用稳定 `@minecraft/server` 2.11.0，新增 9 项原条件事件处理器，保留其余 20 项的可信接入点；物品栏及反弹火球的原生事件表现仍待实机确认。
- 成就窗口随视口扩大，最大 512×304，地图边框缩至 4 像素；移除方向、归位、全图、完成、演示授予及详情导航按钮，只保留右上角关闭符号。
- 打开命令统一为 `/scriptevent legacy:open` 与 `/scriptevent legacy:preview`；补充空消息入口、真实拾取与钻石归属、矿车位移、凋灵附近玩家及界面交互回归检查。

## 0.26.0（2026-12-07）

### 新增

- `Draggable`：客户端拖动容器，`dragDirection` / `setDragDirection()` 支持双轴、水平、垂直与关闭拖动；`dragContained` / `setDragContained()` 可限制累计拖动位移。子按钮与开关优先处理点击。
- 浏览器预览模拟本地累计位移，`mountPreview()` 返回的 `resetDrags()` 可清除拖动状态；新增拖动指南与测试书对照页面。
- 拖动位移与 `offset` 独立，服务端重开界面后丢失。国际版客户端的鼠标与触摸行为尚待真机确认。
- 预览计算 `enabled` 时读取当前集合项作用域，确保动态开关拖动能力时能正确启用与禁用。
- `examples/legacy_achievements`：Java 1.11.2 的 34 项旧版成就示例，包含可拖动地图、原版文案与依赖图、玩家存档、5 项自动检测和 29 项可信玩法事件接入点。提供网页预览、资源准备脚本及可重复构建的 `.mcaddon`；原条件与实机验证范围见示例 README。

## 0.25.0

### 不兼容的变化

- 删除计时 HUD（`defineTimerHud`、`TimerHud`、`EventProgressBar`、`CuiConfig.timerHuds`、`bedrock-cui/runtime/timers`）、数值帧与事件计时器（`LiveBar`、`LiveFrame*`、`EventTimerSender` 等），以及倒计时 `Countdown` 与 `timerEndRefresh`。计时显示只保留 `ProgressBar`。

- 底层接口移出公开入口 `bedrock-cui`：`form`、`FormButton`、`FormGate`、`buttonPayload`、`CollectionItem`、`Pages`、`serverForm` / `serverTitle`，以及翻页的标记函数（`pagingButtons` 等）；`bedrock-cui/web` 的 `ServerPagesPreview`。
  删除 `bedrock-cui/runtime/server-pages`（`ServerPagesForm`、`lockCamera`、`showForm`）。
  界面请用界面文件编写：数据用 props，按钮用 `new Button().onClick()`，多页用 `Router`，客户端切换用 `Tabs`。
  它们仍在 `bedrock-cui/internal`（`ServerPagesForm` 在 `bedrock-cui/internal/server-pages`）中，供框架内部与测试使用，不出现在手册中，也不保证稳定。

### 不兼容的改动

- 构建与打包完全交给 sapdon：移除 `CuiApp.build()`、`Addon`、`PackFiles`。新建项目用 `bedrock-cui create`，已有的 sapdon 项目用 `useSapdon(config, { GRegistry, UISystemRegistry })`。
- 需要 Node.js 22.12 或更高版本（sapdon 4 用到了 `JSON.rawJSON`）。
- 移除参数对象写法：各控件只接受位置参数（`new Label('文字')`、`new Grid(3, 2)`），其余属性用 `setXxx()` 或 `set({ … })`；
  `pages.page()`、`link()`、`blocker()` 不再接受选项对象（改为返回控件后链式设置），`toggleOptions()` 删除；`ImageOptions` 等选项接口删除。
- 移除别名 `setGridPosition()`（用 `setGridPos()`）与 `Paragraph.scale`（用 `fontScale`）。

### 新增

- 命令行 `bedrock-cui create`、`dev`、`build`；项目配置 `defineConfig()`（`cui.config.mjs`），界面可写成 `{ build, routed }`。
- `form.buttonTexture`：图片显示表单按钮的图标，可显示任意已加载的贴图。
- `form.button(n)`：表单的第 n 个按钮，返回读取该按钮内容的容器（代替 `new CollectionItem('form_buttons', n)`）。
- 界面文件 `defineUI({ id, props, state, computed, methods, onOpen, onUpdate, onClose, page })`：一个界面的数据、逻辑与页面写在一个文件中；
  页面函数只接收使用者定义的名字（props、state、computed 的值与 methods 的方法），返回一个 `Page`；props 显式声明 `{ type, default }`；
  `new Button().onClick(方法, …参数)` 显式绑定，`new Close()` 关闭界面；深层响应式；逻辑中 `this.mc` 即 `@minecraft/server`；
  事件 `this.emit()` / `界面.on()`；定时器 `this.setInterval()` / `this.setTimeout()`；状态变化时合并刷新。
- 多页与选项卡是同一种写法：页面中放 `Router`（服务端切换）或 `Tabs`（客户端切换），用 `Link`、`Back`、`Prev`、`Next` 跳转；
  跳转元素自己找到所属的页面组，无处可去时自动隐藏，跳转后新页中动作相同的按钮获得焦点（鼠标不动也能连续点击）。
- 动画 `Anim`（alpha、offset、size、color、clip、wait；then、loop、setEasing），任何控件 `setAnims()`。
- `bedrock-cui create` 的模板改用界面文件。
- 浏览器预览：`bedrock-cui dev` 运行界面的逻辑（点击、状态、翻页、定时器；事件与聊天消息写进日志）；预览播放动画。
- 静态检查：带动画的文字不报 `text-overlap`；新规则 `decimal-arith`。`checkScripts()` 支持项目目录（原地检查 `scripts/`）。
- 表达式：`gte` / `lte` 编译为 `not <` / `not >`（`>=` 作为 `and` 的一边时游戏解析出错）；常量表达式编译为固定值。
- `Texture.SOLID` 未指定 `setKeepRatio()` 时拉伸铺满。
- 计时显示：`Timer` 与 `ProgressBar`（`setHead()`）：数值定起点、动画匀速走、裁剪封顶，暂停、继续、重新打开后都在右端准确停下，计时期间与结束时都不刷新；位置绑定支持垂直方向。`Timer.of({ seconds, elapsed, running })` 由已有的数据构造计时器（绑定游戏中的对象）；传入的总时长与构建时不同时提示。
- 表达式：消去双重否定；同一数据的「包含」用 `or` 连接时合并为一次比较；静态检查 `text-logic` 提示游戏中结果错误的文字逻辑组合（真机 1.59.0–1.70.0），`tabs-step` 提示选项卡中的 Prev / Next；预览中绑定的运算只有整数（与游戏一致）。
- 界面文件写成紧凑的 JSON（`useSapdon` 传入 `addPacketResolver` 时；测试包的界面文件 3716 KB → 606 KB）。
- `bedrock-cui dev --game`：与游戏联动，`/connect` 后保存即构建并让游戏 `reload all`；新项目加 `npm run dev:game`。
- 行为包脚本更小：Unifont 字宽表改为游程编码（新建项目：开发模式约 200 KB，生产模式约 95 KB）。
- 手册网站：代码块复制按钮；在线示例的「代码 / 预览」标签页、修改并运行、参数滑块；「搭建界面」各章按读者反馈重写，「行内图标」并入「文字」。
- 手册：新增「界面文件」「数据（props）」「逻辑」「动画」，重写「工作原理」「快速上手」「翻页」「表达式」「脚本端」；
  底层 API（`form`、`FormButton`、`FormGate`、`CollectionItem`、`ServerPagesForm`）不再出现在手册与参考中，由界面文件代替。
- `Texture.SOLID`：内置纯白贴图，用到时构建自动写进资源包。原版的 `textures/ui/white` 四周有 2 像素黑边，不能当作纯色。
- `bedrock-cui/dom`：将控件树输出为普通网页。
- 预览（`bedrock-cui dev`）：字宽切换、缩放、控件边框；图片染色（`setColor()`）。
- 手册网站，含在线示例、组件页与 API 参考；适配手机阅读。

### 性能

- 浏览器预览：重画时复用内容没变的元素（文字画布、贴图），只更新位置、透明度与裁剪；先前每次重画（动画每一帧）都删掉全部元素、重画每一段文字。预览不在视口中时暂停动画。同一个地址的 Unifont 只下载、解析一次，页面上的多个预览共用。
- `mountPreview()` 新增 `fonts.unifontFallback`：`fonts.unifont` 是子集时，遇到子集里没有的字才加载完整字体。
- 手册网站：在线示例用只含示例用到的字的小字体（约 8 KB，代替约 920 KB 的完整字体）；预览脚本不再阻塞页面的显示；示例滚到视口附近才画。在模拟的中端手机上（CPU 降速 4 倍、4G），每页的下载量减少约 80%，首屏显示快 20%–60%，动画页空闲时的 CPU 占用由约 90% 降到 8%。

### 修复

- `checkScripts()` 支持仅复制部分运行时的精简行为包，避免缺少无关目录时复制类型失败。
- JavaScript 误将颜色字符串或非法数组传给 Image、Label 时提前报错，避免无效 color 导致白色背景。
- 刷新期间旧、新表单的异步点击与事件串行处理，避免并发修改丢失状态；一批点击完成后合并重新显示。
- 生命周期中关闭界面后不再重新显示；方法、生命周期与表单显示出错时清理实例、定时器和视角锁定。
- 关闭或替换界面时停止旧请求的 UserBusy 重试，避免旧表单再次出现。
- 给状态赋相同的值、删除不存在的属性不再刷新；推迟的刷新在关闭时取消。
- 手册中残留的旧组件与分页示例改为当前公开接口，修复文档检查及 API 生成失败。
- `set({ name })` 没有改变控件的名字（`name` 是字段，先前只写进了内部属性）。
- 使用字形图标时，第一次构建的包缺少字形图。
- 预览中的界面会盖住宿主页面的元素（`z-index`）。

0.25.0 之前的变化见 [docs/DESIGN.md](docs/DESIGN.md)。
