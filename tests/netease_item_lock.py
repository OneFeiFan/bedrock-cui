import sys
from copy import deepcopy

exec(sys.stdin.read())
pos = (3, 5, 7)
source = dict(newItemName="demo:tool", newAuxValue=0, count=1, durability=12, extraId="test",
              userData={"origin": {"__type__": 3, "__value__": 42}})


class Items:
    size = 3
    item = deepcopy(source)
    writes = 0
    status = "ok"

    def GetContainerSize(self, at, dim):
        assert (at, dim) == (pos, 1)
        return self.size

    def GetContainerItem(self, at, index, dim, tags):
        assert (at, index, dim, tags) == (pos, 2, 1, True)
        return self.item

    def SpawnItemToContainer(self, value, index, at, dim):
        assert (at, index, dim) == (pos, 2, 1)
        self.writes += 1
        if self.status == "ok":
            self.item = value
        return self.status != "fail"


items = Items()
slots = BlockSlots(items, pos, 1)
assert slots.setItemLocked(2, True)
assert items.item["userData"]["minecraft:item_lock"] == {"__type__": 1, "__value__": 1}
assert not slots.setItemLocked(2, True)
assert slots.setItemLocked(2, False)
assert not slots.setItemLocked(2, False)
assert items.item == source and items.writes == 2


def rejected(index=2, locked=True, error=ValueError):
    try:
        slots.setItemLocked(index, locked)
    except error:
        return
    raise AssertionError("unexpected success")


for i in (-1, 3, 1.5, True):
    rejected(i)
rejected(locked=1)
items.item["userData"]["minecraft:item_lock"] = {"__type__": 1, "__value__": 2}
rejected(locked=False)
items.item = None
rejected()
items.item = deepcopy(source)
items.size = 4
rejected()
assert items.writes == 2
items.size = 3
for items.status in ("fail", "ignored"):
    rejected(error=RuntimeError)
    assert items.item == source
