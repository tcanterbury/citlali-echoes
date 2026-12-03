-- Follows the player and clamps to the room, so a 1x1 room is fixed and a
-- 2x2 room scrolls on both axes.
local gfx = playdate.graphics

Camera = { x = 0, y = 0 }

local function clamp(v, lo, hi)
  if v < lo then return lo end
  if v > hi then return hi end
  return v
end

-- Forget the old position (new room): the next follow() always redraws.
function Camera.reset()
  Camera.started = false
end

function Camera.follow(px, py)
  local rw, rh = Room.pixelSize()
  local maxX = math.max(0, rw - Config.SCREEN_W)
  local maxY = math.max(0, rh - Config.SCREEN_H)
  local nx = clamp(math.floor(px - Config.SCREEN_W / 2 + 0.5), 0, maxX)
  local ny = clamp(math.floor(py - Config.SCREEN_H / 2 + 0.5), 0, maxY)
  if nx ~= Camera.x or ny ~= Camera.y or not Camera.started then
    Camera.x, Camera.y = nx, ny
    Camera.started = true
    gfx.setDrawOffset(-nx, -ny)
    -- the tilemap background doesn't follow the draw offset by itself
    gfx.sprite.redrawBackground()
  end
end
