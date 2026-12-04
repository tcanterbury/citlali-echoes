-- Tutorial enemy AI with shared, pre-rendered bestiary animation tables.
-- Other species' art is ready; their specialised combat AI is future work.
local gfx = playdate.graphics

Enemy = {}

local WANDER_SPEED, CHASE_SPEED, SIGHT = 0.5, 0.8, 80
local animated = { snake=true, crow=true, coyote=true, alacran=true, bat=true,
  cave_crawler=true, stone_guardian=true, shade=true, gentle_spirit=true,
  night_mischief=true, tarantula=true, horned_lizard=true, beetle=true, owl=true }
-- Weak values let old rooms' sheets be collected, while instances share a sheet.
local sheets = setmetatable({}, { __mode = "v" })

function Enemy.images(kind)
  if not animated[kind] then return nil end
  if not sheets[kind] then
    sheets[kind] = gfx.imagetable.new("images/enemies/" .. kind)
    assert(sheets[kind], "missing enemy animation " .. kind)
  end
  return sheets[kind]
end

function Enemy.new(def)
  local images = Enemy.images(def.img)
  local img = images and images:getImage(1) or gfx.image.new("images/sprites/" .. def.img)
  assert(img, "missing enemy image " .. def.img)
  local s = gfx.sprite.new(img)
  s:setCenter(0.5, 1.0)
  s:moveTo(def.x, def.y)
  s:setZIndex(def.y)
  local w, h = img:getSize()
  s:setCollideRect(w / 2 - 5, h - 6, 10, 6)
  s:setGroups({ GROUP_ENEMY })
  s:setCollidesWithGroups({ GROUP_WORLD })
  s:add()
  return {
    sprite = s, hp = def.hp or 2, dead = false,
    dx = 0, dy = 0, t = 0,       -- wander direction and frames left on it
    knock = 0, kx = 0, ky = 0,   -- knockback
    flash = 0,                   -- blink after a hit
    lastHit = 0,                 -- swing id that last hit us (one hit per swing)
    images = images, animT = 0, animFrame = 1, flip = gfx.kImageUnflipped,
  }
end

-- Sword hit: lose HP, get shoved away from (fx, fy). Returns true if it died.
function Enemy.hit(e, dmg, fx, fy)
  local s = e.sprite
  e.hp = e.hp - dmg
  local dx, dy = s.x - fx, (s.y - 6) - (fy - 6)
  local len = math.sqrt(dx * dx + dy * dy)
  if len < 0.01 then dx, dy, len = 0, 1, 1 end
  e.kx, e.ky, e.knock = dx / len * 3, dy / len * 3, 6
  e.flash = 12
  if e.hp <= 0 then
    e.dead = true
    s:remove()
    return true
  end
  return false
end

function Enemy.update(e)
  if e.dead then return end
  local s = e.sprite
  local px, py = Player.sprite.x, Player.sprite.y
  local mx, my = 0, 0

  if e.knock > 0 then
    e.knock = e.knock - 1
    mx, my = e.kx, e.ky
  else
    local dx, dy = px - s.x, py - s.y
    local dist = math.sqrt(dx * dx + dy * dy)
    if dist > 0.01 and dist < SIGHT then
      mx, my = dx / dist * CHASE_SPEED, dy / dist * CHASE_SPEED
    else
      e.t = e.t - 1
      if e.t <= 0 then
        if math.random() < 0.4 then
          e.dx, e.dy = 0, 0
        else
          local a = math.random() * math.pi * 2
          e.dx, e.dy = math.cos(a) * WANDER_SPEED, math.sin(a) * WANDER_SPEED
        end
        e.t = math.random(30, 70)
      end
      mx, my = e.dx, e.dy
    end
  end

  if mx ~= 0 or my ~= 0 then
    s:moveWithCollisions(s.x + mx, s.y + my)
    if mx ~= 0 then
      e.flip = mx < 0 and gfx.kImageFlippedX or gfx.kImageUnflipped
      s:setImageFlip(e.flip)
    end
  end
  s:setZIndex(math.floor(s.y))

  -- 7.5 fps movement at the game's 30 Hz update; no new images or timers.
  -- Pauses naturally with Room.update when equipment/dialog is open.
  if e.images then
    if mx ~= 0 or my ~= 0 then e.animT = e.animT + 1 else e.animT = 0 end
    local cell = math.floor(e.animT / 4) % 4 + 1
    if cell ~= e.animFrame then
      e.animFrame = cell
      s:setImage(e.images:getImage(cell), e.flip)
    end
  end

  if e.flash > 0 then
    e.flash = e.flash - 1
    s:setVisible(math.floor(e.flash / 2) % 2 == 0)
  else
    s:setVisible(true)
  end

  -- contact damage: feet boxes overlap
  if math.abs(px - s.x) < 9 and math.abs(py - s.y) < 8 then
    Player.hurt(1, s.x, s.y)
  end
end
