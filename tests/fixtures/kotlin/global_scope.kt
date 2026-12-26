package com.example

import kotlinx.coroutines.GlobalScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

fun main() {
	GlobalScope.launch {
		delay(1000)
		println("done")
	}
}
