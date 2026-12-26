-- Global variable leak: assigns to undeclared global
function process()
	leaked = 42
	return leaked
end
