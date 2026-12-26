// Option dereference: .get on an Option without a safe accessor
object Main {
	def main(args: Array[String]): Unit = {
		val maybe: Option[String] = Some("hello")
		val value = maybe.get
		println(value)
	}
}
