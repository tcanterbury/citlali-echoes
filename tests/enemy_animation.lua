-- Standalone Simulator hook: copy over debug/hook.lua in a disposable test build.
AutoTest = {}
function AutoTest.install()
  playdate.update = function()
    local ok, err = pcall(function()
      local names = { "snake", "crow", "coyote", "alacran", "bat", "cave_crawler",
        "stone_guardian", "shade", "gentle_spirit", "night_mischief",
        "tarantula", "horned_lizard", "beetle", "owl" }
      for _, name in ipairs(names) do
        local sheet = Enemy.images(name)
        assert(sheet:getLength() == 8, name .. " frame count")
        for i = 1, 8 do assert(sheet:getImage(i), name .. " frame " .. i) end
        assert(sheet == Enemy.images(name), name .. " shared cache")
      end
      local e = Enemy.new({ img="snake", x=200, y=150 })
      Player.sprite:moveTo(230,150)
      for i=1,4 do Enemy.update(e) end
      assert(e.animFrame == 2, "moving snake advances animation")
      e.sprite:moveTo(200,150); Player.sprite:moveTo(400,300)
      e.dx,e.dy,e.t = 0,0,10
      Enemy.update(e)
      assert(e.animFrame == 1, "idle snake resets to resting pose")
      Player.sprite:moveTo(e.sprite.x,e.sprite.y)
      Enemy.update(e)
      assert(e.sprite.x == e.sprite.x and e.sprite.y == e.sprite.y, "overlap produces finite position")
      local big = Enemy.new({img="stone_guardian",x=200,y=150})
      local x,y,w,h = big.sprite:getCollideRect()
      assert(x==7 and y==18 and w==10 and h==6, "24px frame preserves feet collider")
      big.sprite:remove()
      assert(Enemy.hit(e,2,190,150) and e.dead, "sword still kills snake")
      Enemy.update(e)
    end)
    local f = playdate.file.open("animation-result.txt",playdate.file.kFileWrite)
    f:write(ok and "PASS: 14 sheets / 112 cells; cache, movement, idle, overlap, collider, death" or tostring(err))
    f:close()
    print(ok and "ENEMY ANIMATION PASS" or err)
    playdate.update = function() end
  end
end
