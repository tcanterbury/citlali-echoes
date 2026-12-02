-- Shared constants. See docs/GAME_SPEC.md.
Config = {
  TILE = 16,          -- tile size in px (25 x 15 tiles per 400 x 240 screen)
  SCREEN_W = 400,
  SCREEN_H = 240,

  PLAYER_SPEED = 2.0, -- px per frame at 30 FPS (tuning)
  ROLL_SPEED = 4.5,   -- px per frame while rolling (tuning)
  ROLL_FRAMES = 8,    -- length of a roll (tuning)
  ROLL_COOLDOWN = 10, -- frames before the next roll (tuning)
}
