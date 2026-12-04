-- Boss: Piedra Grande, the stone giant (M5, spec 11). Lives in Room.enemies so the sword
-- hits it like any enemy, but Enemy.update / Enemy.hit hand over to Boss.update / Boss.hit.
--
-- The fight (cave 2): the Lazo is the key.
--   walk     slowly follows you; slams now and then (telegraph circle, 40 frames, then 2 hearts' worth
--            of damage inside it: roll out of the circle).
--   glow     every few seconds one arm glows (a hook ring floats there). Face it and press B: the
--            lazo catches it and drags the giant off balance (stagger).
--   stagger  150 frames on its knees. Only now do sword hits hurt it. Then it gets up.
--   Its sword hits while upright just clang. Three staggers' worth of hits (hp 8 at 1 damage) win.
local gfx = playdate.graphics

Boss = { active = nil }

local HP = 8
local WALK = 0.45
local GLOW_EVERY, GLOW_LEN = 150, 100   -- frames: a glow window inside every cycle
local STAGGER = 150
local SLAM_WIND, SLAM_R = 40, 30

local ring, bodyImg, teleImg, teleSprite

function Boss.new(def)
  bodyImg = bodyImg or gfx.image.new("images/enemies/piedra_grande")
  ring = ring or gfx.image.new("images/props/hook")
  assert(bodyImg, "missing images/enemies/piedra_grande.png (run tools/gen_cave_art.py)")
  local s = gfx.sprite.new(bodyImg)
  s:setCenter(0.5, 1.0)
  s:moveTo(def.x, def.y)
  s:setZIndex(def.y)
  s:setCollideRect(6, 22, 20, 10)
  s:setGroups({ GROUP_ENEMY })
  s:setCollidesWithGroups({ GROUP_WORLD })
  s:add()
  local r = gfx.sprite.new(ring)
  r:setCenter(0.5, 0.5)
  r:setZIndex(5000)
  r:add()
  r:setVisible(false)
  local t = gfx.image.new(SLAM_R * 2 + 2, SLAM_R * 2 + 2, gfx.kColorClear)
  gfx.pushContext(t)
  gfx.setColor(gfx.kColorWhite)
  gfx.setDitherPattern(0.5, gfx.image.kDitherTypeBayer4x4)
  gfx.fillCircleAtPoint(SLAM_R + 1, SLAM_R + 1, SLAM_R)
  gfx.setColor(gfx.kColorWhite)
  gfx.drawCircleAtPoint(SLAM_R + 1, SLAM_R + 1, SLAM_R)
  gfx.popContext()
  teleSprite = gfx.sprite.new(t)
  teleSprite:setZIndex(1)
  teleSprite:add()
  teleSprite:setVisible(false)
  local e = {
    boss = true, sprite = s, ringSprite = r, hp = HP, dead = false,
    dx = 0, dy = 0, t = 0, knock = 0, kx = 0, ky = 0, flash = 0, lastHit = 0,
    state = "walk", st = 0, frame = 0, side = 1, slamCool = 120,
  }
  Boss.active = e
  return e
end

-- Where the glowing arm is (world px), or nil when it is not glowing.
local function armPoint(e)
  return e.sprite.x + e.side * 15, e.sprite.y - 18
end

local function glowing(e)
  return (e.state == "walk" or e.state == "rest") and (e.frame % GLOW_EVERY) < GLOW_LEN
end

-- Player.lazo asks: is there a glowing arm straight ahead of (sx, sy) facing (fx, fy)?
function Boss.hookFor(sx, sy, fx, fy)
  local e = Boss.active
  if not e or e.dead or not glowing(e) then return nil end
  local ax, ay = armPoint(e)
  local vx, vy = ax - sx, (ay + 12) - sy
  local along = vx * fx + vy * fy
  local across = math.abs(vx * fy - vy * fx)
  if along > 14 and along <= 170 and across <= 16 then return { boss = true, x = ax - 8, y = ay - 14 } end
  return nil
end

function Boss.yank()
  local e = Boss.active
  if e and not e.dead then e.state, e.st = "stagger", STAGGER end
end

function Boss.hit(e, dmg, fx, fy)
  if e.state ~= "stagger" then return false end -- clang: it is not off balance
  e.hp = e.hp - dmg
  e.flash = 12
  if e.hp <= 0 then
    e.dead = true
    e.sprite:remove()
    e.ringSprite:remove()
    teleSprite:remove()
    Boss.active = nil
    Flags.give("cave2_boss")
    Wallet.add(5)
    Dialog.show(Strings.boss_down)
    return true
  end
  return false
end

function Boss.update(e)
  if e.dead then return end
  local s = e.sprite
  local px, py = Player.sprite.x, Player.sprite.y
  local dx, dy = px - s.x, py - s.y
  local dist = math.sqrt(dx * dx + dy * dy)
  e.frame = e.frame + 1
  if e.flash > 0 then e.flash = e.flash - 1 end
  teleSprite:setVisible(false)

  if e.state == "walk" or e.state == "rest" then
    if e.state == "rest" then
      e.st = e.st - 1
      if e.st <= 0 then e.state = "walk" end
    else
      if dist > 28 then s:moveWithCollisions(s.x + dx / dist * WALK, s.y + dy / dist * WALK) end
      e.slamCool = e.slamCool - 1
      if e.slamCool <= 0 and dist < 70 then e.state, e.st = "slam", SLAM_WIND end
    end
    if (e.frame % GLOW_EVERY) == 0 then e.side = -e.side end
    if dist < 14 then Player.hurt(2, s.x, s.y) end -- do not stand in its feet
  elseif e.state == "slam" then
    e.st = e.st - 1
    teleSprite:moveTo(s.x, s.y - 6)
    teleSprite:setVisible(e.st % 6 < 4)
    if e.st <= 0 then
      if math.sqrt((px - s.x) ^ 2 + ((py - 6) - (s.y - 6)) ^ 2) < SLAM_R and not Player.isRolling() then
        Player.hurt(2, s.x, s.y)
      end
      e.state, e.st, e.slamCool = "rest", 40, 150
    end
  elseif e.state == "stagger" then
    e.st = e.st - 1
    if e.st <= 0 then e.state, e.st = "rest", 20 end
  end
  s:setZIndex(math.floor(s.y))
  s:setVisible(e.flash == 0 or (e.flash // 2) % 2 == 0)
  if e.state == "stagger" then -- on its knees: the picture sinks a little and blinks slowly
    s:setImageFlip((e.frame // 10) % 2 == 0 and gfx.kImageUnflipped or gfx.kImageFlippedX)
  else
    s:setImageFlip(gfx.kImageUnflipped)
  end
  if glowing(e) then
    local ax, ay = armPoint(e)
    e.ringSprite:moveTo(ax, ay - 6)
    e.ringSprite:setVisible((e.frame // 4) % 2 == 0 or true)
  else
    e.ringSprite:setVisible(false)
  end
end

-- the room unloads: drop the references (the sprites go with Room.sprites / Room.clear)
function Boss.clear()
  if teleSprite then teleSprite:remove(); teleSprite = nil end
  Boss.active = nil
end
