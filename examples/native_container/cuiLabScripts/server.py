# -*- coding: utf-8 -*-
import mod.server.extraServerApi as api
from .page import SCREEN, SLOTS

Base = api.GetServerSystemCls()
factory = api.GetEngineCompFactory()


class Server(Base):
    def __init__(self, namespace, name):
        Base.__init__(self, namespace, name)
        self.sessions = {}
        self.serial = 0
        self.ListenForEvent(namespace, "Client", "CuiScreen", self, self.screen)
        for event, handler in (
                ("ServerItemTryUseEvent", self.use), ("DelServerPlayerEvent", self.leave),
                ("PlayerTryPutCustomContainerItemServerEvent", self.guard)):
            self.ListenForEvent(api.GetEngineNamespace(), api.GetEngineSystemName(), event, self, handler)

    def use(self, data):
        item = data["itemDict"]
        if not data.get("cancel") and (item.get("newItemName") or item.get("itemName")) == "minecraft:stick":
            data["cancel"] = True
            self.open(data["playerId"])

    def open(self, player):
        if player in self.sessions:
            return None
        self.serial += 1
        ticket = self.serial
        self.sessions[player] = (ticket, "waiting")
        try:
            factory.CreateGame(api.GetLevelId()).AddTimer(10, self.expire, player, ticket)
            self.NotifyToClient(player, "CuiPrepare", {"ticket": ticket, "screen": SCREEN})
        except Exception:
            self.sessions.pop(player, None)
            raise
        return ticket

    def expire(self, player, ticket):
        current = self.sessions.get(player)
        if current and current[0] == ticket and current[1] != "ready":
            del self.sessions[player]

    def screen(self, data):
        # 玩家身份只取引擎附加的 __id__。回执只控制界面状态，不能据此发放物品。
        player, ticket = data["__id__"], data.get("ticket")
        current = self.sessions.get(player)
        if not current or current[0] != ticket or data.get("screen") != SCREEN:
            return
        phase = data.get("phase")
        if phase == "armed" and current[1] == "waiting":
            self.sessions[player] = (ticket, "opening")
            try:
                items = factory.CreateItem(player)
                # 所有独立容器共享 108 格。遇到遗留物就拒绝，绝不清空或导入。
                if any(items.GetPlayerUIItem(player, i, True, True) is not None for i in range(108)):
                    self.expire(player, ticket)
                    return
                # 自定义标题由 JSON 绘制。用唯一的描述区分物品事件，返还只交给引擎。
                if not factory.CreatePlayer(player).OpenNeteaseContainer(SCREEN, SCREEN, True):
                    self.expire(player, ticket)
            except Exception:
                self.expire(player, ticket)
                raise
        elif phase == "ready" and current[1] == "opening":
            self.sessions[player] = (ticket, "ready")
        elif phase == "closed" and current[1] in ("opening", "ready"):
            del self.sessions[player]

    def guard(self, data):
        # 拒绝放入未画出的空格。不要取消引擎关窗时的移除操作。
        if data.get("collectionType") == "netease_ui_container" and data.get("collectionName") == SCREEN:
            if not 0 <= data["collectionIndex"] < SLOTS:
                data["cancel"] = True

    def leave(self, data):
        self.sessions.pop(data["id"], None)

    def read(self, player, ticket, slot):
        if self.sessions.get(player) != (ticket, "ready"):
            raise RuntimeError("container not ready")
        if type(slot) is not int or not 0 <= slot < SLOTS:
            raise IndexError(slot)
        return factory.CreateItem(player).GetPlayerUIItem(player, slot, True, True)

    def put(self, player, ticket, slot, item):
        # 只允许服务端提供的新物品。空槽才写入，不覆盖或删除玩家物品。
        if self.read(player, ticket, slot) is not None or slot == 50:
            return False
        if not item or item.get("count", 0) <= 0 or (item.get("newItemName") or item.get("itemName")) in (None, "", "minecraft:air"):
            return False
        return factory.CreateItem(player).SetPlayerUIItem(player, slot, item, True, True)

    def Destroy(self):
        self.sessions.clear()
