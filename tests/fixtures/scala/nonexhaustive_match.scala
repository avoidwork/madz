// Non-exhaustive pattern match on a sealed trait
sealed trait Animal
case class Dog() extends Animal
case class Cat() extends Animal

object Main {
	def describe(a: Animal): String = a match {
		case Dog() => "dog"
	}
}
