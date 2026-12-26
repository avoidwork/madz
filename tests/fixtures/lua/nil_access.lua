-- Unsafe nil access: indexing a possibly-nil table
local t = {}
local value = t.missing.field
print(value)
