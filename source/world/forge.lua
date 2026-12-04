-- The forge hub (M5 slice 2, spec 6.6). Xipe Totec, the smith, works copper ore into a better
-- sword for cacao. Placeholder art and words: the god's real look and voice need the cultural
-- consultation in spec section 14 before release.
--
-- Before the ore is found (Flags found_copper_ore) the stall is shuttered and cold. After it,
-- the forge burns and the smith stands beside it. Forging: pay cacao, then the bellows
-- minigame (ui/bellows.lua) -> flag sword_t1 (Player.damage reads it).
local gfx = playdate.graphics

Forge = {}

local function tier()
  local t = 0
  for i = 1, 4 do if Flags.has("sword_t" .. i) then t = i end end
  return t
end
Forge.tier = tier

function Forge.hasOre()
  return Flags.has("found_copper_ore") and not Flags.has("ore_spent")
end

local function forged()
  Flags.give("ore_spent")
  Flags.give("sword_t1")
  Wallet.add(-Config.FORGE_PRICE[1])
  Dialog.show(Strings.forge_done, gfx.image.new("images/items/sword"))
end

-- Talk to the smith (A).
function Forge.talk()
  if tier() >= 1 then
    Dialog.show(Strings.forge_again)
  elseif not Forge.hasOre() then
    Dialog.show(Strings.forge_need_ore)
  else
    local price = Config.FORGE_PRICE[1]
    if Wallet.cacao < price then
      Dialog.show(string.format(Strings.forge_poor, price, Wallet.cacao))
    else
      Dialog.show(string.format(Strings.forge_offer, price), nil, function()
        Bellows.start(forged)
      end)
    end
  end
end

-- Build the stall for one Smith entity (x, y = bottom-centre of the forge).
function Forge.build(g, image, world, track)
  local open = Flags.has("found_copper_ore")
  local base = gfx.sprite.new(image(open and "images/props/forge" or "images/props/shutter"))
  base:setCenter(0.5, 1.0)
  base:moveTo(g.x + 10, g.y)
  base:setZIndex(g.y)
  base:setCollideRect(0, 8, 32, 16)
  world(base):add()
  track(base)
  local ix, iy, use = g.x + 10, g.y, function() Dialog.show(Strings.forge_shut) end
  if open then
    local s = gfx.sprite.new(image("images/sprites/smith"))
    s:setCenter(0.5, 1.0)
    s:moveTo(g.x - 14, g.y)
    s:setZIndex(g.y)
    s:setCollideRect(3, 10, 10, 6)
    world(s):add()
    track(s)
    ix, iy, use = g.x - 14, g.y, Forge.talk
  end
  Room.interactables[#Room.interactables + 1] = { x = ix, y = iy, use = use }
end
