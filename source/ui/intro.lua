-- Intro / title screen: the princess draws her sword, the screen flashes, the title
-- slides in, then "Press (A) to start". Drawn straight to the screen (no sprites) as a
-- pure function of time, using the numbers in data/intro_timing.lua (tuned in
-- output/intro-demo/index.html; see tools/intro_timing.py).
--
-- Black/white flashes: the whole scene is composed black-on-white-ink in an offscreen
-- image, then shown normal or inverted. A or B during the animation skips to the title.
local gfx = playdate.graphics
local T = IntroTiming

Intro = {
  active = false,
  t = 0,            -- ms into the intro, stops at T.duration
  clock = 0,        -- ms into the intro, keeps counting (prompt blink)
  base = 0,         -- real-time ms when the intro started (minus any skip)
  manual = false,   -- tests set the time themselves (Intro.setTime)
  leaving = 0,      -- frames of the fade to black after A
  hasSave = false,  -- a saved game exists: the prompt becomes Continue / New game
  choice = 1,       -- 1 = Continue, 2 = New game (only when hasSave)
}

local BTN_A = 6 -- cell of the A button in images/ui/buttons-table-16-16.png
local FADE_FRAMES = 10
local SCREEN_W, SCREEN_H = 400, 240
local FADE_STEPS = 8

local opening, poses, trail, title, subtitle, twinkle, buttons, buffer
local trailFaded = {} -- trail at alpha 1..FADE_STEPS/FADE_STEPS (dithered), built once

local EASE = {
  ["linear"] = function(v) return v end,
  ["ease-out quad"] = function(v) return 1 - (1 - v) ^ 2 end,
  ["ease-out cubic"] = function(v) return 1 - (1 - v) ^ 3 end,
  ["ease-out quint"] = function(v) return 1 - (1 - v) ^ 5 end,
  ["ease-in-out"] = function(v)
    if v < 0.5 then return 2 * v * v end
    return 1 - (-2 * v + 2) ^ 2 / 2
  end,
  ["overshoot"] = function(v)
    local c = 1.70158
    return 1 + (c + 1) * (v - 1) ^ 3 + c * (v - 1) ^ 2
  end,
}

local function clamp(v) return math.max(0, math.min(1, v)) end

-- When the "Press A" prompt appears: after the title and subtitle have settled.
local function promptStart()
  return math.max(T.titleStart + T.titleDur, T.subStart + T.subDur) + 250
end

local function load()
  if opening then return end
  opening = gfx.image.new("images/intro/opening")
  poses = gfx.imagetable.new("images/intro/slash-poses")
  trail = gfx.image.new("images/intro/slash-trail")
  title = gfx.image.new("images/intro/title")
  subtitle = gfx.image.new("images/intro/subtitle")
  twinkle = gfx.imagetable.new("images/intro/twinkle")
  buttons = gfx.imagetable.new("images/ui/buttons")
  assert(opening and poses and trail and title and subtitle and twinkle and buttons,
    "missing intro art (images/intro, images/ui)")
  buffer = gfx.image.new(SCREEN_W, SCREEN_H, gfx.kColorBlack)
  for i = 1, FADE_STEPS - 1 do
    trailFaded[i] = trail:fadedImage(i / FADE_STEPS, gfx.image.kDitherTypeBayer8x8)
  end
  trailFaded[FADE_STEPS] = trail
end

-- Draw the intro at time t (ms) to the screen. Pure: same t, same picture.
function Intro.draw(t)
  gfx.setDrawOffset(0, 0) -- the game camera leaves an offset behind; the intro is screen-fixed
  local pose
  if t < T.windupStart then pose = "opening"
  elseif t < T.swingStart then pose = "windup"
  elseif t < T.finishStart then pose = "swing"
  else pose = "finish" end

  local flashing = t >= T.flashStart and t < T.flashEnd
  local light = t < T.flashStart
    or (flashing and ((t - T.flashStart) // T.flashInterval) % 2 == 1)

  -- the scene, composed as white ink on black
  gfx.pushContext(buffer)
  gfx.clear(gfx.kColorBlack)
  if pose == "opening" then
    gfx.setImageDrawMode(gfx.kDrawModeInverted) -- the opening picture is black on white
    opening:draw(0, 0)
    gfx.setImageDrawMode(gfx.kDrawModeCopy)
  else
    poses:getImage(pose == "windup" and 1 or pose == "swing" and 2 or 3):draw(0, T.poseY)
  end
  if t >= T.slashStart then -- the white arc, wiped in left to right, then dithered away
    local sweep = clamp((t - T.slashStart) / T.slashSweep)
    local fade = 1 - clamp((t - T.slashFadeStart) / T.slashFadeDur)
    local step = math.floor(fade * FADE_STEPS + 0.5)
    if sweep > 0 and step > 0 then
      gfx.setClipRect(0, 0, math.ceil(sweep * SCREEN_W), SCREEN_H)
      trailFaded[step]:draw(0, 0)
      gfx.clearClipRect()
    end
  end
  gfx.popContext()

  gfx.setImageDrawMode(light and gfx.kDrawModeInverted or gfx.kDrawModeCopy)
  buffer:draw(0, 0)
  gfx.setImageDrawMode(gfx.kDrawModeCopy)

  -- the sword twinkle: XOR, so it shows white on black and black on white
  if t >= T.twinkleStart and t < T.twinkleStart + T.twinkleDur then
    local f = math.min(3, math.floor((t - T.twinkleStart) * 4 / T.twinkleDur))
    gfx.setImageDrawMode(gfx.kDrawModeXOR)
    twinkle:getImage(f + 1):draw(T.twinkleX, T.twinkleY)
    gfx.setImageDrawMode(gfx.kDrawModeCopy)
  end

  -- title from the left, subtitle from the right; each slides inside its own window
  if t >= T.titleStart then
    local e = EASE[T.titleEase](clamp((t - T.titleStart) / T.titleDur))
    local w, h = title:getSize()
    gfx.setClipRect(T.titleX, T.titleY, w, h)
    title:draw(T.titleX + (-1 + e) * T.titleTravel, T.titleY)
    gfx.clearClipRect()
  end
  if t >= T.subStart then
    local e = EASE[T.subEase](clamp((t - T.subStart) / T.subDur))
    local w, h = subtitle:getSize()
    gfx.setClipRect(T.subX, T.subY, w, h)
    subtitle:draw(T.subX + (1 - e) * T.subTravel, T.subY)
    gfx.clearClipRect()
  end
end

-- "Press (A) to start", centred under the subtitle, blinking.
local function drawPrompt(clock)
  if (clock // 600) % 2 == 1 then return end
  local before, after = "Press", "to start"
  local prevFont = gfx.getFont()
  gfx.setFont(gfx.getSystemFont(gfx.font.kVariantBold)) -- the light font is thin on black
  local w1, w2 = gfx.getTextSize(before), gfx.getTextSize(after)
  local total = w1 + 5 + 16 + 5 + w2
  local x = math.floor(T.subX + 105 - total / 2)
  local y = T.subY + 31
  gfx.setImageDrawMode(gfx.kDrawModeFillWhite)
  gfx.drawText(before, x, y)
  gfx.drawText(after, x + w1 + 5 + 16 + 5, y)
  gfx.setImageDrawMode(gfx.kDrawModeCopy)
  buttons:getImage(BTN_A):draw(x + w1 + 5, y - 1)
  gfx.setFont(prevFont)
end

-- Continue / New game, centred under the subtitle; up/down picks, A confirms.
local function drawMenu(clock)
  local prevFont = gfx.getFont()
  gfx.setFont(gfx.getSystemFont(gfx.font.kVariantBold))
  gfx.setImageDrawMode(gfx.kDrawModeFillWhite)
  local labels = { "Continue", "New game" }
  local y = T.subY + 24
  for i, label in ipairs(labels) do
    local w = gfx.getTextSize(label)
    local x = math.floor(T.subX + 105 - w / 2)
    gfx.drawText(label, x, y + (i - 1) * 17)
    if i == Intro.choice and (clock // 400) % 2 == 0 then
      gfx.drawText(">", x - 14, y + (i - 1) * 17)
    end
  end
  gfx.setImageDrawMode(gfx.kDrawModeCopy)
  gfx.setFont(prevFont)
end

function Intro.start()
  load()
  Intro.hasSave = Save.exists()
  Intro.choice = 1
  Intro.active = true
  Intro.leaving = 0
  Intro.t, Intro.clock = 0, 0
  Intro.base = playdate.getCurrentTimeMilliseconds()
end

-- Tests: jump to a time and stop the real-time clock.
function Intro.setTime(ms)
  Intro.manual = true
  Intro.t = math.min(ms, T.duration)
  Intro.clock = ms
end

local function finish()
  Intro.active = false
  gfx.setImageDrawMode(gfx.kDrawModeCopy)
  gfx.clear(gfx.kColorBlack)
  if Intro.hasSave and Intro.choice == 1 and Save.apply() then
    -- continued: the saved room is loaded and the flags are back
  else
    Save.wipe() -- new game: any old save is gone
  end
  Save.enabled = true
  Camera.reset() -- the next Camera.follow puts the draw offset back
  gfx.sprite.redrawBackground() -- the sprite engine does not know we drew over the screen
  RoomManager.wipeIn()
end

-- Call once a frame while Intro.active (instead of the game update).
function Intro.update()
  if not Intro.manual then
    Intro.clock = playdate.getCurrentTimeMilliseconds() - Intro.base
    Intro.t = math.min(Intro.clock, T.duration)
  end

  if Intro.hasSave and Intro.clock >= promptStart() and Intro.leaving == 0 then
    if playdate.buttonJustPressed(playdate.kButtonUp) then Intro.choice = 1 end
    if playdate.buttonJustPressed(playdate.kButtonDown) then Intro.choice = 2 end
  end
  local pressed = playdate.buttonJustPressed(playdate.kButtonA)
    or playdate.buttonJustPressed(playdate.kButtonB)
  if pressed and Intro.leaving == 0 then
    if Intro.clock < promptStart() then
      -- skip ahead to the finished title; a second press starts the game
      Intro.clock = promptStart()
      Intro.t = math.min(Intro.clock, T.duration)
      Intro.base = playdate.getCurrentTimeMilliseconds() - Intro.clock
    else
      Intro.leaving = 1
    end
  end

  Intro.draw(Intro.t)
  if Intro.clock >= promptStart() then
    if Intro.hasSave then drawMenu(Intro.clock) else drawPrompt(Intro.clock) end
  end

  if Intro.leaving > 0 then -- dither to black, then hand over to the game
    gfx.setColor(gfx.kColorBlack)
    gfx.setDitherPattern(Intro.leaving / FADE_FRAMES, gfx.image.kDitherTypeBayer8x8)
    gfx.fillRect(0, 0, SCREEN_W, SCREEN_H)
    gfx.setColor(gfx.kColorBlack)
    Intro.leaving = Intro.leaving + 1
    if Intro.leaving > FADE_FRAMES then finish() end
  end
end
