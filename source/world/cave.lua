-- Cave pieces (M4): chests, push blocks, floor switches, gates, light glyphs, hook posts.
-- Room.load calls Cave.load(def) after the room's own things are built; Room.update calls
-- Cave.update(); Room.clear calls Cave.clear(). All sprites go through Room.track so the
-- room unload removes them.
--
-- Puzzle flags are data (spec 6.2): switches and glyphs name a `flag`; when every switch
-- and glyph with that flag in the room is on, Flags.give(flag) is called (and saved), and
-- every gate with that flag opens. A solved room loads already solved.
--   switch  pressed while a push block rests on it (block-only: a stone plate)
--   glyph   lit by holding the flashlight beam on it (needs the beam, so the crank matters)
--   gate    a stone slab that blocks a gap until its flag is given
--   winch   stand next to it and TURN THE CRANK: gates with its flag rise as you wind, sink
--           back if you stop, and open for good after Config.WINCH_TURNS turns
--   hook    a post the lazo catches: face it and press B, you are pulled across (player.lua)
--   chest   A opens it once (Flags key <room>_chest<n>); gives an item or a Loteria card
local gfx = playdate.graphics

Cave = {
  chests = {}, blocks = {}, switches = {}, gates = {}, glyphs = {}, hooks = {}, winches = {},
  pushT = 0, pushBlock = nil,
}

local T = Config.TILE
local PUSH_FRAMES = 10   -- lean on a block this long before it moves
local SLIDE_FRAMES = 8   -- a push moves it one tile in this many frames (2 px a frame)
local GLYPH_FRAMES = 60  -- hold the beam on a glyph this long to wake it
local LAZO_RANGE = 170   -- px; the longest throw
local LAZO_STOP = 18     -- px; how far from the post the pull ends
local WINCH_REACH = 26   -- px; how close you stand to wind a winch

function Cave.clear()
  Cave.chests, Cave.blocks, Cave.switches, Cave.gates, Cave.glyphs, Cave.hooks, Cave.winches =
    {}, {}, {}, {}, {}, {}, {}
  Cave.pushT, Cave.pushBlock = 0, nil
end

-- A stone slab, dithered and with block lines: the gate across a gap.
local function gateImage(w, h)
  local img = gfx.image.new(w, h, gfx.kColorBlack)
  gfx.pushContext(img)
  gfx.setColor(gfx.kColorWhite)
  gfx.setDitherPattern(0.35, gfx.image.kDitherTypeBayer4x4)
  gfx.fillRect(0, 0, w, h)
  gfx.setColor(gfx.kColorWhite)
  gfx.drawRect(0, 0, w, h)
  for y = 8, h - 1, 8 do gfx.drawLine(0, y, w, y) end
  for y = 0, h - 1, 8 do
    local off = ((y // 8) % 2) * 8
    for x = off + 8, w - 1, 16 do gfx.drawLine(x, y, x, math.min(y + 8, h)) end
  end
  gfx.popContext()
  return img
end

local function cardByid(id)
  for _, c in ipairs(Loteria.cards) do
    if c.id == id then return c end
  end
end

-- Give a chest's prize and show it held up.
local function reward(c)
  local icon, text
  if c.item then
    local item = Items[c.item]
    Flags.give(c.item)
    icon = Room.image("images/items/" .. item.icon)
    text = string.format(Strings.got_item, item.name) .. "\n" .. item.text
  else
    local card = cardByid(c.card)
    Flags.give("card_" .. card.n)
    icon = Room.image("images/items/card")
    text = string.format(Strings.got_card, string.upper(card.name))
  end
  Player.showItem(icon)
  Dialog.show(text, icon, Player.hideItem)
end

function Cave.load(def)
  Cave.clear()
  local track, world, image = Room.track, Room.world, Room.image

  for i, c in ipairs(def.chests or {}) do
    local big = c.size == "big"
    local key = def.name .. "_chest" .. i
    local name = "images/props/chest_" .. (big and "big" or "small") .. "_"
    local opened = Flags.has(key)
    local s = gfx.sprite.new(image(name .. (opened and "open" or "closed")))
    local iw = big and 24 or 16
    local cx, by = c.x + (c.w or 16) / 2, c.y + 16
    s:setCenter(0.5, 1.0)
    s:moveTo(cx, by)
    s:setZIndex(by)
    s:setCollideRect(0, 4, iw, 12)
    world(s):add()
    track(s)
    Cave.chests[#Cave.chests + 1] = { sprite = s, opened = opened }
    Room.interactables[#Room.interactables + 1] = {
      x = cx, y = by,
      use = function()
        if opened then Dialog.show(Strings.chest_empty); return end
        opened = true
        Flags.give(key)
        s:setImage(image(name .. "open"))
        reward(c)
      end,
    }
  end

  for _, b in ipairs(def.blocks or {}) do
    local s = gfx.sprite.new(image("images/props/block"))
    s:setCenter(0, 0)
    s:moveTo(b.x, b.y)
    s:setZIndex(b.y + 15)
    s:setCollideRect(0, 0, T, T)
    world(s):add()
    track(s)
    Cave.blocks[#Cave.blocks + 1] = { x = b.x, y = b.y, tx = b.x, ty = b.y, dx = 0, dy = 0,
                                      moving = 0, sprite = s }
  end

  for _, g in ipairs(def.switches or {}) do
    local s = gfx.sprite.new(image("images/props/switch_up"))
    s:setCenter(0, 0)
    s:moveTo(g.x, g.y)
    s:setZIndex(-10) -- on the floor: under everything
    s:add()
    track(s)
    Cave.switches[#Cave.switches + 1] = { x = g.x, y = g.y, flag = g.flag, sprite = s, on = false }
  end

  for _, g in ipairs(def.glyphs or {}) do
    local lit = Flags.has(g.flag)
    local s = gfx.sprite.new(image("images/props/glyph_" .. (lit and "on" or "off")))
    s:setCenter(0, 0)
    s:moveTo(g.x, g.y)
    s:setZIndex(g.y + 15)
    s:setCollideRect(0, 0, T, T)
    world(s):add()
    track(s)
    Cave.glyphs[#Cave.glyphs + 1] = { x = g.x, y = g.y, flag = g.flag, sprite = s, lit = lit, charge = 0 }
  end
  if #Cave.glyphs > 0 and not Flags.has("hint_glyph") then -- the first time: say what the light does here
    Flags.give("hint_glyph")
    Dialog.show(Strings.hint_glyph)
  end

  for _, g in ipairs(def.gates or {}) do
    if not Flags.has(g.flag) then
      local s = gfx.sprite.new(gateImage(g.w, g.h))
      s:setCenter(0, 0)
      s:moveTo(g.x, g.y)
      s:setZIndex(g.y + g.h)
      s:setCollideRect(0, 0, g.w, g.h)
      world(s):add()
      track(s)
      Cave.gates[#Cave.gates + 1] = { flag = g.flag, sprite = s, opening = 0, x = g.x, y = g.y, w = g.w, h = g.h,
                                      shown = g.h }
    end
  end

  for _, g in ipairs(def.winches or {}) do
    local s = gfx.sprite.new(image("images/props/winch_0"))
    s:setCenter(0, 0)
    s:moveTo(g.x, g.y)
    s:setZIndex(g.y + 15)
    s:setCollideRect(1, 4, 14, 12)
    world(s):add()
    track(s)
    Cave.winches[#Cave.winches + 1] = { x = g.x, y = g.y, flag = g.flag, sprite = s, frame = 0,
                                        angle = 0, idle = 0 }
  end

  for _, g in ipairs(def.hooks or {}) do
    local s = gfx.sprite.new(image("images/props/hook"))
    s:setCenter(0, 0)
    s:moveTo(g.x, g.y)
    s:setZIndex(g.y + 15)
    s:setCollideRect(4, 8, 8, 8)
    world(s):add()
    track(s)
    Cave.hooks[#Cave.hooks + 1] = { x = g.x, y = g.y, sprite = s }
  end
end

-- ---- push blocks -----------------------------------------------------------------
local function rectsOverlap(ax, ay, aw, ah, bx, by, bw, bh)
  return ax < bx + bw and ax + aw > bx and ay < by + bh and ay + ah > by
end

-- Can block b rest on the tile whose top-left is (tx, ty)?
local function free(b, tx, ty)
  local def = Room.current
  local w, h = def.w, def.h
  if tx < 0 or ty < 0 or tx + T > w * T or ty + T > h * T then return false end
  if def.tiles[(ty // T) * w + (tx // T) + 1] >= def.solidFrom then return false end
  for _, p in ipairs(Room.pits) do
    if rectsOverlap(tx, ty, T, T, p.x, p.y, p.w, p.h) then return false end
  end
  for _, d in ipairs(def.doors) do
    if rectsOverlap(tx, ty, T, T, d.x, d.y, d.w, d.h) then return false end
  end
  for _, o in ipairs(Cave.blocks) do
    if o ~= b and o.tx == tx and o.ty == ty then return false end
  end
  for _, s in ipairs(gfx.sprite.querySpritesInRect(tx + 2, ty + 2, T - 4, T - 4)) do
    if s ~= b.sprite and (s:getGroupMask() & (1 << (GROUP_WORLD - 1))) ~= 0 then return false end
  end
  return true
end

-- Called every frame with the axis the d-pad is held along (dx or dy is +-1, or both 0).
-- Leaning on a block for PUSH_FRAMES slides it one tile, if the next tile is free.
function Cave.push(dx, dy)
  local hit
  if dx ~= 0 or dy ~= 0 then
    local s = Player.sprite
    local fx0, fx1, fy0, fy1 = s.x - 4, s.x + 4, s.y - 8, s.y
    for _, b in ipairs(Cave.blocks) do
      if b.moving == 0 then
        local touching
        if dx ~= 0 then
          local edge = (dx == 1) and (b.x - fx1) or (fx0 - (b.x + T))
          touching = math.abs(edge) <= 2 and math.min(fy1, b.y + T) - math.max(fy0, b.y) >= 4
        else
          local edge = (dy == 1) and (b.y - fy1) or (fy0 - (b.y + T))
          touching = math.abs(edge) <= 2 and math.min(fx1, b.x + T) - math.max(fx0, b.x) >= 4
        end
        if touching then hit = b; break end
      end
    end
  end
  if not hit then
    Cave.pushT, Cave.pushBlock = 0, nil
    return
  end
  if Cave.pushBlock ~= hit then Cave.pushBlock, Cave.pushT = hit, 0 end
  Cave.pushT = Cave.pushT + 1
  if Cave.pushT >= PUSH_FRAMES then
    Cave.pushT = 0
    local tx, ty = hit.x + dx * T, hit.y + dy * T
    if free(hit, tx, ty) then
      hit.tx, hit.ty, hit.dx, hit.dy, hit.moving = tx, ty, dx, dy, SLIDE_FRAMES
    end
  end
end

-- ---- the lazo ------------------------------------------------------------------------
-- The hook post straight ahead of (sx, sy) (feet) in direction (fx, fy), in range, or nil.
function Cave.hookFor(sx, sy, fx, fy)
  local best, bestAlong
  for _, h in ipairs(Cave.hooks) do
    local ax, ay = (h.x + T / 2) - sx, (h.y + T - 2) - sy
    local along = ax * fx + ay * fy
    local across = math.abs(ax * fy - ay * fx)
    if along > LAZO_STOP + 2 and along <= LAZO_RANGE and across <= 10
       and (not bestAlong or along < bestAlong) then
      best, bestAlong = h, along
    end
  end
  return best
end

Cave.LAZO_STOP = LAZO_STOP

-- ---- per frame -----------------------------------------------------------------------
function Cave.update()
  -- blocks slide
  for _, b in ipairs(Cave.blocks) do
    if b.moving > 0 then
      b.moving = b.moving - 1
      if b.moving == 0 then
        b.x, b.y = b.tx, b.ty
      else
        b.x = b.tx - b.dx * T + b.dx * (SLIDE_FRAMES - b.moving) * (T / SLIDE_FRAMES)
        b.y = b.ty - b.dy * T + b.dy * (SLIDE_FRAMES - b.moving) * (T / SLIDE_FRAMES)
      end
      b.sprite:moveTo(b.x, b.y)
      b.sprite:setZIndex(b.y + 15)
    end
  end

  -- every flag in the room: all of its switches and glyphs on?
  local total, ons = {}, {}
  for _, sw in ipairs(Cave.switches) do
    local on = Flags.has(sw.flag)
    if not on then
      for _, b in ipairs(Cave.blocks) do
        if b.moving == 0 and b.x == sw.x and b.y == sw.y then on = true; break end
      end
    end
    if on ~= sw.on then
      sw.on = on
      sw.sprite:setImage(Room.image("images/props/switch_" .. (on and "down" or "up")))
    end
    total[sw.flag] = (total[sw.flag] or 0) + 1
    if on then ons[sw.flag] = (ons[sw.flag] or 0) + 1 end
  end

  local dark = Room.current.dark
  for _, g in ipairs(Cave.glyphs) do
    if not g.lit then
      if dark and Light.on and Light.lit(g.x + T / 2, g.y + T / 2) then
        g.charge = g.charge + 1
      else
        g.charge = math.max(0, g.charge - 2)
      end
      -- while the beam charges it the stone flickers, faster the closer it is to waking
      local flick = g.charge > 0 and (g.charge // (g.charge > GLYPH_FRAMES / 2 and 2 or 4)) % 2 == 1
      if flick ~= g.flick then
        g.flick = flick
        g.sprite:setImage(Room.image("images/props/glyph_" .. (flick and "on" or "off")))
      end
      if g.charge >= GLYPH_FRAMES then
        g.lit = true
        g.sprite:setImage(Room.image("images/props/glyph_on"))
      end
    end
    total[g.flag] = (total[g.flag] or 0) + 1
    if g.lit then ons[g.flag] = (ons[g.flag] or 0) + 1 end
  end

  for flag, n in pairs(total) do
    if ons[flag] == n and not Flags.has(flag) then Flags.give(flag) end
  end

  -- winches: crank near one and its gates rise; stop and they sink back
  local change = Crank.change -- read once a frame in main.lua (the flashlight shares it)
  local px, py = Player.sprite.x, Player.sprite.y - 6
  for _, w in ipairs(Cave.winches) do
    if not Flags.has(w.flag) then
      local near = (w.x + 8 - px) ^ 2 + (w.y + 8 - py) ^ 2 <= WINCH_REACH * WINCH_REACH
      if near and math.abs(change) > 0.5 then
        w.angle = w.angle + math.abs(change)
        w.idle = 0
      else
        w.idle = w.idle + 1
        if w.idle > 15 then w.angle = math.max(0, w.angle - 2) end -- the weight drags it back
      end
      local frame = math.floor(w.angle / 30) % 4
      if frame ~= w.frame then
        w.frame = frame
        w.sprite:setImage(Room.image("images/props/winch_" .. frame))
      end
      local done = math.min(1, w.angle / (360 * Config.WINCH_TURNS))
      for _, g in ipairs(Cave.gates) do -- the gate rises: its bottom edge climbs
        if g.flag == w.flag and g.opening == 0 then
          local vis = math.max(1, math.ceil(g.h * (1 - done)))
          if vis ~= g.shown then
            g.shown = vis
            g.sprite:setImage(gateImage(g.w, vis))
            g.sprite:setCollideRect(0, 0, g.w, vis)
          end
        end
      end
      if done >= 1 then Flags.give(w.flag) end
    end
  end

  -- gates whose flag is given: blink, then vanish
  for i = #Cave.gates, 1, -1 do
    local g = Cave.gates[i]
    if g.opening > 0 or Flags.has(g.flag) then
      g.opening = g.opening + 1
      g.sprite:setVisible(g.opening % 6 < 3)
      if g.opening > 24 then
        g.sprite:remove()
        table.remove(Cave.gates, i)
      end
    end
  end
end
