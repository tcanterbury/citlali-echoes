-- Equipment / pause screen (spec 10.3). Opened by folding the crank into its dock (main.lua)
-- or from the system Menu entry "Equipment". Left/right: page. Up/down: pick an item.
-- B or pulling the crank out: close. The game is frozen while it is up
-- (main.lua skips every other update) and it is always drawn at full brightness.
--
-- Pages: ITEMS (gear you own, what A and B do), STATUS (hearts, battery), LOTERIA
-- (the 54-card collection, cards fill in as Flags "card_<n>" are given), JOURNAL
-- (empty until the Codex Lens exists). Drawn straight to the screen, white page / black ink.
local gfx = playdate.graphics

Equipment = { active = false, page = 1, cursor = 1 }

local W, H = Config.SCREEN_W, Config.SCREEN_H
local PAGES = { "ITEMS", "STATUS", "LOTERIA", "JOURNAL" }
-- gear in menu order, and what each does
local GEAR = {
  { id = "machete", tag = "A" },
  { id = "roll", tag = "B" },
  { id = "flashlight", tag = "AUTO" },
  { id = "lazo", tag = "B" },
}
local SLOTS = 6 -- rows in the item list

local tiles, big = {}, {}      -- cached icon images (black tile, and a 2x version)
local thumbs = {}              -- cached Loteria card thumbnails
local heartFull, heartEmpty
local boldFont

local function icon(name)
  return gfx.image.new("images/items/" .. name)
end

-- an item icon on a black 20x20 tile (the icons are white)
local function tile(item)
  if not tiles[item] then
    local img = gfx.image.new(20, 20, gfx.kColorBlack)
    gfx.pushContext(img)
    icon(Items[item].icon):draw(2, 2)
    gfx.popContext()
    tiles[item] = img
  end
  return tiles[item]
end

local function bigTile(item)
  if not big[item] then
    big[item] = tile(item):scaledImage(2)
  end
  return big[item]
end

local function owned()
  local list = {}
  for _, g in ipairs(GEAR) do
    if Flags.has(g.id) then list[#list + 1] = g end
  end
  return list
end

local function text(str, x, y, white)
  if white then gfx.setImageDrawMode(gfx.kDrawModeFillWhite) end
  gfx.drawText(str, x, y)
  gfx.setImageDrawMode(gfx.kDrawModeCopy)
end

local function bold(str, x, y, white)
  local prev = gfx.getFont()
  gfx.setFont(boldFont)
  text(str, x, y, white)
  gfx.setFont(prev)
end

-- ---- pages ----------------------------------------------------------------------
local function drawItems()
  local list = owned()
  Equipment.cursor = math.max(1, math.min(Equipment.cursor, math.max(1, #list)))
  for i = 1, SLOTS do
    local y = 36 + (i - 1) * 28
    local g = list[i]
    if g then
      local sel = i == Equipment.cursor
      if sel then
        gfx.setColor(gfx.kColorBlack)
        gfx.fillRect(10, y - 2, 176, 26)
      end
      tile(g.id):draw(14, y + 1)
      if sel then gfx.setImageDrawMode(gfx.kDrawModeFillWhite) end
      gfx.drawTextInRect(Items[g.id].name, 40, y + 2, 142, 24, nil, "...", kTextAlignment.left, boldFont)
      gfx.setImageDrawMode(gfx.kDrawModeCopy)
    else
      gfx.setColor(gfx.kColorBlack)
      gfx.setDitherPattern(0.7, gfx.image.kDitherTypeBayer4x4)
      gfx.drawRect(14, y + 1, 20, 20)
      gfx.setColor(gfx.kColorBlack)
    end
  end
  -- detail panel
  gfx.setColor(gfx.kColorBlack)
  gfx.drawRect(196, 34, 192, 172)
  local g = list[Equipment.cursor]
  if g then
    local it = Items[g.id]
    bigTile(g.id):draw(206, 44)
    gfx.drawTextInRect(it.name, 252, 44, 130, 44, nil, "...", kTextAlignment.left, boldFont)
    local tag = ({ A = "A button", B = "B button", AUTO = "Automatic" })[g.tag]
    text(tag, 206, 92)
    gfx.drawTextInRect(it.text, 206, 116, 172, 86)
  else
    text("Nothing yet.", 206, 44)
    gfx.drawTextInRect("Look for gear on the pedestals.", 206, 66, 172, 60)
  end
end

local function drawStatus()
  local hp, maxHp = Player.hp, Player.maxHp
  bold("HEARTS", 20, 40)
  gfx.setImageDrawMode(gfx.kDrawModeInverted) -- white icons -> black ink on the page
  for i = 1, maxHp // 2 do
    local x = 20 + (i - 1) * 40
    local units = hp - (i - 1) * 2
    heartEmpty:scaledImage(2):draw(x, 62)
    if units >= 2 then
      heartFull:scaledImage(2):draw(x, 62)
    elseif units == 1 then
      gfx.setClipRect(x, 62, 16, 32)
      heartFull:scaledImage(2):draw(x, 62)
      gfx.clearClipRect()
    end
  end
  gfx.setImageDrawMode(gfx.kDrawModeCopy)
  local hearts = (hp % 2 == 0) and tostring(hp // 2) or string.format("%.1f", hp / 2)
  text(string.format("%s of %d", hearts, maxHp // 2), 150, 72)

  bold("FLASHLIGHT", 20, 120)
  if Flags.has("flashlight") then
    local frac = Light.charge
    gfx.setColor(gfx.kColorBlack)
    gfx.drawRect(20, 146, 220, 22)
    gfx.fillRect(24, 150, math.floor(212 * frac + 0.5), 14)
    gfx.fillRect(240, 152, 4, 10)
    text(string.format("%d%%", math.floor(frac * 100 + 0.5)), 256, 148)
    text("Turn the crank to recharge.", 20, 176)
  else
    text("You have not found it yet.", 20, 148)
  end
end

local function thumb(card)
  if not thumbs[card.n] then
    local img = gfx.image.new("images/loteria/" .. card.file)
    thumbs[card.n] = img and img:scaledImage(0.25)
  end
  return thumbs[card.n]
end

local function drawLoteria()
  local got = 0
  for _, c in ipairs(Loteria.cards) do
    if Flags.has("card_" .. c.n) then got = got + 1 end
  end
  bold(string.format("LOTERIA  %d / %d", got, #Loteria.cards), 14, 32)
  local cols, cw, ch = 9, 41, 26
  for i, c in ipairs(Loteria.cards) do
    local col, row = (i - 1) % cols, (i - 1) // cols
    local x, y = 14 + col * cw + 9, 52 + row * ch
    if Flags.has("card_" .. c.n) then
      local t = thumb(c)
      gfx.setColor(gfx.kColorBlack)
      gfx.drawRect(x, y, 18, 23)
      if t then t:draw(x + 1, y + 1) end
    else
      gfx.setColor(gfx.kColorBlack)
      gfx.setDitherPattern(0.6, gfx.image.kDitherTypeBayer4x4)
      gfx.drawRect(x, y, 18, 23)
      gfx.setColor(gfx.kColorBlack)
    end
  end
end

local function drawJournal()
  bold("JOURNAL", 14, 32)
  text("No entries yet.", 20, 64)
  gfx.drawTextInRect("Carvings you translate with the Codex Lens, and the story of Citlali so far, will be written here.",
    20, 92, 360, 80)
end

local PAGE_FN = { drawItems, drawStatus, drawLoteria, drawJournal }

-- ---- the screen ------------------------------------------------------------------
local function draw()
  gfx.setDrawOffset(0, 0)
  gfx.setImageDrawMode(gfx.kDrawModeCopy)
  gfx.clear(gfx.kColorWhite)
  gfx.setColor(gfx.kColorBlack)
  gfx.drawRect(0, 0, W, H)
  gfx.drawRect(2, 2, W - 4, H - 4)
  -- tabs
  for i, name in ipairs(PAGES) do
    local x = 10 + (i - 1) * 96
    if i == Equipment.page then
      gfx.setColor(gfx.kColorBlack)
      gfx.fillRect(x, 8, 92, 20)
      bold(name, x + 46 - gfx.getTextSize(name) // 2 - 2, 11, true)
    else
      gfx.setColor(gfx.kColorBlack)
      gfx.drawRect(x, 8, 92, 20)
      bold(name, x + 46 - gfx.getTextSize(name) // 2 - 2, 11, false)
    end
  end
  PAGE_FN[Equipment.page]()
  -- footer
  gfx.setColor(gfx.kColorBlack)
  gfx.drawLine(10, 214, W - 10, 214)
  local x = 14
  text("LEFT/RIGHT page", x, 220)
  x = x + gfx.getTextSize("LEFT/RIGHT page") + 22
  if Equipment.page == 1 then text("UP/DOWN select", x, 220) end
  text("B close", W - 14 - gfx.getTextSize("B close"), 220)
end

function Equipment.open()
  if Equipment.active or Intro.active or Dialog.active() or RoomManager.busy() or Player.dead then
    return
  end
  boldFont = boldFont or gfx.getSystemFont(gfx.font.kVariantBold)
  heartFull = heartFull or icon("heart")
  heartEmpty = heartEmpty or icon("heart_empty")
  Equipment.active = true
  Equipment.page = 1
  Equipment.cursor = 1
  draw()
end

function Equipment.close()
  Equipment.active = false
  gfx.setImageDrawMode(gfx.kDrawModeCopy)
  gfx.clear(gfx.kColorBlack)
  Camera.reset() -- the next Camera.follow puts the draw offset back
  gfx.sprite.redrawBackground() -- the sprite engine does not know we drew over the screen
end

-- Call once a frame while Equipment.active (instead of the game update).
function Equipment.update()
  if playdate.buttonJustPressed(playdate.kButtonB) then
    Equipment.close()
    return
  end
  if playdate.buttonJustPressed(playdate.kButtonLeft) then
    Equipment.page = (Equipment.page - 2) % #PAGES + 1
  elseif playdate.buttonJustPressed(playdate.kButtonRight) then
    Equipment.page = Equipment.page % #PAGES + 1
  elseif Equipment.page == 1 then
    if playdate.buttonJustPressed(playdate.kButtonUp) then
      Equipment.cursor = math.max(1, Equipment.cursor - 1)
    elseif playdate.buttonJustPressed(playdate.kButtonDown) then
      Equipment.cursor = math.min(math.max(1, #owned()), Equipment.cursor + 1)
    end
  end
  draw()
end

-- Add "Equipment" to the system Menu (once, at boot).
function Equipment.install()
  playdate.getSystemMenu():addMenuItem("Equipment", Equipment.open)
end
