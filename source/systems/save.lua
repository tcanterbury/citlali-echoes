-- Save / load (spec 15, M4). One slot, written to the Playdate datastore (file "save").
--
-- What is saved: every Flags key (items, cards, cut vines, opened chests, solved puzzles),
-- hearts, the flashlight battery, and where the player last entered a room.
-- Continue puts them back at that entry point (like being knocked out does), so a room
-- is always loaded fresh: no half-solved room state is needed beyond Flags.
--
-- It saves by itself: Save.dirty is set by Flags.give and by every room change, and
-- Save.update() (once a frame, from main.lua) writes the file at most once per frame.
Save = {
  dirty = false,
  enabled = false, -- off until the game proper starts (the title screen never saves)
}

local FILE = "save"
local VERSION = 1

local function read()
  local d = playdate.datastore.read(FILE)
  if type(d) == "table" and d.v == VERSION and Rooms[d.room] then return d end
  return nil
end

function Save.exists()
  return read() ~= nil
end

function Save.write()
  local a = RoomManager.arrival
  if not a then return end
  local flags = {}
  for k, v in pairs(Flags.set) do
    if v then flags[k] = true end
  end
  playdate.datastore.write({
    v = VERSION,
    flags = flags,
    hp = Player.hp, maxHp = Player.maxHp,
    battery = Light.battery, cacao = Wallet.cacao,
    room = a.room, door = a.door, spawn = a.spawn,
    x = a.x, y = a.y, dx = a.dx, dy = a.dy,
  }, FILE)
  Save.dirty = false
end

function Save.update()
  if Save.dirty and Save.enabled then Save.write() end
end

-- New game: forget the saved game (the flags in memory are already empty at boot).
function Save.wipe()
  playdate.datastore.delete(FILE)
  Save.dirty = false
end

-- Continue: put everything back. Call before the first wipe-in. Returns false if
-- there is nothing (valid) to load.
function Save.apply()
  local d = read()
  if not d then return false end
  Flags.set = d.flags or {}
  Player.maxHp = d.maxHp or Player.maxHp
  Player.hp = math.max(1, math.min(d.hp or Player.maxHp, Player.maxHp))
  Light.battery = d.battery or Light.battery
  Wallet.cacao = d.cacao or 0
  RoomManager.resume(d)
  return true
end
