// Mutable state in concurrent code: var in a shared object
object Counter {
	var count = 0
	def increment(): Unit = count += 1
}
