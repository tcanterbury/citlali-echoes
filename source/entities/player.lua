-- Player: d-pad to move, B to roll (the first item; "Huaraches del Viento").
-- Placeholder art is drawn in code until we have real sprites.
local gfx = playdate.graphics

Player = {
  sprite = nil,
  facing = "down",
  dx = 0, dy = 1,        -- last move direction (unit vector); used by the roll
  rollFrames = 0,
  cooldown = 0,
  images = {},
}

local function rollImage()
  local img = gfx.image.new(16, 16, gfx.kColorClear)
  gfx.pushContext(img)
  gfx.setColor(gfx.kColorBlack)
  gfx.fillCircleAtPoint(8, 9, 7)
  gfx.setColor(gfx.kColorWhite)
  gfx.fillCircleAtPoint(8, 9, 6)
  gfx.setColor(gfx.kColorBlack)
  gfx.fillRect(7, 5, 3, 2)
  gfx.fillRect(5, 10, 2, 2)
  gfx.popContext()
  return img
end

-- Kenney's hero has one (front) pose; "left" is the same image mirrored.
-- Real 4-direction art comes later.
local function showFacing()
  local s = Player.sprite
  local flip = (Player.facing == "left") and gfx.kImageFlippedX or gfx.kImageUnflipped
  s:setImage(Player.images.hero, flip)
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
  showFacing()
  Player.sprite:setZIndex(math.floor(y))
end

function Player.create(x, y)
  local hero = gfx.image.new("images/sprites/hero")
  assert(hero, "missing images/sprites/hero.png (run tools/slice_kenney.py)")
  Player.images = { hero = hero, roll = rollImage() }
  local s = gfx.sprite.new(Player.images.hero)
  s:setCenter(0.5, 1.0)          -- x,y is the feet position
  s:setCollideRect(4, 8, 8, 8)   -- feet box
  s:moveTo(x, y)
  s:add()
  Player.sprite = s
  Player.facing = "down"
  Player.dx, Player.dy = 0, 1
  Player.rollFrames = 0
  Player.cooldown = 0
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
      showFacing()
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
      showFacing()
    end

    if playdate.buttonJustPressed(playdate.kButtonB) and Player.cooldown == 0 then
      Player.rollFrames = Config.ROLL_FRAMES
      s:setImage(Player.images.roll)
    end
  end

  if mx ~= 0 or my ~= 0 then
    s:moveWithCollisions(s.x + mx, s.y + my)
  end
  s:setZIndex(math.floor(s.y)) -- y-sort against trees
end

function Player.isRolling()
  return Player.rollFrames > 0
end
