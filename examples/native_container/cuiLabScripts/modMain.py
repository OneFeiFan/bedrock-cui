# -*- coding: utf-8 -*-
from mod.common.mod import Mod


@Mod.Binding(name="CuiLab", version="1.0.0")
class CuiLab(object):
    @Mod.InitServer()
    def init_server(self):
        import mod.server.extraServerApi as api
        api.RegisterSystem("CuiLab", "Server", "cuiLabScripts.server.Server")

    @Mod.InitClient()
    def init_client(self):
        import mod.client.extraClientApi as api
        api.RegisterSystem("CuiLab", "Client", "cuiLabScripts.client.Client")
