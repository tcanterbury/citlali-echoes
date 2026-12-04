-- Loads and unloads one room (tilemap, walls, props, signs, pedestals, pits, vines,
-- enemies). A room is any whole number of screens: 1x1 (fixed camera) or bigger
-- (scrolling camera). Room data comes from source/rooms/*.lua, generated from LDtk.
--
-- Collision groups: 1 = world (walls, props, signs, vines...), 2 = player, 3 = enemies.
-- The player and enemies collide with the world but pass through each other; contact
-- damage is checked by hand (entities/enemy.lua).
local gfx = playdate.graphics

GROUP_WORLD, GROUP_PLAYER, GROUP_ENEMY = 1, 2, 3

Room = {
  current = nil,       -- the room definition table
  tilemap = nil,
  sprites = {},        -- everything we added, so unload can remove it
  creatures = {},      -- idle-animated sprites (no AI)
  interactables = {},  -- things A can use: { x, y, use = function }
  pedestals = {},      -- { x, y, item, taken, icon = sprite }
  pits = {},           -- { x, y, w, h }
  vines = {},          -- { x, y, w, h, key, sprite }
  enemies = {},        -- see entities/enemy.lua
  frame = 0,
}

local function track(s)
  Room.sprites[#Room.sprites + 1] = s
  return s
end

local function world(s)
  s:setGroups({ GROUP_WORLD })
  return s
end

function Room.clear()
  for _, s in ipairs(Room.sprites) do
    s:remove()
  end
  Room.sprites = {}
  Room.creatures = {}
  Room.interactables = {}
  Room.pedestals = {}
  Room.pits = {}
  Room.vines = {}
  Room.enemies = {}
  if Boss then Boss.clear() end
  if Cave then Cave.clear() end
  Room.tilemap = nil
  Room.current = nil
  gfx.sprite.setBackgroundDrawingCallback(nil)
end

local imageCache = {}
local function image(path)
  local img = imageCache[path]
  if not img then
    img = gfx.image.new(path)
    assert(img, "missing image " .. path)
    imageCache[path] = img
  end
  return img
end

-- Thick vines: a dithered tangle with leaf strokes, sized to the rectangle.
local function vineImage(w, h)
  local img = gfx.image.new(w, h, gfx.kColorClear)
  gfx.pushContext(img)
  gfx.setColor(gfx.kColorWhite)
  gfx.setDitherPattern(0.5, gfx.image.kDitherTypeBayer4x4)
  gfx.fillRect(0, 0, w, h)
  gfx.setColor(gfx.kColorWhite)
  for y = 2, h - 3, 6 do gfx.drawLine(0, y, w, y + 3) end
  for x = 3, w - 3, 7 do gfx.drawLine(x, 0, x + 2, h) end
  gfx.setColor(gfx.kColorBlack)
  for y = 4, h - 4, 9 do
    for x = 4, w - 4, 8 do gfx.fillRect(x, y, 2, 2) end
  end
  gfx.popContext()
  return img
end

-- Convex corners: wherever a solid tile has open ground on two adjacent sides (the end
-- of a wall at a door gap, a divider's end), its outer corner is rounded off with a black
-- quarter-circle cut, so wall ends read as rounded boulders instead of flat slabs.
local CORNER_R = 8
local cornerCut -- the top-left cut, drawn flipped for the other three corners

local function cornerImage()
  if cornerCut then return cornerCut end
  local r = CORNER_R
  cornerCut = gfx.image.new(r, r, gfx.kColorClear)
  gfx.pushContext(cornerCut)
  gfx.setColor(gfx.kColorBlack)
  for y = 0, r - 1 do
    for x = 0, r - 1 do
      local dx, dy = r - (x + 0.5), r - (y + 0.5)
      if dx * dx + dy * dy > r * r then gfx.fillRect(x, y, 1, 1) end
    end
  end
  gfx.popContext()
  return cornerCut
end

-- List of { x, y, flip } (pixel position of the cut and how to flip it).
local function convexCorners(def)
  local T, w, h = Config.TILE, def.w, def.h
  local function solid(tx, ty)
    if tx < 0 or ty < 0 or tx >= w or ty >= h then return true end -- off the map: wall
    return def.tiles[ty * w + tx + 1] >= def.solidFrom
  end
  local cuts = {}
  for ty = 0, h - 1 do
    for tx = 0, w - 1 do
      local id = def.tiles[ty * w + tx + 1]
      if id >= def.solidFrom then
        local up, dn = not solid(tx, ty - 1), not solid(tx, ty + 1)
        local lf, rt = not solid(tx - 1, ty), not solid(tx + 1, ty)
        local px, py, r = tx * T, ty * T, CORNER_R
        if up and lf then cuts[#cuts + 1] = { px, py, gfx.kImageUnflipped } end
        if up and rt then cuts[#cuts + 1] = { px + T - r, py, gfx.kImageFlippedX } end
        if dn and lf then cuts[#cuts + 1] = { px, py + T - r, gfx.kImageFlippedY } end
        if dn and rt then cuts[#cuts + 1] = { px + T - r, py + T - r, gfx.kImageFlippedXY } end
      end
    end
  end
  return cuts
end

function Room.load(def)
  Room.clear()
  Room.current = def

  Room.tileTable = Room.tileTable or gfx.imagetable.new("images/tiles")
  local tileTable = Room.tileTable
  assert(tileTable, "missing images/tiles-table-16-16.png")

  local tm = gfx.tilemap.new()
  tm:setImageTable(tileTable)
  tm:setSize(def.w, def.h)
  tm:setTiles(def.tiles, def.w)
  Room.tilemap = tm

  -- The tilemap is the background; sprites are drawn over it.
  -- IMPORTANT: the background sprite ignores the draw offset and is not
  -- redrawn when it changes (SDK docs), and its x,y,w,h are SCREEN coordinates.
  -- So we apply the camera offset ourselves, and Camera calls
  -- gfx.sprite.redrawBackground() whenever it moves.
  -- (gfx.getDrawOffset() returns 0,0 inside this callback, so use Camera.)
  local pits = def.pits or {}
  for _, p in ipairs(pits) do Room.pits[#Room.pits + 1] = p end
  local cuts, cutImg = convexCorners(def), cornerImage()
  gfx.sprite.setBackgroundDrawingCallback(function(x, y, w, h)
    gfx.setClipRect(x, y, w, h)
    tm:draw(-Camera.x, -Camera.y)
    for _, c in ipairs(cuts) do -- round the convex wall corners
      local cx, cy = c[1] - Camera.x, c[2] - Camera.y
      if cx > -CORNER_R and cy > -CORNER_R and cx < Config.SCREEN_W and cy < Config.SCREEN_H then
        cutImg:draw(cx, cy, c[3])
      end
    end
    for _, p in ipairs(pits) do -- gaps: a grey dithered hole with a white rim
      local px, py = p.x - Camera.x, p.y - Camera.y
      gfx.setColor(gfx.kColorBlack)
      gfx.fillRect(px, py, p.w, p.h)
      gfx.setColor(gfx.kColorWhite)
      gfx.setDitherPattern(0.55, gfx.image.kDitherTypeBayer4x4)
      gfx.fillRect(px + 2, py + 2, p.w - 4, p.h - 4)
      gfx.setColor(gfx.kColorWhite)
      gfx.drawRect(px, py, p.w, p.h)
    end
    gfx.clearClipRect()
  end)

  -- Solid tiles (ids >= solidFrom) become invisible wall sprites.
  local empty = {}
  for id = 1, def.solidFrom - 1 do
    empty[#empty + 1] = id
  end
  for _, w in ipairs(gfx.sprite.addWallSprites(tm, empty)) do
    track(world(w))
  end

  -- Props (trees...) are sprites anchored at their feet and y-sorted, with a
  -- small collision box at the base so you can walk behind them.
  for _, p in ipairs(def.props) do
    local img = image("images/props/" .. p.img)
    local w, h = img:getSize()
    local s = gfx.sprite.new(img)
    s:setCenter(0.5, 1.0)
    s:moveTo(p.x, p.y)
    s:setZIndex(p.y)
    -- collision box = just the trunk at the base (big trees 8 px, small 6 px)
    local cw = p.cw or ((w >= 28) and 8 or 6)
    local ch = p.ch or 6
    s:setCollideRect((w - cw) / 2, h - ch, cw, ch)
    world(s):add()
    track(s)
  end

  -- Creatures: idle only. Walkers are solid at their feet; fliers aren't.
  for _, c in ipairs(def.creatures or {}) do
    local s = gfx.sprite.new(image("images/sprites/" .. c.img))
    s:setCenter(0.5, 1.0)
    s:moveTo(c.x, c.y)
    s:setZIndex(c.fly and 5000 or c.y)
    if not c.fly then
      s:setCollideRect(3, 10, 10, 6)
      world(s)
    end
    s:add()
    track(s)
    Room.creatures[#Room.creatures + 1] = { sprite = s, baseY = c.y, fly = c.fly }
  end

  -- Signs: A reads them.
  for _, g in ipairs(def.signs or {}) do
    local img = image("images/props/" .. g.img)
    local s = gfx.sprite.new(img)
    s:setCenter(0.5, 1.0)
    s:moveTo(g.x, g.y)
    s:setZIndex(g.y)
    s:setCollideRect(4, 10, 8, 6)
    world(s):add()
    track(s)
    local text = Strings[g.text]
    Room.interactables[#Room.interactables + 1] = {
      x = g.x, y = g.y,
      use = function() Dialog.show(text) end,
    }
  end

  -- The forge (M5): a shuttered, cold stall until the copper ore is found; then the forge burns and
  -- the smith (A) will work it. world/forge.lua holds what he says and does.
  for _, g in ipairs(def.smiths or {}) do
    Forge.build(g, image, world, track)
  end

  -- Pedestals: an item floats above (and hums), A takes it.
  for _, g in ipairs(def.pedestals or {}) do
    local base = gfx.sprite.new(image("images/props/pedestal"))
    base:setCenter(0.5, 1.0)
    base:moveTo(g.x, g.y)
    base:setZIndex(g.y)
    base:setCollideRect(1, 7, 14, 9)
    world(base):add()
    track(base)
    local item = Items[g.item]
    local ped = { x = g.x, y = g.y, item = g.item, taken = Flags.has(g.item) }
    if not ped.taken then
      local icon = gfx.sprite.new(image("images/items/" .. item.icon))
      icon:setCenter(0.5, 1.0)
      icon:moveTo(g.x, g.y - 12)
      icon:setZIndex(g.y + 1)
      icon:add()
      track(icon)
      ped.icon = icon
    end
    Room.pedestals[#Room.pedestals + 1] = ped
    Room.interactables[#Room.interactables + 1] = {
      x = g.x, y = g.y,
      use = function()
        if ped.taken then return end
        ped.taken = true
        Flags.give(g.item)
        if g.item == "flashlight" then Light.battery = Config.BATTERY_CAPACITY end
        if ped.icon then ped.icon:remove() end
        local icon = image("images/items/" .. item.icon)
        Player.showItem(icon) -- she holds it up until the box is closed
        Dialog.show(string.format(Strings.got_item, item.name) .. "\n" .. item.text, icon, Player.hideItem)
      end,
    }
  end

  -- Vines: solid until cut with the sword. Cut vines stay cut (Flags).
  for i, g in ipairs(def.vines or {}) do
    local key = def.name .. "_vine" .. i
    if not Flags.has(key) then
      local s = gfx.sprite.new(vineImage(g.w, g.h))
      s:setCenter(0, 0)
      s:moveTo(g.x, g.y)
      s:setZIndex(g.y + g.h)
      s:setCollideRect(0, 0, g.w, g.h)
      world(s):add()
      track(s)
      Room.vines[#Room.vines + 1] = { x = g.x, y = g.y, w = g.w, h = g.h, key = key, sprite = s }
    end
  end

  -- Enemies (they live and die with the room; they come back when you re-enter), unless the
  -- room was cleared for good (flag clear_<room>, given when the last enemy falls).
  if not Flags.has("clear_" .. def.name) then
    for _, g in ipairs(def.enemies or {}) do
      local e = Enemy.new(g)
      track(e.sprite)
      Room.enemies[#Room.enemies + 1] = e
    end
  end
  for _, g in ipairs(def.bosses or {}) do -- bosses: gone for good once beaten (flag cave2_boss)
    if not Flags.has("cave2_boss") then
      local e = Boss.new(g)
      track(e.sprite); track(e.ringSprite)
      Room.enemies[#Room.enemies + 1] = e
    end
  end

  Cave.load(def) -- chests, push blocks, switches, gates, glyphs, hook posts (world/cave.lua)

  Light.enterRoom(def)
  gfx.sprite.redrawBackground()
end

-- Idle animation: flip every half second; fliers also bob. Call once a frame.
function Room.update()
  Room.frame = Room.frame + 1
  local flip = (math.floor(Room.frame / 15) % 2 == 0) and gfx.kImageUnflipped or gfx.kImageFlippedX
  for i, c in ipairs(Room.creatures) do
    c.sprite:setImageFlip(flip)
    if c.fly then
      c.sprite:moveTo(c.sprite.x, c.baseY - 6 + math.sin((Room.frame + i * 7) / 8) * 3)
    end
  end
  for _, p in ipairs(Room.pedestals) do -- the item hums: a slow bob
    if p.icon then
      p.icon:moveTo(p.x, p.y - 12 - 2 + math.sin(Room.frame / 9) * 2)
    end
  end
  for i = #Room.enemies, 1, -1 do
    local e = Room.enemies[i]
    Enemy.update(e)
    if e.dead then table.remove(Room.enemies, i) end
  end
  local cf = "clear_" .. Room.current.name -- a combat room is cleared when its last enemy falls
  if #(Room.current.enemies or {}) > 0 and #Room.enemies == 0 and not Flags.has(cf) then Flags.give(cf) end
  Cave.update()
end

-- for world/cave.lua
Room.track, Room.world, Room.image = track, world, image

function Room.pixelSize()
  return Room.current.w * Config.TILE, Room.current.h * Config.TILE
end

-- Returns the door the point is standing in, or nil.
function Room.doorAt(x, y)
  for _, d in ipairs(Room.current.doors) do
    if x >= d.x and x < d.x + d.w and y >= d.y and y < d.y + d.h then
      return d
    end
  end
  return nil
end

-- Is the point (feet) over a gap?
function Room.pitAt(x, y)
  for _, p in ipairs(Room.pits) do
    if x >= p.x and x < p.x + p.w and y >= p.y and y < p.y + p.h then
      return true
    end
  end
  return false
end

-- The thing A would use: the nearest interactable close to the player and roughly in
-- front of them. fx, fy = facing unit vector.
function Room.interactNear(px, py, fx, fy)
  local best, bestD
  for _, it in ipairs(Room.interactables) do
    local dx, dy = it.x - px, (it.y - 4) - py
    local d = math.sqrt(dx * dx + dy * dy)
    if d < 26 and (d < 12 or dx * fx + dy * fy >= 0) and (not bestD or d < bestD) then
      best, bestD = it, d
    end
  end
  return best
end

-- A sword swing covering rect (x, y, w, h): cut vines. Returns true if something was cut.
function Room.cutVines(x, y, w, h)
  local cut = false
  for i = #Room.vines, 1, -1 do
    local v = Room.vines[i]
    if x < v.x + v.w and x + w > v.x and y < v.y + v.h and y + h > v.y then
      v.sprite:remove()
      Flags.give(v.key)
      table.remove(Room.vines, i)
      cut = true
    end
  end
  return cut
end
