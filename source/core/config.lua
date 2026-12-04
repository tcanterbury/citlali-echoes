-- Shared constants. See docs/GAME_SPEC.md.
Config = {
  TILE = 16,          -- tile size in px (25 x 15 tiles per 400 x 240 screen)
  SCREEN_W = 400,
  SCREEN_H = 240,

  PLAYER_SPEED = 2.0, -- px per frame at 30 FPS (tuning)
  ROLL_SPEED = 4.5,   -- px per frame while rolling (tuning)
  ROLL_FRAMES = 8,    -- length of a roll (tuning)
  ROLL_COOLDOWN = 10, -- frames before the next roll (tuning)

  PLAYER_MAX_HP = 6,       -- half-hearts (3 hearts)
  INVULN_FRAMES = 45,      -- after being hit
  SWORD_FRAMES = 8,        -- swing length
  SWORD_COOLDOWN = 6,

  BATTERY_CAPACITY = 20,   -- seconds of light (tuning; spec 6.3)
  CRANK_SECONDS_PER_REV = 1.5, -- seconds of light per crank revolution (tuning)
  SWORD_DAMAGE = { 1, 2, 3, 4, 6 }, -- by sword tier 0..4 (spec 6.4); the forge sets the tier (not built yet)
  FORGE_PRICE = { 8 },    -- cacao to forge sword tier 1 (index = tier)
  WINCH_TURNS = 3,         -- crank revolutions that raise a winch gate (tuning)
  HUD_FLOOR = 0.25,        -- the HUD never dims below this density (spec 10.1)
}
