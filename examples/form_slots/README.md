# 点选物品格

这是一份项目示例。CUI 提供物品格和 `tap(i)` 动作，来源、目标和确认规则都在本目录的脚本中。只想做本地单选时，直接看[槽位布局示例](../native_container/picker.mjs)。

在仓库根目录构建 CUI 后，若还没有原版贴图，运行 `node scripts/fetch-vanilla-textures.mjs` 准备预览资源。随后执行

```sh
cd examples/form_slots/preview
node ../../../bin/bedrock-cui.mjs dev
```

点第 0 格钻石，再点第 1 格放入，按相反顺序取回。再点同一个来源取消。第 3 格只读。预览复用同一个页面，用 `transfer.mjs` 的纯函数模拟服务端回复，只移动演示数据。

## 两端接入

使用本目录的 [cui.config.mjs](cui.config.mjs) 编译两端。`CuiApp.fromConfig(config)` 提供 `compile()` 和 `compileNetease()`。通过 `useSapdon` 接入国际版时用 `const { netease, ...bedrock } = config` 取出国际版表单配置，传入 `bedrock`。接入网易时传完整的 `config`。页面声明四个固定槽，动作 `tap(i)` 只带槽号。不要把预览配置打进正式包。

- 国际版导入项目生成的 `cui.generated.js` 后，调用 [openTray(player)](bedrock.mjs)。每次打开都创建独立的演示快照。提交动作后表单重新打开。
- 网易用 `compileNetease()`，把 [netease.py](netease.py) 放在生成的 `demo/client/tray.py` 旁，注册其中的 `Tray` 子类。按[网易画布教程](../../docs/guide/netease.md)打开后调用 `view.bind_sender(send_slot)`。传入的函数接收一个整数，由项目发给服务端。服务端引入 [transfer.py](transfer.py)，用自己的快照执行 `patch = tap_slot(snapshot, index)`，再执行 `snapshot.update(patch)` 并回传结果。收到本次请求的回包后调用 `view.apply_result(patch)`。拒绝或超时也要结束等待，旧会话的回包应丢弃。

示例没有网络层，也不写玩家库存。实际接入请在服务端核对玩家、会话、库存版本、槽位限制和叠放规则。需要游戏原生拖拽或分堆时见[原生容器](../../docs/guide/container.md)。
