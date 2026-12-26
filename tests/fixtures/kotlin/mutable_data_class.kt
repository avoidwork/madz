package com.example

data class User(var name: String, var age: Int)

fun main() {
	val user = User("Alice", 30)
	user.name = "Bob"
	println(user)
}
