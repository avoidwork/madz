#include <stdio.h>
#include <string.h>

int main(void) {
	char buf[16];
	char input[64];
	gets(input);
	strcpy(buf, input);
	printf("%s\n", buf);
	return 0;
}
