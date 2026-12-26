// Implicit conversion (unbounded implicit def)
object Main {
	implicit def intToString(i: Int): String = i.toString

	def main(args: Array[String]): Unit = {
		val s: String = 42
		println(s)
	}
}
