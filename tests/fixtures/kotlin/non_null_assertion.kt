package com.example

fun main() {
	val name: String? = getUserName()
	val greeting = "Hello, " + name!!
	println(greeting)
}

fun getUserName(): String? = null
