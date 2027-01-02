"""Execute the sample pack and generated bindings against a small offline ModSDK stub."""
import builtins
import sys
from types import ModuleType

sys.path.insert(0, sys.argv[1])
builtins.unicode = str
listeners = {}
timers = []
opens = []
items = {}
writes = []


class System:
    def __init__(self, namespace, name, *args):
        self.name = name

    def ListenForEvent(self, ns, system, event, instance, callback):
        listeners[system, event] = callback

    def NotifyToClient(self, player, key, data):
        assert player == 'p'
        listeners['Server', key](data)

    def NotifyToServer(self, key, data):
        listeners['Client', key](dict(data, __id__='p'))


class Engine:
    accept = True

    def CreateItem(self, player):
        assert player == 'p'
        return self

    CreatePlayer = CreateItem

    def CreateGame(self, level):
        return self

    def AddTimer(self, delay, callback, *args):
        timers.append(lambda: callback(*args))

    def OpenNeteaseContainer(self, name, description, auto_return):
        opens.append((name, description, auto_return))
        return self.accept

    def GetPlayerUIItem(self, player, index, userdata, netease):
        assert userdata is True and netease is True and 0 <= index < 108
        return items.get(index)

    def SetPlayerUIItem(self, player, index, item, need_back, netease):
        assert need_back is True and netease is True and item
        writes.append(index)
        items[index] = item
        return True


class Binder:
    BF_BindString = BF_BindInt = BF_BindFloat = BF_BindBool = BF_ButtonClickUp = 1

    @staticmethod
    def binding(*args):
        return lambda func: func


def module(name):
    m = sys.modules[name] = ModuleType(name)
    if '.' in name:
        parent, attr = name.rsplit('.', 1)
        setattr(sys.modules[parent], attr, m)
    return m


engine = Engine()
module('mod')
for side in ['client', 'server']:
    module('mod.' + side)
    api = module('mod.' + side + '.extra' + side.title() + 'Api')
    api.GetEngineCompFactory = lambda: engine
    api.GetEngineNamespace = api.GetEngineSystemName = lambda: 'engine'
    api.GetLevelId = lambda: 'level'
    api.GetClientSystemCls = api.GetServerSystemCls = api.GetScreenNodeCls = lambda: System
    api.GetViewBinderCls = lambda: Binder

# Import the packaged entry point and resolve the registered class paths.
import importlib


class Mod:
    @staticmethod
    def Binding(**kwargs):
        return lambda cls: cls

    @staticmethod
    def InitServer():
        return lambda fn: fn

    InitClient = InitServer


systems = {}


def register(namespace, name, path):
    module_name, cls = path.rsplit('.', 1)
    systems[name] = getattr(importlib.import_module(module_name), cls)(namespace, name)


module('mod.common')
module('mod.common.mod').Mod = Mod
for side in ('client', 'server'):
    sys.modules['mod.' + side + '.extra' + side.title() + 'Api'].RegisterSystem = register
from cuiLabScripts.modMain import CuiLab
main = CuiLab()
main.init_server()

if '--channel' in sys.argv:
    from cuiLabScripts.page import SCREEN
    assert SCREEN == 'cui_container_lab_bench.screen'
    proxies = {}
    api = sys.modules['mod.client.extraClientApi']
    api.GetSystem = lambda ns, name: systems[name]
    api.GetUIScreenProxyCls = lambda: System
    api.GetNativeScreenManagerCls = lambda: engine
    engine.instance = lambda: engine
    engine.RegisterScreenProxy = lambda screen, path: proxies.setdefault(screen, path)
    engine.UnRegisterScreenProxy = lambda screen, path: proxies.pop(screen)
    System.GetScreenNode = lambda self: self
    System.UpdateScreen = lambda self, force: None
    main.init_client()
    server, client = systems['Server'], systems['Client']
    path, name = proxies[SCREEN].rsplit('.', 1)
    proxy = getattr(importlib.import_module(path), name)
    first = proxy(SCREEN, None)
    first.OnCreate()
    assert first.read_reply() == 'read 0  0%' and not timers
    first.craft({})
    assert first.read_reply() == 'craft 1  0%' and not timers
    first.rail({})
    assert first.read_reply() == 'startRail 2  5%' and len(timers) == 1
    stale = dict(server.clients['p'])
    first.OnDestroy()
    timers.pop()()
    assert first.read_progress() == 5
    next_view = proxy(SCREEN, None)
    next_view.OnCreate()
    client.reply(dict(stale, revision=999))
    client.reply(dict(server.clients['p'], progress=95, revision=1))
    first.craft({})
    server.receive(dict(__id__='p', ticket=1, action='read'))
    server.receive(dict(__id__='p', ticket=1, action='craft'))
    assert next_view.read_reply() == 'startRail 2  10%'
    other = []
    send = server.NotifyToClient
    server.NotifyToClient = lambda player, key, data: other.append((player, data))
    server.receive(dict(__id__='q', ticket=1, action='read'))
    server.receive(dict(__id__='q', ticket=1, action='craft'))
    server.NotifyToClient = send
    assert [p for p, _ in other] == ['q', 'q']
    assert other[-1][1]['count'] == 1 and other[-1][1]['progress'] == 0
    server.leave(dict(id='q'))
    assert next_view.read_reply() == 'startRail 2  10%'
    for percent in range(15, 101, 5):
        timers.pop()()
        assert next_view.read_progress() == percent
    assert not timers and not opens and not writes
    next_view.rail({})
    server.leave(dict(id='p'))
    timers.pop()()
    assert not timers and not server.clients
    client.Destroy()
    assert not proxies
    print('channel ok')
    sys.exit(0)

main.init_client()
from cuiLabScripts.page import SCREEN, SLOTS

assert SCREEN == 'cui_ui_container_lab_bench.screen' and SLOTS == 15
server, client = systems['Server'], systems['Client']
screen = {'screenDef': SCREEN}
stick = {'itemName': 'minecraft:stick', 'count': 2}


def denied(ticket, index=0, error=RuntimeError):
    try:
        server.read('p', ticket, index)
    except error:
        return
    raise AssertionError('unexpected slot access')


items[107] = stick
server.open('p')
assert not opens and not server.sessions and items[107] == stick
items.clear()
engine.accept = False
server.open('p')
assert not server.sessions and not writes
engine.accept = True
ticket = server.open('p')
assert opens[-1] == (SCREEN, SCREEN, True)
assert server.open('p') is None
denied(ticket)
client.push({'screenDef': 'another.screen'})
denied(ticket)
timers[-1]()
assert not server.sessions
use = {'playerId': 'p', 'itemDict': stick}
listeners['engine', 'ServerItemTryUseEvent'](use)
assert use['cancel']
current = client.ticket
client.push(screen)
timers[-1]()
server.screen({'__id__': 'p', 'phase': 'closed', 'ticket': ticket, 'screen': SCREEN})
server.screen({'__id__': 'p', 'phase': 'closed', 'ticket': current, 'screen': 'other.screen'})
client.pop({'screenDef': 'another.screen'})
denied(ticket)
for index in (-1, 15, True, 1.5):
    denied(current, index, IndexError)
assert server.read('p', current, 14) is None
assert server.put('p', current, 14, stick)
assert not server.put('p', current, 14, stick)
assert not server.put('p', current, 0, None)
assert server.read('p', current, 14) == stick
for name, cancelled in [(SCREEN, True), ('different', False)]:
    event = dict(collectionType='netease_ui_container', collectionName=name, collectionIndex=15)
    server.guard(event)
    assert event.get('cancel', False) == cancelled
client.pop(screen)
client.pop(screen)
denied(current)
assert not server.sessions and writes == [14] and items[14] == stick
server.open('p')
assert not server.sessions  # engine has not yet returned the item
items.clear()
last = server.open('p')
client.push(screen)
server.leave({'id': 'p'})
denied(last)
client.pop(screen)
assert not server.sessions and writes == [14]

from demo.client.netease import Tray
from transfer import tap_slot
from demo.client.tray import _DEFAULTS

view = Tray('demo', 'tray', {})
sent = []
view.bind_sender(sent.append)
state = dict(_DEFAULTS)
for i, expected in [(1, -1), (0, 0), (0, -1), (0, 0), (1, -1), (1, 1), (0, -1), (3, -1)]:
    before = view._cui_value('cells', None)
    getattr(view, '_press_%d' % i)({})
    view._press_2({})
    assert sent == [i] and view._cui_value('cells', None) == before
    patch = tap_slot(state, sent.pop())
    state.update(patch)
    view.apply_result(patch)
    assert view._cui_value('selected', None) == expected
    assert view._cui_value('cells', None) == state['cells']
    if i == 1 and 'cells' in patch:
        assert state['cells'][0] is None and state['cells'][1]['text'] == '3'
assert state['cells'] == _DEFAULTS['cells'] and not sent

from demo.client.MaterialPanel import MaterialPanel

panel = MaterialPanel('demo', 'materials', {})
panel.Create()
assert panel._cui_value('amount', None) == 2
assert panel._cui_value('capacity', None) == 4
assert panel._cui_value('cells', 1) is None
panel._press_1({})
assert panel._cui_value('title', None) == '槽号 1'
panel.show_cells([None, {'text': '4', 'icon': 'minecraft:chest'}])
assert panel._cui_value('amount', None) == 1
assert panel._cui_value('cells', 1)['text'] == '4'
assert panel._cui_value('title', None) == '槽号 1'
print('slots ok')
