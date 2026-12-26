# container-c-cpp-toolchain Specification

## Purpose

The container image provides a functional C/C++ toolchain — clang, clang-format, clang-tidy, and cppcheck — verified at build time, so the software factory can build, format, lint, and statically analyze C/C++ codebases.

## Requirements

### Requirement: C/C++ analysis tooling present

The container image SHALL include clang, clang-format, clang-tidy, and cppcheck, so that the software factory can compile, format, lint, and statically analyze C/C++ source code.

#### Scenario: Tooling installed in the runtime image

- **WHEN** the runtime image is built
- **THEN** the `clang`, `clang-format`, `clang-tidy`, and `cppcheck` binaries are available on PATH

### Requirement: Build-time C/C++ toolchain assertion

The image build SHALL fail if the C/C++ toolchain is incomplete, so that a broken toolchain is caught at build time rather than at first use.

#### Scenario: Complete toolchain passes the assertion

- **WHEN** the image build reaches the C/C++ toolchain assertion
- **THEN** the build succeeds if `clang`, `clang-tidy`, and `cppcheck` all report their versions

#### Scenario: Incomplete toolchain fails the assertion

- **WHEN** any of `clang`, `clang-tidy`, or `cppcheck` is missing or fails to report its version
- **THEN** the image build fails
