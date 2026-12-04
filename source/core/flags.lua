-- What the player owns / has done. Gates ask Flags.has("roll"), etc. (spec 6.2).
-- Saved by systems/save.lua: giving a flag marks the save dirty, and it is written next frame.
Flags = { set = {} }

-- The crank, read once a frame by main.lua: degrees turned since the last frame (the flashlight
-- and the cave winches both use it; playdate.getCrankChange() only reports a change once).
Crank = { change = 0 }

function Flags.has(key)
  return Flags.set[key] == true
end

function Flags.give(key)
  Flags.set[key] = true
  if Save then Save.dirty = true end
end
