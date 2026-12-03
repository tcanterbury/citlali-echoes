-- Player: d-pad to move, B to roll (the first item; "Huaraches del Viento").
-- Art: the animated princess from tools/gen_hero.py (images/hero/hero-table-16-16.png).
-- Imagetable cells (1-based): down 1-4, up 5-8, left 9-12 (right = left mirrored),
-- roll 13-16. Walk cycle: stand, step, stand, step; cell 1 of a row is the idle pose.
local gfx = playdate.graphics

Player = {
  sprite = nil,
  facing = "down",
  dx = 0, dy = 1,        -- last move direction (unit vector); used by the roll
  rollFrames = 0,
  cooldown = 0,
  images = nil,          -- the hero imagetable
  animT = 0,             -- frames spent walking (drives the walk cycle)
}

local DIR_CELL = { down = 0, up = 4, left = 8, right = 8 } -- offset of each row
local ROLL_CELL = 12
local WALK_STEP_FRAMES = 6 -- game frames per walk pose (30 fps)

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
  Player.animT = 0
  animate(false)
  Player.sprite:setZIndex(math.floor(y))
end

function Player.create(x, y)
  Player.images = gfx.imagetable.new("images/hero/hero")
  assert(Player.images, "missing images/hero/hero-table-16-16.png (run tools/gen_hero.py)")
  local s = gfx.sprite.new(Player.images:getImage(1))
  s:setCenter(0.5, 1.0)          -- x,y is the feet position
  s:setCollideRect(4, 8, 8, 8)   -- feet box
  s:moveTo(x, y)
  s:add()
  Player.sprite = s
  Player.facing = "down"
  Player.dx, Player.dy = 0, 1
  Player.rollFrames = 0
  Player.cooldown = 0
  Player.animT = 0
end

local function readDpad()
  local ix, iy = 0, 0
  if playdate.buttonIsPressed(playdate.kButtonLeft) then ix = ix - 1 end
  if playdate.buttonIsPressed(playdate.kButtonRight) then ix = ix + 1 end
  if playdate.buttonIsPressed(playdate.kButtonUp) then iy = iy - 1 end
  if playdate.buttonIsPressed(playdate.kButtonDown) then iy = iy + 1 end
  return ix, iy
end

function Player.update()
  local s = Player.sprite
  local mx, my = 0, 0

  if Player.rollFrames > 0 then
    mx = Player.dx * Config.ROLL_SPEED
    my = Player.dy * Config.ROLL_SPEED
    Player.rollFrames = Player.rollFrames - 1
    if Player.rollFrames == 0 then
      Player.cooldown = Config.ROLL_COOLDOWN
    end
  else
    if Player.cooldown > 0 then
      Player.cooldown = Player.cooldown - 1
    end

    local ix, iy = readDpad()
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

    if playdate.buttonJustPressed(playdate.kButtonB) and Player.cooldown == 0 then
      Player.rollFrames = Config.ROLL_FRAMES
    end
  end

  if mx ~= 0 or my ~= 0 then
    s:moveWithCollisions(s.x + mx, s.y + my)
  end
  animate(Player.rollFrames == 0 and (mx ~= 0 or my ~= 0))
  s:setZIndex(math.floor(s.y)) -- y-sort against trees
end

function Player.isRolling()
  return Player.rollFrames > 0
end
