-- Citlali (Playdate). Entry point.
-- Milestone M3: tutorial rooms (Valle -> A -> B -> C), items and gates, a sword,
-- the flashlight (crank) and a HUD that dims with the light. Opens with the intro.
import "CoreLibs/graphics"
import "CoreLibs/sprites"
import "CoreLibs/timer"

import "core/config"
import "core/flags"
import "data/strings"
import "data/items"
import "data/intro_timing"
import "rooms/index"
import "systems/light"
import "ui/dialog"
import "ui/intro"
import "world/room"
import "world/camera"
import "world/room_manager"
import "entities/enemy"
import "entities/player"
import "ui/hud"
import "debug/hook"

local gfx = playdate.graphics

gfx.setBackgroundColor(gfx.kColorBlack)

Player.create(0, 0)
RoomManager.startGame()
HUD.create()

function playdate.update()
  if Intro.active then -- title screen: nothing else runs until A
    Intro.update()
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
end

-- Test builds (tools/playtest.ps1) define AutoTest in debug/hook.lua: scripted inputs.
-- They skip the intro unless the script asks for it (AutoTest.intro).
if not AutoTest or AutoTest.intro then Intro.start() end
if AutoTest then AutoTest.install() end
