-- Text box at the bottom of the screen. Typewriter text; A skips to the end of the
-- line, then A again closes it. While a box is open the game is paused (main.lua).
-- Always full brightness (menus and dialog are not "in the cave", spec 10.1).
local gfx = playdate.graphics

Dialog = { queue = {}, current = nil, shown = 0, frame = 0, dirty = false }

local BOX_X, BOX_Y, BOX_W, BOX_H = 4, 164, 392, 72
local LINE_H = 16
local sprite, image

local function ensure()
  if sprite then return end
  image = gfx.image.new(BOX_W, BOX_H, gfx.kColorWhite)
  sprite = gfx.sprite.new(image)
  sprite:setCenter(0, 0)
  sprite:moveTo(BOX_X, BOX_Y)
  sprite:setIgnoresDrawOffset(true)
  sprite:setZIndex(20000) -- above darkness (9000) and HUD (10000), below the wipe (30000)
  sprite:add()
  sprite:setVisible(false)
end

local function nextLine()
  local prev = Dialog.current
  Dialog.current = table.remove(Dialog.queue, 1)
  Dialog.shown = 0
  Dialog.dirty = true
  sprite:setVisible(Dialog.current ~= nil)
  if prev and prev.onClose then prev.onClose() end
end

-- Break text into lines that fit `width` px (word wrap; a newline in the text forces a
-- break), so the typewriter never makes a word jump to the next line while it types.
local function wrap(text, width)
  local lines = {}
  for para in (text .. "\n"):gmatch("(.-)\n") do
    local line = ""
    for word in para:gmatch("%S+") do
      local try = (line == "") and word or (line .. " " .. word)
      if line ~= "" and gfx.getTextSize(try) > width then
        lines[#lines + 1] = line
        line = word
      else
        line = try
      end
    end
    lines[#lines + 1] = line
  end
  return lines
end

-- text: a string (use "\n" for line breaks). icon: optional 16x16 image at the left.
-- onClose: optional function called when this box is dismissed.
function Dialog.show(text, icon, onClose)
  ensure()
  local x = icon and 34 or 10
  local lines = wrap(text, BOX_W - x - 12)
  Dialog.queue[#Dialog.queue + 1] = {
    text = table.concat(lines, "\n"), lines = lines, icon = icon, born = Dialog.frame,
    onClose = onClose,
  }
  if not Dialog.current then nextLine() end
end

function Dialog.active()
  return Dialog.current ~= nil
end

local function redraw()
  local cur = Dialog.current
  gfx.pushContext(image)
  gfx.clear(gfx.kColorWhite)
  gfx.setColor(gfx.kColorBlack)
  gfx.drawRect(0, 0, BOX_W, BOX_H)
  gfx.drawRect(2, 2, BOX_W - 4, BOX_H - 4)
  local x = 10
  if cur.icon then
    gfx.fillRect(8, 8, 20, 20) -- the icons are white: give them a black tile
    cur.icon:draw(10, 10)
    x = 34
  end
  gfx.setImageDrawMode(gfx.kDrawModeCopy)
  local left = Dialog.shown
  for i, line in ipairs(cur.lines) do
    if left <= 0 then break end
    gfx.drawText(string.sub(line, 1, left), x, 8 + (i - 1) * LINE_H)
    left = left - #line - 1 -- the line break counts as one typed character
  end
  if Dialog.shown >= #cur.text and (Dialog.frame // 12) % 2 == 0 then
    gfx.drawText("(A)", BOX_W - 34, BOX_H - 20)
  end
  gfx.popContext()
  sprite:setImage(image)
  sprite:markDirty()
end

-- Call once a frame (also while paused).
function Dialog.update()
  Dialog.frame = Dialog.frame + 1
  local cur = Dialog.current
  if not cur then return end
  -- ignore the press that opened the box (it happens earlier in the same frame)
  local pressed = playdate.buttonJustPressed(playdate.kButtonA) and Dialog.frame > cur.born + 1
  local full = #cur.text
  if Dialog.shown < full then
    Dialog.shown = math.min(full, Dialog.shown + 2)
    if pressed then Dialog.shown = full end
    Dialog.dirty = true
  elseif pressed then
    nextLine()
    cur = Dialog.current
    if not cur then return end
  end
  if Dialog.dirty or Dialog.shown >= #cur.text then
    redraw()
    Dialog.dirty = false
  end
end
