-- Citlali (Playdate). Entry point.
-- Milestone M2: rooms come from LDtk (levels/citlali.ldtk -> source/rooms/*.lua);
-- walking into a door wipes to black and loads the paired room.
import "CoreLibs/graphics"
import "CoreLibs/sprites"
import "CoreLibs/timer"

import "core/config"
import "rooms/index"
import "world/room"
import "world/camera"
import "world/room_manager"
import "entities/player"
import "ui/hud"

local gfx = playdate.graphics

gfx.setBackgroundColor(gfx.kColorBlack)

Player.create(0, 0)
RoomManager.startGame()
HUD.create()

function playdate.update()
  if not RoomManager.busy() then
    Player.update()
  end
  Room.update()
  RoomManager.update()
  Camera.follow(Player.sprite.x, Player.sprite.y - 8)
  HUD.update()
  gfx.sprite.update()
  playdate.timer.updateTimers()
end
