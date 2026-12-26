-- Shadowed local variable: redeclared in same scope
local x = 1
local function f()
	local x = 2
	return x
end
print(f())
