-- Loads and unloads one room (tilemap + walls + props). A room is any whole
-- number of screens: 1x1 (fixed camera) or bigger (scrolling camera).
-- Room data comes from source/rooms/*.lua (later: exported from LDtk).
local gfx = playdate.graphics

Room = {
  current = nil,   -- the room definition table
  tilemap = nil,
  sprites = {},    -- everything we added, so unload can remove it
  creatures = {},  -- idle-animated sprites (no AI yet)
  frame = 0,
}

local function track(s)
  Room.sprites[#Room.sprites + 1] = s
  return s
end

function Room.clear()
  for _, s in ipairs(Room.sprites) do
    s:remove()
  end
  Room.sprites = {}
  Room.creatures = {}
  Room.tilemap = nil
  Room.current = nil
  gfx.sprite.setBackgroundDrawingCallback(nil)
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
  gfx.sprite.setBackgroundDrawingCallback(function(x, y, w, h)
    gfx.setClipRect(x, y, w, h)
    tm:draw(-Camera.x, -Camera.y)
    gfx.clearClipRect()
  end)

  -- Solid tiles (ids >= solidFrom) become invisible wall sprites.
  local empty = {}
  for id = 1, def.solidFrom - 1 do
    empty[#empty + 1] = id
  end
  local walls = gfx.sprite.addWallSprites(tm, empty)
  for _, w in ipairs(walls) do
    track(w)
  end

  -- Props (trees...) are sprites anchored at their feet and y-sorted, with a
  -- small collision box at the base so you can walk behind them.
  local cache = {}
  for _, p in ipairs(def.props) do
    local img = cache[p.img]
    if not img then
      img = gfx.image.new("images/props/" .. p.img)
      assert(img, "missing prop image " .. p.img)
      cache[p.img] = img
    end
    local w, h = img:getSize()
    local s = gfx.sprite.new(img)
    s:setCenter(0.5, 1.0)
    s:moveTo(p.x, p.y)
    s:setZIndex(p.y)
    -- collision box = just the trunk at the base (big trees 8 px, small 6 px)
    local cw = p.cw or ((w >= 28) and 8 or 6)
    local ch = p.ch or 6
    s:setCollideRect((w - cw) / 2, h - ch, cw, ch)
    s:add()
    track(s)
  end

  -- Creatures: idle only for now. Walkers are solid at their feet; fliers aren't.
  for _, c in ipairs(def.creatures or {}) do
    local img = gfx.image.new("images/sprites/" .. c.img)
    assert(img, "missing creature image " .. c.img)
    local s = gfx.sprite.new(img)
    s:setCenter(0.5, 1.0)
    s:moveTo(c.x, c.y)
    s:setZIndex(c.fly and 5000 or c.y)
    if not c.fly then
      s:setCollideRect(3, 10, 10, 6)
    end
    s:add()
    track(s)
    Room.creatures[#Room.creatures + 1] = { sprite = s, baseY = c.y, fly = c.fly }
  end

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
end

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
