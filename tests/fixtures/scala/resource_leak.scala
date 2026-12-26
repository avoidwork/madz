// Resource not managed with using/try-finally
import java.io.FileWriter

object Main {
	def write(path: String): Unit = {
		val writer = new FileWriter(path)
		writer.write("hello")
	}
}
