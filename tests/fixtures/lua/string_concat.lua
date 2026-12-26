-- String concatenation in a loop (hot path)
local parts = {}
for i = 1, 1000 do
	parts[i] = "item" .. i
end
local result = table.concat(parts, ",")
print(result)
