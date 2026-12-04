"""Minimal LDtk (1.5.x) project writer, used to seed levels/citlali.ldtk.

The project has two layers per level:
  Tiles     tiles layer on the tileset "Tiles" (source/images/tiles-table-16-16.png).
            LDtk tile id t (0-based) = game tile id t + 1.
  Entities  Door(name, target_room, target_door) - a resizable rect in the wall gap,
            Spawn(name)                          - feet position, pivot bottom-centre,
            Prop(img, cw, ch)                    - tree/chest/..., pivot bottom-centre;
                                                   cw/ch = collision box size, 0 = automatic,
            Creature(img, fly)                   - idle sprite, pivot bottom-centre,
            Sign(text, img)                      - readable (A); text = key in data/strings.lua,
            Pedestal(item)                       - item pickup; item = id in data/items.lua,
            Pit(rect)                            - gap: falls unless rolling across,
            Vine(rect)                           - blocks until cut with the sword,
            Enemy(img, hp)                       - wandering enemy.
          M4 cave pieces (top-left pivot, tile-aligned):
            Chest(size, item, card)              - A opens it; size small|big (resize a big one to
                                                   32 wide); gives item (id in data/items.lua) or a
                                                   Loteria card (id in data/loteria.lua),
            Block(-)                             - push block,
            Switch(flag)                         - floor plate, pressed by a block,
            Glyph(flag)                          - wakes when the flashlight beam rests on it,
            Gate(flag)                           - resizable slab that blocks until flag is given,
            Hook(-)                              - post the lazo catches,
            Winch(flag)                          - turn the CRANK next to it: the gates with the
                                                   same flag rise, then open for good.
          Boss(kind)                           - a boss (pivot bottom-centre); kind "piedra" = Piedra Grande.
          Smith(-)                             - the forge (M5): a cold shuttered stall until the copper ore is
                                                   found, then a forge with the smith standing at its left.
          Door also has an optional flag: using the door gives that flag (a shortcut).
Level field: dark (Bool) - the room is dark and needs the flashlight.

tools/ldtk_to_lua.py reads the same layout back. Keep the two in step.
NOTE: written from the LDtk JSON docs without the editor installed here; if LDtk
complains when you open the file, tell Claude what it says.
"""
import json
import uuid

T = 16
TILESET_REL = "../source/images/tiles-table-16-16.png"
TILESET_CELLS = (13, 2)  # columns, rows of the 208 x 32 tile table

UID_TILESET, UID_L_TILES, UID_L_ENT = 1, 2, 3
UID_E = {"Door": 10, "Spawn": 11, "Prop": 12, "Creature": 13, "Sign": 14, "Pedestal": 15,
         "Pit": 16, "Vine": 17, "Enemy": 18, "Chest": 19, "Block": 20, "Switch": 21,
         "Gate": 22, "Glyph": 23, "Hook": 24, "Winch": 25, "Boss": 26, "Smith": 27}
COLORS = {"Door": "#FFB703", "Spawn": "#2EC4B6", "Prop": "#8AC926", "Creature": "#E63946",
          "Sign": "#8ECAE6", "Pedestal": "#FFD166", "Pit": "#6D597A", "Vine": "#52B788",
          "Enemy": "#D00000", "Chest": "#F4A261", "Block": "#ADB5BD", "Switch": "#4CC9F0",
          "Gate": "#B5179E", "Glyph": "#FFFB8F", "Hook": "#7209B7", "Winch": "#FF9E00", "Boss": "#9D0208", "Smith": "#E85D04"}
UID_LEVEL_DARK = 900
# entity -> (default w, default h, pivotX, pivotY, resizable, fields)
ENTITY_DEFS = {
    "Door": (32, 32, 0, 0, True, [("name", "String"), ("target_room", "String"), ("target_door", "String"),
                                  ("flag", "String")]),
    "Spawn": (16, 16, 0.5, 1, False, [("name", "String")]),
    "Prop": (16, 16, 0.5, 1, False, [("img", "String"), ("cw", "Int"), ("ch", "Int")]),
    "Creature": (16, 16, 0.5, 1, False, [("img", "String"), ("fly", "Bool")]),
    "Sign": (16, 16, 0.5, 1, False, [("text", "String"), ("img", "String")]),
    "Pedestal": (16, 16, 0.5, 1, False, [("item", "String")]),
    "Pit": (24, 24, 0, 0, True, []),
    "Vine": (16, 32, 0, 0, True, []),
    "Enemy": (16, 16, 0.5, 1, False, [("img", "String"), ("hp", "Int")]),
    "Chest": (16, 16, 0, 0, True, [("size", "String"), ("item", "String"), ("card", "String")]),
    "Block": (16, 16, 0, 0, False, []),
    "Switch": (16, 16, 0, 0, False, [("flag", "String")]),
    "Gate": (16, 32, 0, 0, True, [("flag", "String")]),
    "Glyph": (16, 16, 0, 0, False, [("flag", "String")]),
    "Hook": (16, 16, 0, 0, False, []),
    "Winch": (16, 16, 0, 0, False, [("flag", "String")]),
    "Boss": (32, 32, 0.5, 1, False, [("kind", "String")]),
    "Smith": (16, 16, 0.5, 1, False, []),
}


def _field_def(uid, ident, typ):
    t = "F_" + typ
    return {
        "identifier": ident, "doc": None, "__type": typ, "uid": uid, "type": t,
        "isArray": False, "canBeNull": False, "arrayMinLength": None, "arrayMaxLength": None,
        "editorDisplayMode": "NameAndValue" if ident != "fly" else "ValueOnly",
        "editorDisplayScale": 1, "editorDisplayPos": "Above", "editorLinkStyle": "StraightArrow",
        "editorDisplayColor": None, "editorAlwaysShow": False, "editorShowInWorld": True,
        "editorCutLongValues": True, "editorTextSuffix": None, "editorTextPrefix": None,
        "useForSmartColor": False, "exportToToc": False, "searchable": False,
        "min": None, "max": None, "regex": None, "acceptFileTypes": None,
        "defaultOverride": {"id": "V_Bool", "params": [False]} if typ == "Bool" else None,
        "textLanguageMode": None, "symmetricalRef": False, "autoChainRef": True,
        "allowOutOfLevelRef": True, "allowedRefs": "OnlySame", "allowedRefsEntityUid": None,
        "allowedRefTags": [], "tilesetUid": None,
    }


def _entity_def(kind):
    w, h, px, py, resizable, fields = ENTITY_DEFS[kind]
    base = UID_E[kind] * 100
    return {
        "identifier": kind, "uid": UID_E[kind], "tags": [], "exportToToc": False,
        "allowOutOfBounds": False, "doc": None, "width": w, "height": h,
        "resizableX": resizable, "resizableY": resizable,
        "minWidth": None, "maxWidth": None, "minHeight": None, "maxHeight": None,
        "keepAspectRatio": False, "tileOpacity": 1, "fillOpacity": 0.35, "lineOpacity": 1,
        "hollow": False, "color": COLORS[kind], "renderMode": "Rectangle", "showName": True,
        "tilesetId": None, "tileRenderMode": "FitInside", "tileRect": None, "uiTileRect": None,
        "nineSliceBorders": [], "maxCount": 0, "limitScope": "PerLevel",
        "limitBehavior": "MoveLastOne", "pivotX": px, "pivotY": py,
        "fieldDefs": [_field_def(base + i, n, t) for i, (n, t) in enumerate(fields)],
    }


def _layer_def(ident, typ, uid, tileset_uid):
    return {
        "__type": typ, "identifier": ident, "type": typ, "uid": uid, "doc": None,
        "uiColor": None, "gridSize": T, "guideGridWid": 0, "guideGridHei": 0,
        "displayOpacity": 1, "inactiveOpacity": 0.6, "hideInList": False,
        "hideFieldsWhenInactive": True, "canSelectWhenInactive": True,
        "renderInWorldView": True, "pxOffsetX": 0, "pxOffsetY": 0,
        "parallaxFactorX": 0, "parallaxFactorY": 0, "parallaxScaling": True,
        "requiredTags": [], "excludedTags": [], "intGridValues": [], "intGridValuesGroups": [],
        "autoRuleGroups": [], "autoSourceLayerDefUid": None, "tilesetDefUid": tileset_uid,
        "tilePivotX": 0, "tilePivotY": 0, "biomeFieldUid": None,
    }


def _tileset_def(w_px, h_px):
    cols, rows = TILESET_CELLS
    return {
        "__cWid": cols, "__cHei": rows, "identifier": "Tiles", "uid": UID_TILESET,
        "relPath": TILESET_REL, "embedAtlas": None, "pxWid": w_px, "pxHei": h_px,
        "tileGridSize": T, "spacing": 0, "padding": 0, "tags": [], "tagsSourceEnumUid": None,
        "enumTags": [], "customData": [], "savedSelections": [], "cachedPixelData": None,
    }


class Project:
    def __init__(self):
        self.levels = []
        self._uid = 100
        self._wx = 0

    def _next(self):
        self._uid += 1
        return self._uid

    def add_level(self, ident, w_tiles, h_tiles, grid, entities, dark=False):
        """grid[y][x] = game tile id (1-based). entities: list of dicts
        {kind, x, y, w, h (px), fields{}}; x,y is the pivot position
        (top-left for Door, feet for the others)."""
        cols, _rows = TILESET_CELLS
        luid = self._next()
        grid_tiles = []
        for y in range(h_tiles):
            for x in range(w_tiles):
                t = grid[y][x] - 1
                grid_tiles.append({"px": [x * T, y * T], "src": [(t % cols) * T, (t // cols) * T],
                                   "f": 0, "t": t, "d": [t], "a": 1})
        ents = []
        for e in entities:
            kind = e["kind"]
            dw, dh, pvx, pvy, _r, fdefs = ENTITY_DEFS[kind]
            w, h = e.get("w", dw), e.get("h", dh)
            fields = e.get("fields", {})
            fis = []
            for i, (n, typ) in enumerate(fdefs):
                val = fields.get(n, {"Bool": False, "Int": 0}.get(typ, ""))
                fis.append({"__identifier": n, "__type": typ, "__value": val, "__tile": None,
                            "defUid": UID_E[kind] * 100 + i, "realEditorValues": []})
            ents.append({
                "__identifier": kind, "__grid": [int(e["x"] // T), int(e["y"] // T)],
                "__pivot": [pvx, pvy], "__tags": [], "__tile": None, "__smartColor": COLORS[kind],
                "iid": str(uuid.uuid4()), "width": w, "height": h, "defUid": UID_E[kind],
                "px": [int(e["x"]), int(e["y"])], "fieldInstances": fis,
            })
        base = {"levelId": luid, "pxOffsetX": 0, "pxOffsetY": 0, "visible": True,
                "optionalRules": [], "intGridCsv": [], "autoLayerTiles": [], "seed": 1,
                "overrideTilesetUid": None, "__cWid": w_tiles, "__cHei": h_tiles,
                "__gridSize": T, "__opacity": 1, "__pxTotalOffsetX": 0, "__pxTotalOffsetY": 0}
        layers = [
            dict(base, __identifier="Entities", __type="Entities", __tilesetDefUid=None,
                 __tilesetRelPath=None, iid=str(uuid.uuid4()), layerDefUid=UID_L_ENT,
                 gridTiles=[], entityInstances=ents),
            dict(base, __identifier="Tiles", __type="Tiles", __tilesetDefUid=UID_TILESET,
                 __tilesetRelPath=TILESET_REL, iid=str(uuid.uuid4()), layerDefUid=UID_L_TILES,
                 gridTiles=grid_tiles, entityInstances=[]),
        ]
        self.levels.append({
            "identifier": ident, "iid": str(uuid.uuid4()), "uid": luid,
            "worldX": self._wx, "worldY": 0, "worldDepth": 0,
            "pxWid": w_tiles * T, "pxHei": h_tiles * T, "__bgColor": "#000000", "bgColor": None,
            "useAutoIdentifier": False, "bgRelPath": None, "bgPos": None, "bgPivotX": 0.5,
            "bgPivotY": 0.5, "__smartColor": "#ADADAD", "__bgPos": None,
            "externalRelPath": None,
            "fieldInstances": [{"__identifier": "dark", "__type": "Bool", "__value": bool(dark),
                                "__tile": None, "defUid": UID_LEVEL_DARK, "realEditorValues": []}],
            "layerInstances": layers,
            "__neighbours": [],
        })
        self._wx += w_tiles * T + 64

    def save(self, path, tileset_px=(208, 32)):
        doc = {
            "__header__": {"fileType": "LDtk Project JSON", "app": "LDtk", "doc": "https://ldtk.io/json",
                           "schema": "https://ldtk.io/files/JSON_SCHEMA.json", "appAuthor": "Sebastien 'deepnight' Benard",
                           "appVersion": "1.5.3", "url": "https://ldtk.io"},
            "iid": str(uuid.uuid4()), "jsonVersion": "1.5.3", "appBuildId": 0, "nextUid": self._uid + 1,
            "identifierStyle": "Free", "toc": [], "worldLayout": "Free", "worldGridWidth": 256,
            "worldGridHeight": 256, "defaultLevelWidth": 400, "defaultLevelHeight": 240,
            "defaultPivotX": 0, "defaultPivotY": 0, "defaultGridSize": T, "defaultEntityWidth": T,
            "defaultEntityHeight": T, "bgColor": "#40465B", "defaultLevelBgColor": "#000000",
            "minifyJson": False, "externalLevels": False, "exportTiled": False,
            "simplifiedExport": False, "imageExportMode": "None", "exportLevelBg": True,
            "pngFilePattern": None, "backupOnSave": False, "backupLimit": 10, "backupRelPath": None,
            "levelNamePattern": "Level_%idx", "tutorialDesc": None, "customCommands": [], "flags": [],
            "defs": {
                "layers": [_layer_def("Entities", "Entities", UID_L_ENT, None),
                           _layer_def("Tiles", "Tiles", UID_L_TILES, UID_TILESET)],
                "entities": [_entity_def(k) for k in ENTITY_DEFS],
                "tilesets": [_tileset_def(*tileset_px)],
                "enums": [], "externalEnums": [], "levelFields": [_field_def(UID_LEVEL_DARK, "dark", "Bool")],
            },
            "levels": self.levels, "worlds": [],
            "dummyWorldIid": str(uuid.uuid4()),
        }
        with open(path, "w", newline="\n") as f:
            json.dump(doc, f, indent=2)
            f.write("\n")
