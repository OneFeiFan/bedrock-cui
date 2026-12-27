# -*- coding: utf-8 -*-
import mod.client.extraClientApi as api
from .page import SCREEN

Base = api.GetClientSystemCls()


class Client(Base):
    def __init__(self, namespace, name):
        Base.__init__(self, namespace, name)
        self.ticket = None
        self.visible = False
        self.ListenForEvent(namespace, "Server", "CuiPrepare", self, self.prepare)
        for event, handler in (("PushScreenEvent", self.push), ("PopScreenEvent", self.pop)):
            self.ListenForEvent(api.GetEngineNamespace(), api.GetEngineSystemName(), event, self, handler)

    def report(self, phase):
        self.NotifyToServer("CuiScreen", {"ticket": self.ticket, "screen": SCREEN, "phase": phase})

    def prepare(self, data):
        if self.visible or data.get("screen") != SCREEN:
            return
        self.ticket = data["ticket"]
        self.report("armed")

    def push(self, data):
        if data.get("screenDef") == SCREEN and not self.visible:
            self.visible = True
            if self.ticket is not None:
                self.report("ready")

    def pop(self, data):
        if data.get("screenDef") == SCREEN and self.visible:
            self.visible = False
            if self.ticket is not None:
                self.report("closed")
                self.ticket = None
