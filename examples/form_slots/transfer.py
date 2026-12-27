# -*- coding: utf-8 -*-
# 在服务端按发送者的快照处理一次点选，不依赖客户端模块。
def tap_slot(snapshot, index):
    cells, source = snapshot["cells"], snapshot["selected"]
    if type(index) is not int or not 0 <= index < 3:
        return {"hint": "该位置只读"}
    if index == source:
        return {"selected": -1, "hint": "已取消"}
    if source == -1:
        if not cells[index]:
            return {"hint": "空槽，请先选物品"}
        return {"selected": index, "hint": "点空位放入，点原格取消"}
    if not 0 <= source < 3 or not cells[source]:
        return {"selected": -1, "hint": "来源已变，请重选"}
    if cells[index]:
        return {"hint": "请选择空槽"}
    result = list(cells)
    result[index], result[source] = result[source], None
    return {"cells": result, "selected": -1, "hint": "已放入，可点选取回"}
