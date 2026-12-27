# -*- coding: utf-8 -*-
from .tray import CuiScreen


class Tray(CuiScreen):
    # PushScreen 返回实例后传入项目的发送函数。客户端只发送槽号。
    send_slot = None
    pending = False

    def bind_sender(self, send_slot):
        self.send_slot = send_slot

    def OnAction(self, name, args):
        if name == "tap" and self.send_slot is not None and not self.pending:
            self.pending = True
            try:
                self.send_slot(args[0])
            except Exception:
                self.pending = False
                raise

    def apply_result(self, patch):
        self.PatchCuiData(patch)
        self.pending = False
