-- Citlali (Playdate). Entry point.
-- Milestone M4 (in progress): saving, chests, the first cave. Built on M3: tutorial rooms (Valle -> A -> B -> C), items and gates, a sword,
-- the flashlight (crank) and a HUD that dims with the light. Opens with the intro.
import "CoreLibs/graphics"
import "CoreLibs/sprites"
import "CoreLibs/timer"

import "core/config"
import "core/flags"
import "data/strings"
import "data/items"
import "data/intro_timing"
import "data/loteria"
import "rooms/index"
import "systems/light"
import "systems/save"
import "ui/dialog"
import "ui/intro"
import "ui/equipment"
import "world/room"
import "world/cave"
import "world/forge"
import "ui/bellows"
import "world/camera"
import "world/room_manager"
import "entities/boss"
import "entities/enemy"
import "entities/player"
import "ui/hud"
import "debug/hook"

local gfx = playdate.graphics

gfx.setBackgroundColor(gfx.kColorBlack)

Player.create(0, 0)
RoomManager.startGame()
HUD.create()
Equipment.install()

function playdate.update()
  Crank.change = playdate.getCrankChange()
  if Intro.active then -- title screen: nothing else runs until A
    Intro.update()
    return
  end
  if Equipment.active then -- pause screen (system Menu > Equipment): the game is frozen
    Equipment.update()
    return
  end
  if Bellows.active then -- the forge minigame: the world waits
    Bellows.update()
    return
  end
  -- paused: a dialog box is open, or a room change / wipe is running
  local running = not RoomManager.busy() and not Dialog.active()
  if running then
    Player.update()
    Room.update()
    Light.update()
  end
  Dialog.update()
  RoomManager.update()
  Camera.follow(Player.sprite.x, Player.sprite.y - 8)
  Light.render()
  HUD.update()
  gfx.sprite.update()
  playdate.timer.updateTimers()
  Save.update()
end

-- The crank dock is the pause button: fold the crank in to open the Equipment screen, pull
-- it out to close it again (system Menu > Equipment and B also work). The crank charges the
-- flashlight, so putting it away is the natural "stop and look at my gear".
function playdate.crankDocked()
  Equipment.open()
end

function playdate.crankUndocked()
  if Equipment.active then Equipment.close() end
end

-- Test builds (tools/playtest.ps1) define AutoTest in debug/hook.lua: scripted inputs.
-- They skip the intro unless the script asks for it (AutoTest.intro).
if not AutoTest or AutoTest.intro then Intro.start() else Save.enabled = true end
if AutoTest then AutoTest.install() end
