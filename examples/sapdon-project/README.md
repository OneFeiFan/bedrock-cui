# 在 SAPDon 项目中打开两页小书

在仓库中按[示例索引](../README.md)准备贴图。进入本目录，运行 `node ../../bin/bedrock-cui.mjs dev`，点击右下角的「下一页」和「上一页」。两页共用一个表单，翻页留在客户端。

## 接入已有项目

这个目录展示接入文件。项目的 `mod.info`、`build.config` 和依赖沿用已有 SAPDon 工程。国际版的最低游戏版本为 26.70。

1. 将 [book.screen.mjs](ui/book.screen.mjs) 放进项目的 `ui` 目录。把 `book` 加到 [cui.config.mjs](cui.config.mjs) 的 `screens`。把 `textures` 换成项目自己的预览资源目录，游戏内直接用原版贴图。
2. 参照 [main.mjs](main.mjs)，在 `registry.submit()` 前调用 `useSapdon`。已有注册表可以继续使用。
3. 参照 [scripts/index.js](scripts/index.js)，导入构建生成的 `cui.generated.js`，再通过 `book.open(player, { reader: player.name })` 传入玩家名。
4. 在项目中执行 `npx sapdon compile`。加载附加包后，使用书或由玩家执行 `/scriptevent cui:book` 打开界面。第一行会显示玩家名。

完整的构建设置见 [SAPDon 接入指南](../../docs/guide/sapdon.md)。
