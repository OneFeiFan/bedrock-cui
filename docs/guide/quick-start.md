# 快速上手

先打开一张活动公告，试试两种点击。点“查看行程”只切换当前内容，点“报名”才通知脚本。接着把这张公告加到自己的项目里。

## 运行仓库里的示例

本手册使用源码中的内测 API。准备 Node.js 24，在 [bedrock-cui 仓库](https://github.com/OneFeiFan/bedrock-cui)根目录运行以下命令。已安装依赖、构建并准备好贴图时，只需最后一行。

```sh
npm ci
node scripts/fetch-vanilla-textures.mjs
npm run example -- notice_board
```

`npm ci` 会自动编译框架。改动框架源码后用 `npm run build` 更新。打开终端显示的地址。首次运行可能需要下载预览字体。选择 `cui_ui:notice`，按顺序试三次。

1. 点击“查看行程”，简介换成两行行程和雨天提示。点击“返回简介”，页面保持打开。
2. 点击“报名”，在日志里找到 `join`。预览没有连接报名服务，所以还会显示报名按钮。
3. 在右侧“页面数据”勾选 `joined`，点“更新数据”。原来的按钮位置变为“已报名”。这一步模拟项目回传确认。

打开[公告源码](../../examples/notice_board/cui.config.mjs)，修改 `title` 的默认值并保存。预览会重新加载。用 `Ctrl+C` 结束预览，再运行 `npm run example` 可列出全部示例名。

如果你需要真实背包，改运行 `npm run example -- native_container`。左侧选择普通页可以点选材料，选择“容器 · lab_bench”可以核对槽号。进游戏测试拖放见[构建容器示例](container.md#先运行示例)。

## 写一张自己的公告

下面是公告的精简版。把它保存成项目的 `ui/notice.screen.mjs`。没有项目时可以先在手册网站点“预览”，稍后再创建项目。

```js preview=notice 244x120
import { Button, ButtonStyle, Color, Image, Label, Page, Size, Texture, defineUI, local } from 'bedrock-cui'

const style = new ButtonStyle({ default: Color.hex('#437043'), hover: Color.hex('#28652c') })

const notice = defineUI({
    id: 'cui_ui:notice',
    props: {
        title: { type: String, default: '村庄夜游' },
        joined: Boolean,
    },
    actions: ['join'],
    page({ title, joined, join }) {
        const expanded = local(false)
        return new Page().setSize(202, 88).add(
            new Image(Texture.SOLID).setColor(Color.hex('#343434')).setSize(Size.full()),
            new Label(title).setRect(12, 10, 178, 12),
            new Label('沿河岸走到山顶').setRect(12, 31, 178, 12).setVisible(expanded.value.not()),
            new Label('日落前在广场集合').setRect(12, 31, 178, 12).setVisible(expanded.value),
            new Button().setRect(12, 54, 84, 22).setStyle(style).onClick(expanded.toggle).add(
                new Label('查看行程').setVisible(expanded.value.not()),
                new Label('返回简介').setVisible(expanded.value),
            ),
            new Button().setRect(106, 54, 84, 22).setStyle(style)
                .setVisible(joined.not()).onClick(join).add(new Label('报名')),
            new Label('已报名').setRect(106, 59, 84, 12).setVisible(joined),
        )
    },
})

export default notice
```

- `props` 里声明外部数据。`title` 默认显示“村庄夜游”，`joined` 默认是 `false`。
- `page` 用控件搭出界面。`setRect(x, y, width, height)` 设置左上角位置和尺寸。`setVisible` 决定哪行文字可见。
- `local(false)` 创建窗口内的开关。`expanded.toggle` 直接切换开关，关窗后状态丢弃。
- `actions` 里的 `join` 把报名交给项目。要等项目确认后再更新 `joined`。

## 创建项目

已有工程可以直接看 [Sapdon 接入](sapdon.md)或[项目配置与编译](project.md)。下面创建一个国际版示例工程。假设源码目录名为 `bedrock-cui`，在仓库根目录执行以下命令。`my_ui` 会建在仓库旁边。

```sh
node bin/bedrock-cui.mjs create ../my_ui
cd ../my_ui
npm install --install-links ../bedrock-cui
```

最后一条命令安装刚才构建的本地包。源码目录名不同时，改成实际路径。更新框架后要重新构建并更新项目依赖。模板里已有两页小书，下面保留它并添加公告。

## 登记界面

把上面的公告保存到 `my_ui/ui/notice.screen.mjs`。在 `my_ui/cui.config.mjs` 里导入公告，和小书一起登记。

```js
import { defineConfig } from 'bedrock-cui'
import book from './ui/book.screen.mjs'
import notice from './ui/notice.screen.mjs'

export default defineConfig({
    namespace: 'book',
    screens: [book, notice],
    textures: ['res'],
    preview: { viewport: [320, 200] },
})
```

在 `my_ui` 中运行 `npm run dev`。左侧应有小书和公告两个入口。如果只有小书，先检查 `screens` 是否含有 `notice`。布局出现警告时，可以在[浏览器预览](preview.md)中打开“检查控件”，对照[静态检查](lint.md)里的控件路径。

## 构建并在游戏中打开

国际版需要 **26.70 或更高版本**。下面改用书打开公告。用以下内容替换示例工程的 `scripts/index.js`，避免小书和公告同时响应同一次操作。

```js
import { world } from '@minecraft/server'
import './cui.generated.js'
import notice from '../ui/notice.screen.mjs'

const members = new Set()
notice.on('join', player => {
    members.add(player.id)
    notice.patch(player, { joined: true })
})

world.afterEvents.itemUse.subscribe(({ itemStack, source }) => {
    if (itemStack.typeId === 'minecraft:book') {
        notice.open(source, { joined: members.has(source.id) })
    }
})
```

`notice.on` 只在脚本加载时登记一次。这里用内存集合演示报名，脚本重载后集合会清空。实际项目由服务端检查条件并保存结果。`cui.generated.js` 是构建时生成的表单清单。

在 Windows 上，Sapdon 构建可能同步到游戏开发包目录。请先核对[构建设置](packaging.md)，再在 `my_ui` 运行 `npm run build`。需要 `.mcaddon` 时改用 `npm run pack`。在测试世界启用行为包和资源包，用书打开公告。报名后再次打开，应显示“已报名”。

网易版沿用同一份 `notice`，用 [OnAction 接收动作](netease.md#让客户端提供数据)并在项目确认后调用 `PatchCuiData`。持续变化的国际版数据可用 [reactive](interaction.md#脚本数据自动更新)。
