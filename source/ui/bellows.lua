-- The bellows minigame (M5 slice 2, spec 6.6): TURN THE CRANK to pump the forge. Turning heats
-- the fire, and it cools by itself, so a steady turn holds the heat in the bright band. Hold it
-- there for about five seconds and the blade is done. Never punishing: too cold or too hot just
-- pauses the work. B skips (for anyone who cannot crank).
-- A modal screen like Equipment: main.lua runs only Bellows.update() while Bellows.active.
local gfx = playdate.graphics

Bellows = { active = false, heat = 0, progress = 0 }

local W, H = Config.SCREEN_W, Config.SCREEN_H
local BAND_LO, BAND_HI = 0.45, 0.80
local COOL = 0.04                 -- fraction of the heat lost each frame
local FRAMES = 30 * 5             -- frames in the band to finish
local onDone
local spark = 0

function Bellows.start(done)
  Bellows.active = true
  Bellows.heat, Bellows.progress = 0, 0
  onDone = done
  gfx.setDrawOffset(0, 0)
end

local function finish()
  Bellows.active = false
  gfx.setImageDrawMode(gfx.kDrawModeCopy)
  gfx.setColor(gfx.kColorWhite)
  gfx.clear(gfx.kColorBlack)
  Camera.reset() -- the next Camera.follow puts the draw offset back
  gfx.sprite.redrawBackground()
  local f = onDone
  onDone = nil
  if f then f() end
end

function Bellows.update()
  if playdate.buttonJustPressed(playdate.kButtonB) then
    finish()
    return
  end
  local h = Bellows.heat + math.abs(Crank.change) / 360
  Bellows.heat = math.min(1.2, h - h * COOL)
  local inBand = Bellows.heat >= BAND_LO and Bellows.heat <= BAND_HI
  if inBand then Bellows.progress = Bellows.progress + 1 / FRAMES end
  spark = spark + 1

  gfx.clear(gfx.kColorBlack)
  gfx.setColor(gfx.kColorWhite)
  gfx.setImageDrawMode(gfx.kDrawModeFillWhite)
  gfx.drawText("TURN THE CRANK", 120, 10)
  gfx.drawText("Keep the fire in the bright band. B: skip", 66, 28)
  -- the forge, big, with flames that flicker harder as it heats
  local forge = gfx.image.new("images/props/forge")
  gfx.setImageDrawMode(gfx.kDrawModeCopy)
  forge:scaledImage(4):draw(20, 70)
  gfx.setImageDrawMode(gfx.kDrawModeFillWhite)
  local n = math.floor(Bellows.heat * 8)
  for i = 1, n do
    local fx = 40 + (i * 13 + spark * 3) % 44      -- inside the firebox
    local fy = 166 - ((i * 7 + spark * 2) % 36)
    gfx.fillRect(fx, fy, 3, 3)
  end
  -- the heat gauge
  local gx, gy, gh = 240, 50, 150
  gfx.drawRect(gx, gy, 28, gh)
  local function yAt(v) return gy + gh - math.floor(v / 1.2 * gh) end
  gfx.setPattern({ 0xAA, 0x55, 0xAA, 0x55, 0xAA, 0x55, 0xAA, 0x55 })
  gfx.fillRect(gx + 2, yAt(BAND_HI), 24, yAt(BAND_LO) - yAt(BAND_HI)) -- the bright band
  gfx.setColor(gfx.kColorWhite)
  gfx.fillRect(gx - 6, yAt(math.min(Bellows.heat, 1.2)) - 1, 40, 3)    -- the needle
  gfx.drawText(inBand and "HOT ENOUGH" or (Bellows.heat < BAND_LO and "too cold" or "too hot"), 280, yAt(Bellows.heat) - 8)
  -- the work
  gfx.drawRect(60, 214, 280, 12)
  gfx.fillRect(62, 216, math.floor(276 * math.min(1, Bellows.progress)), 8)
  gfx.setImageDrawMode(gfx.kDrawModeCopy)
  if Bellows.progress >= 1 then finish() end
end
