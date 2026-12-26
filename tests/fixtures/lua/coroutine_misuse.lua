-- Coroutine misuse: resume without yield guard in body
local co = coroutine.create(function()
	return 1
end)
coroutine.resume(co)
