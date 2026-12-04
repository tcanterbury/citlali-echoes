-- Player: d-pad to move, B to roll (Huaraches del Viento), A to use/read/take or swing
-- the machete. Hearts, damage, falling into gaps.
-- Art: the animated princess from tools/gen_hero.py (images/hero/hero-table-16-16.png).
-- Imagetable cells (1-based): down 1-4, up 5-8, left 9-12 (right = left mirrored),
-- roll 13-16. Walk cycle: stand, step, stand, step; cell 1 of a row is the idle pose.
-- Swing poses come from images/hero/actions-table-16-16.png (tools/gen_citlali_actions.py):
-- 4 cells per row, swing rows down 5, up 6, left 7 (right = left mirrored).
local gfx = playdate.graphics

Player = {
  sprite = nil,
  facing = "down",
  dx = 0, dy = 1,        -- last move direction (unit vector); used by the roll
  rollFrames = 0,
  cooldown = 0,
  images = nil,          -- the hero imagetable
  actions = nil,         -- the actions imagetable (swing poses)
  animT = 0,             -- frames spent walking (drives the walk cycle)
  hp = Config.PLAYER_MAX_HP,
  maxHp = Config.PLAYER_MAX_HP,
  invuln = 0,            -- frames of invulnerability left (blinking)
  knockFrames = 0, kx = 0, ky = 0,
  hurtFrames = 0,        -- frames left of the hurt pose
  itemGet = false,       -- holding a new item up (pickup dialog open)
  swing = 0,             -- frames of sword swing left
  swingCooldown = 0,
  swingId = 0,           -- counts swings, so an enemy is hit once per swing
  lazo = nil,            -- { hx, hy, fx, fy, t, pull } while the lasso is out (spec 6.1)
  dead = false,
}

local DIR_CELL = { down = 0, up = 4, left = 8, right = 8 } -- offset of each row
local ROLL_CELL = 12
-- actions sheet: first cell (0-based) of each swing row, and which of its 4 poses (ready,
-- wind-up, strike, follow-through) to show on each frame of the swing. The strike pose
-- covers the frames where the blade can hit (see swingUpdate).
local SWING_ROW = { down = 16, up = 20, left = 24, right = 24 }
local SWING_POSE = { 0, 1, 2, 2, 2, 2, 3, 3 }
local HURT_ROW = { down = 64, up = 68, left = 72, right = 72 }
local HURT_FRAMES = 8 -- the hit pose for the first half, then the recoil
local ITEM_GET_CELL = 76 -- item-get row; its 2nd cell (arms fully up) is the held pose
local WALK_STEP_FRAMES = 6 -- game frames per walk pose (30 fps)
local FACE = { down = { 0, 1 }, up = { 0, -1 }, left = { -1, 0 }, right = { 1, 0 } }

local swordSprite, swordImages, itemSprite, ropeSprite
local LAZO_THROW_FRAMES = 6 -- the rope flies out this long, then pulls
local LAZO_SPEED = 7        -- px per frame while being pulled

-- Pick the right cell for what the player is doing and show it.
-- The art faces left; right-facing is the same cell mirrored.
local function animate(moving)
  local s = Player.sprite
  if Player.rollFrames > 0 then
    local elapsed = Config.ROLL_FRAMES - Player.rollFrames -- 0 .. ROLL_FRAMES-1
    local k = math.min(3, math.floor(elapsed * 4 / Config.ROLL_FRAMES))
    s:setImage(Player.images:getImage(ROLL_CELL + k + 1), gfx.kImageUnflipped)
    return
  end
  if Player.itemGet then
    s:setImage(Player.actions:getImage(ITEM_GET_CELL + 2), gfx.kImageUnflipped)
    return
  end
  if Player.lazo then -- arm out: the strike pose of the swing
    local flip = (Player.facing == "right") and gfx.kImageFlippedX or gfx.kImageUnflipped
    s:setImage(Player.actions:getImage(SWING_ROW[Player.facing] + 2 + 1), flip)
    return
  end
  if Player.hurtFrames > 0 then
    local flip = (Player.facing == "right") and gfx.kImageFlippedX or gfx.kImageUnflipped
    local pose = (Player.hurtFrames > HURT_FRAMES // 2) and 0 or 1
    s:setImage(Player.actions:getImage(HURT_ROW[Player.facing] + pose + 1), flip)
    return
  end
  if Player.swing > 0 then
    local elapsed = Config.SWORD_FRAMES - Player.swing -- 0 .. SWORD_FRAMES-1
    local pose = SWING_POSE[elapsed + 1] or 3
    local flip = (Player.facing == "right") and gfx.kImageFlippedX or gfx.kImageUnflipped
    s:setImage(Player.actions:getImage(SWING_ROW[Player.facing] + pose + 1), flip)
    return
  end
  local phase = 0
  if moving then
    Player.animT = Player.animT + 1
    phase = math.floor(Player.animT / WALK_STEP_FRAMES) % 4
  else
    Player.animT = 0
  end
  local flip = (Player.facing == "right") and gfx.kImageFlippedX or gfx.kImageUnflipped
  s:setImage(Player.images:getImage(DIR_CELL[Player.facing] + phase + 1), flip)
end

-- Put the player somewhere (room change): feet at x,y, facing/moving direction dx,dy.
function Player.place(x, y, dx, dy)
  Player.sprite:moveTo(x, y)
  Player.dx, Player.dy = dx, dy
  if dx ~= 0 then
    Player.facing = (dx < 0) and "left" or "right"
  else
    Player.facing = (dy < 0) and "up" or "down"
  end
  Player.rollFrames = 0
  Player.cooldown = 0
  Player.swing = 0
  Player.knockFrames = 0
  Player.hurtFrames = 0
  Player.endLazo()
  Player.hideItem()
  Player.animT = 0
  animate(false)
  Player.sprite:setZIndex(math.floor(y))
end

function Player.create(x, y)
  Player.images = gfx.imagetable.new("images/hero/hero")
  assert(Player.images, "missing images/hero/hero-table-16-16.png (run tools/gen_hero.py)")
  Player.actions = gfx.imagetable.new("images/hero/actions")
  assert(Player.actions, "missing images/hero/actions-table-16-16.png (run tools/gen_citlali_actions.py)")
  local s = gfx.sprite.new(Player.images:getImage(1))
  s:setCenter(0.5, 1.0)          -- x,y is the feet position
  s:setCollideRect(4, 8, 8, 8)   -- feet box
  s:setGroups({ GROUP_PLAYER })
  s:setCollidesWithGroups({ GROUP_WORLD })
  s:moveTo(x, y)
  s:add()
  Player.sprite = s
  Player.facing = "down"
  Player.dx, Player.dy = 0, 1
  Player.rollFrames = 0
  Player.cooldown = 0
  Player.animT = 0
  Player.hp = Player.maxHp
  Player.invuln = 0
  Player.dead = false

  -- the blade effect: one machete image per facing (tools/gen_icons.py draws them)
  swordImages = {}
  for _, dir in ipairs({ "right", "left", "down", "up" }) do
    swordImages[dir] = gfx.image.new("images/items/machete_fx_" .. dir)
    assert(swordImages[dir], "missing images/items/machete_fx_" .. dir .. ".png (run tools/gen_icons.py)")
  end
  swordSprite = gfx.sprite.new(swordImages.right)
  swordSprite:setZIndex(5000)
  swordSprite:add()
  swordSprite:setVisible(false)
end

local function readDpad()
  local ix, iy = 0, 0
  if playdate.buttonIsPressed(playdate.kButtonLeft) then ix = ix - 1 end
  if playdate.buttonIsPressed(playdate.kButtonRight) then ix = ix + 1 end
  if playdate.buttonIsPressed(playdate.kButtonUp) then iy = iy - 1 end
  if playdate.buttonIsPressed(playdate.kButtonDown) then iy = iy + 1 end
  return ix, iy
end

-- The sword's hit area (x, y, w, h), in front of the player.
local function swordRect()
  local s = Player.sprite
  local f = FACE[Player.facing]
  local cx, cy = s.x + f[1] * 14, s.y - 8 + f[2] * 14
  return cx - 9, cy - 9, 18, 18
end

local function swingUpdate()
  local f = FACE[Player.facing]
  local s = Player.sprite
  local x, y, w, h = swordRect()
  swordSprite:setImage(swordImages[Player.facing])
  swordSprite:moveTo(x + w / 2, y + h / 2)
  swordSprite:setVisible(true)
  local elapsed = Config.SWORD_FRAMES - Player.swing
  if elapsed >= 1 and elapsed <= 5 then -- the blade is "out" on these frames
    for _, e in ipairs(Room.enemies) do
      local ex, ey = e.sprite.x, e.sprite.y
      if e.lastHit ~= Player.swingId and ex + 7 > x and ex - 7 < x + w and ey > y and ey - 12 < y + h then
        e.lastHit = Player.swingId
        Enemy.hit(e, Player.damage(), s.x, s.y)
      end
    end
    Room.cutVines(x, y, w, h)
  end
end

function Player.update()
  local s = Player.sprite
  local mx, my = 0, 0

  if Player.invuln > 0 then Player.invuln = Player.invuln - 1 end
  if Player.hurtFrames > 0 then Player.hurtFrames = Player.hurtFrames - 1 end
  -- blink while invulnerable, but stay solid while the hurt pose shows
  s:setVisible(Player.invuln == 0 or Player.hurtFrames > 0 or math.floor(Player.invuln / 3) % 2 == 0)

  if Player.knockFrames > 0 then
    Player.knockFrames = Player.knockFrames - 1
    mx, my = Player.kx, Player.ky
  elseif Player.swing > 0 then
    Player.swing = Player.swing - 1
    swingUpdate()
    if Player.swing == 0 then
      swordSprite:setVisible(false)
      Player.swingCooldown = Config.SWORD_COOLDOWN
    end
  elseif Player.lazo then
    local L = Player.lazo
    L.t = L.t + 1
    if not L.pull then
      if L.t >= LAZO_THROW_FRAMES then
        L.pull = true
        if L.boss then -- the rope caught the boss's arm: it is dragged off balance, we stay put
          Boss.yank()
          Player.endLazo()
          Player.cooldown = Config.ROLL_COOLDOWN
        end
      end
    else
      local along = (L.hx - s.x) * L.fx + (L.hy - s.y) * L.fy
      if along <= Cave.LAZO_STOP or (L.px and math.abs(s.x - L.px) + math.abs(s.y - L.py) < 1) then
        Player.endLazo()
        Player.cooldown = Config.ROLL_COOLDOWN
      else
        mx, my = L.fx * LAZO_SPEED, L.fy * LAZO_SPEED
        L.px, L.py = s.x, s.y
      end
    end
    Player.drawRope()
  elseif Player.rollFrames > 0 then
    mx = Player.dx * Config.ROLL_SPEED
    my = Player.dy * Config.ROLL_SPEED
    Player.rollFrames = Player.rollFrames - 1
    if Player.rollFrames == 0 then
      Player.cooldown = Config.ROLL_COOLDOWN
    end
  else
    if Player.cooldown > 0 then Player.cooldown = Player.cooldown - 1 end
    if Player.swingCooldown > 0 then Player.swingCooldown = Player.swingCooldown - 1 end

    local ix, iy = readDpad()
    if (ix ~= 0) ~= (iy ~= 0) then Cave.push(ix, iy) else Cave.push(0, 0) end -- lean on blocks
    if ix ~= 0 or iy ~= 0 then
      local len = math.sqrt(ix * ix + iy * iy)
      Player.dx, Player.dy = ix / len, iy / len
      if iy == 0 then
        Player.facing = (ix < 0) and "left" or "right"
      elseif ix == 0 then
        Player.facing = (iy < 0) and "up" or "down"
      end
      mx = Player.dx * Config.PLAYER_SPEED
      my = Player.dy * Config.PLAYER_SPEED
    end

    if playdate.buttonJustPressed(playdate.kButtonA) then
      local f = FACE[Player.facing]
      local it = Room.interactNear(s.x, s.y, f[1], f[2])
      if it then
        it.use()
        mx, my = 0, 0
      elseif Flags.has("machete") and Player.swingCooldown == 0 then
        Player.swing = Config.SWORD_FRAMES
        Player.swingId = Player.swingId + 1
        mx, my = 0, 0
      end
    end

    if playdate.buttonJustPressed(playdate.kButtonB) and Player.cooldown == 0 then
      local f = FACE[Player.facing]
      local hook = Flags.has("lazo") and (Cave.hookFor(s.x, s.y, f[1], f[2]) or Boss.hookFor(s.x, s.y, f[1], f[2]))
      if hook then -- B at a hook post (or a glowing boss arm): throw the lazo (it beats the roll)
        Player.lazo = { hx = hook.x + 8, hy = hook.y + 14, fx = f[1], fy = f[2], t = 0, pull = false, boss = hook.boss }
        mx, my = 0, 0
      elseif Flags.has("roll") then
        Player.rollFrames = Config.ROLL_FRAMES
      end
    end
  end

  if mx ~= 0 or my ~= 0 then
    s:moveWithCollisions(s.x + mx, s.y + my)
  end
  animate(Player.rollFrames == 0 and Player.swing == 0 and (mx ~= 0 or my ~= 0))
  s:setZIndex(math.floor(s.y)) -- y-sort against trees

  -- a gap only a roll crosses: if you are over one and not mid-roll, you fall
  if Player.rollFrames == 0 and not Player.lazo and Room.pitAt(s.x, s.y - 2) then
    Player.fall()
  end
end

-- The lazo's rope: a short-lived image sprite from her hand toward the post (it grows
-- while it flies out, then stays taut while she is pulled).
function Player.drawRope()
  local L, s = Player.lazo, Player.sprite
  if not L then return end
  local x0, y0 = s.x + L.fx * 6, s.y - 9 + L.fy * 3
  local frac = math.min(1, L.t / LAZO_THROW_FRAMES)
  local x1, y1 = x0 + (L.hx - x0) * frac, y0 + ((L.hy - 5) - y0) * frac
  local bx, by = math.floor(math.min(x0, x1)) - 2, math.floor(math.min(y0, y1)) - 2
  local w, h = math.floor(math.abs(x1 - x0)) + 5, math.floor(math.abs(y1 - y0)) + 5
  local img = gfx.image.new(w, h, gfx.kColorClear)
  gfx.pushContext(img)
  gfx.setColor(gfx.kColorWhite)
  gfx.setLineWidth(2)
  gfx.drawLine(x0 - bx, y0 - by, x1 - bx, y1 - by)
  gfx.setColor(gfx.kColorBlack)
  gfx.setLineWidth(1)
  for i = 3, 99, 6 do -- rope twist
    local t = i / 100
    if t < 1 then gfx.drawPixel(x0 - bx + (x1 - x0) * t, y0 - by + (y1 - y0) * t) end
  end
  gfx.popContext()
  if not ropeSprite then
    ropeSprite = gfx.sprite.new(img)
    ropeSprite:setCenter(0, 0)
    ropeSprite:setZIndex(9400)
    ropeSprite:add()
  else
    ropeSprite:setImage(img)
  end
  ropeSprite:moveTo(bx, by)
  ropeSprite:setVisible(true)
end

function Player.endLazo()
  Player.lazo = nil
  if ropeSprite then ropeSprite:setVisible(false) end
end

-- Sword damage for the current tier (flags sword_t1..sword_t4 are set by the forge; none yet = 0).
function Player.damage()
  local tier = 0
  for t = 1, 4 do if Flags.has("sword_t" .. t) then tier = t end end
  return Config.SWORD_DAMAGE[tier + 1]
end

function Player.isRolling()
  return Player.rollFrames > 0
end

-- Fell into a gap: wipe, and come back at the spot you entered the room.
-- Hold a new item up over her head (called when a pedestal item is taken); the pose and
-- the item stay until Player.hideItem (the pickup dialog's onClose).
function Player.showItem(icon)
  local s = Player.sprite
  local img = gfx.image.new(20, 20, gfx.kColorBlack)
  gfx.pushContext(img)
  icon:draw(2, 2)
  gfx.popContext()
  if not itemSprite then
    itemSprite = gfx.sprite.new(img)
    itemSprite:setZIndex(9500) -- above the cave darkness (9000), below the HUD
    itemSprite:add()
  else
    itemSprite:setImage(img)
  end
  itemSprite:moveTo(s.x, s.y - 26)
  itemSprite:setVisible(true)
  Player.itemGet = true
  s:setImage(Player.actions:getImage(ITEM_GET_CELL + 2), gfx.kImageUnflipped)
end

function Player.hideItem()
  Player.itemGet = false
  if itemSprite then itemSprite:setVisible(false) end
end

function Player.fall()
  RoomManager.transition(function()
    local a = RoomManager.arrival
    Player.place(a.x, a.y, a.dx, a.dy)
    Camera.reset()
    Camera.follow(Player.sprite.x, Player.sprite.y - 8)
  end)
end

-- Take damage (half-hearts), shoved away from (fx, fy).
function Player.hurt(n, fx, fy)
  if Player.invuln > 0 or Player.dead then return end
  local s = Player.sprite
  Player.hp = math.max(0, Player.hp - n)
  Player.invuln = Config.INVULN_FRAMES
  local dx, dy = s.x - fx, (s.y - 6) - (fy - 6)
  local len = math.sqrt(dx * dx + dy * dy)
  if len < 0.01 then dx, dy, len = 0, 1, 1 end
  Player.kx, Player.ky, Player.knockFrames = dx / len * 3, dy / len * 3, 4
  Player.swing = 0
  Player.endLazo()
  Player.hurtFrames = HURT_FRAMES
  swordSprite:setVisible(false)
  if Player.hp == 0 then Player.die() end
end

-- Knocked out: wipe, restore hearts, reload the room at the entrance.
function Player.die()
  Player.dead = true
  RoomManager.transition(function()
    RoomManager.reloadArrival()
    Player.hp = Player.maxHp
    Player.invuln = 0
    Player.dead = false
    Dialog.show(Strings.dead)
  end)
end
