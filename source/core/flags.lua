-- What the player owns / has done. Gates ask Flags.has("roll"), etc. (spec 6.2).
-- Not saved yet: save/load arrives with M4 (playdate.datastore).
Flags = { set = {} }

function Flags.has(key)
  return Flags.set[key] == true
end

function Flags.give(key)
  Flags.set[key] = true
end
