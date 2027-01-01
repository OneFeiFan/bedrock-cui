# -*- coding: utf-8 -*-
# 仅回显每位玩家的测试数据。客户端报告不代表玩家有机器权限。
import mod.server.extraServerApi as api

Base = api.GetServerSystemCls()


class Server(Base):
    def __init__(self, namespace, name):
        Base.__init__(self, namespace, name)
        self.clients = {}
        self.game = api.GetEngineCompFactory().CreateGame(api.GetLevelId())
        self.ListenForEvent(namespace, "Client", "CuiLink", self, self.receive)
        self.ListenForEvent(api.GetEngineNamespace(), api.GetEngineSystemName(),
                            "DelServerPlayerEvent", self, self.leave)

    def leave(self, data):
        self.clients.pop(data["id"], None)

    def receive(self, data):
        player, action = data["__id__"], data.get("action")
        ticket = data.get("ticket")
        if type(ticket) is not int or ticket < 1 or action not in ("read", "craft", "startRail"):
            return
        state = self.clients.get(player)
        if action == "read":
            if state is None:
                state = self.clients[player] = dict(revision=0, progress=0, count=0, action="read")
            elif ticket < state["ticket"]:
                return
            state["ticket"] = ticket
        elif not state or state["ticket"] != ticket:
            return
        else:
            state["count"] += 1
            state["action"] = action
        if action == "startRail" and state["progress"] in (0, 100):
            state["progress"] = 0
            self.step(player, state)
        else:
            self.reply(player, state)

    def step(self, player, state):
        if self.clients.get(player) is not state:
            return
        state["progress"] += 5
        self.reply(player, state)
        if state["progress"] < 100:
            self.game.AddTimer(0.5, self.step, player, state)

    def reply(self, player, state):
        state["revision"] += 1
        self.NotifyToClient(player, "CuiLinkReply", dict(state))
