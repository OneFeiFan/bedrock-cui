# -*- coding: utf-8 -*-
# 与构建生成的 demo/client/materials.py 放在同一目录。
from .materials import CuiScreen


class MaterialPanel(CuiScreen):
    def Create(self):
        self.SetCuiData({'title': '材料', 'capacity': 4})
        self.show_cells([{'text': '3', 'icon': 'minecraft:chest'}, None,
                         {'text': '8', 'icon': 'textures/items/apple'}])

    def show_cells(self, cells):
        # 项目确认后的完整列表。保留空位，进度条只统计有物品的格子。
        visible = cells[:4]
        self.PatchCuiData({'cells': visible, 'amount': sum(1 for cell in visible if cell)})

    def OnAction(self, name, args):
        if name == 'pick':
            self.PatchCuiData({'title': '槽号 %d' % args[0]})
