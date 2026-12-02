-- Citlali (Playdate). Entry point.
-- Milestone M1: move and roll in a 2x2-screen room with a scrolling camera.
import "CoreLibs/graphics"
import "CoreLibs/sprites"
import "CoreLibs/timer"

import "core/config"
import "rooms/valle_2x2"
import "world/room"
import "world/camera"
import "entities/player"
import "ui/hud"

local gfx = playdate.graphics

gfx.setBackgroundColor(gfx.kColorBlack)

Room.load(Rooms.valle_2x2)
Player.create(Room.current.spawn.x, Room.current.spawn.y)
Camera.follow(Player.sprite.x, Player.sprite.y - 8)
HUD.create()

function playdate.update()
  Player.update()
  Room.update()
  Camera.follow(Player.sprite.x, Player.sprite.y - 8)
  HUD.update()
  gfx.sprite.update()
  playdate.timer.updateTimers()
end
