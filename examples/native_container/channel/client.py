# -*- coding: utf-8 -*-
import mod.client.extraClientApi as api
from .page import SCREEN

Base = api.GetClientSystemCls()
Proxy = api.GetUIScreenProxyCls()
Binder = api.GetViewBinderCls()
PATH = "cuiLabScripts.client.Channel"


class Client(Base):
    def __init__(self, namespace, name):
        Base.__init__(self, namespace, name)
        self.serial = 0
        self.view = None
        self.ListenForEvent(namespace, "Server", "CuiLinkReply", self, self.reply)
        self.manager = api.GetNativeScreenManagerCls().instance()
        if not self.manager.RegisterScreenProxy(SCREEN, PATH):
            raise RuntimeError("CUI proxy registration failed: " + SCREEN)

    def reply(self, data):
        view = self.view
        if view is None or data.get("ticket") != self.serial or data["revision"] <= view.revision:
            return
        view.revision = data["revision"]
        view.progress = data["progress"]
        view.caption = "%s %d  %d%%" % (data["action"], data["count"], view.progress)
        view.GetScreenNode().UpdateScreen(True)

    def Destroy(self):
        self.manager.UnRegisterScreenProxy(SCREEN, PATH)
        self.view = None


class Channel(Proxy):
    # 原生画布可能在 OnCreate 之前取第一次绑定。
    progress = 0
    revision = -1
    caption = "---"

    def OnCreate(self):
        self.revision, self.progress, self.caption = -1, 0, "---"
        self.client = api.GetSystem("CuiLab", "Client")
        self.client.serial += 1
        self.client.view = self
        self.send("read")

    def send(self, action):
        if self.client.view is self:
            self.client.NotifyToServer("CuiLink", {"ticket": self.client.serial, "action": action})

    def OnDestroy(self):
        if self.client.view is self:
            self.client.view = None

    @Binder.binding(Binder.BF_ButtonClickUp, "#cui_link_craft")
    def craft(self, args):
        self.send("craft")

    @Binder.binding(Binder.BF_ButtonClickUp, "#cui_link_start_rail")
    def rail(self, args):
        self.send("startRail")

    @Binder.binding(Binder.BF_BindString, "#cui_link_reply")
    def read_reply(self):
        return self.caption

    @Binder.binding(Binder.BF_BindInt, "#cui_link_progress")
    def read_progress(self):
        return self.progress
