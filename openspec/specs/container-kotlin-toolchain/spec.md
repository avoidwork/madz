# container-kotlin-toolchain Specification

## Purpose

The container image provides a functional Kotlin compiler, verified at build time, so the software factory can compile and statically analyze Kotlin codebases.

## Requirements

### Requirement: Kotlin compiler present

The container image SHALL include the Kotlin compiler, so that the software factory can compile and statically analyze Kotlin source code.

#### Scenario: Compiler installed in the runtime image

- **WHEN** the runtime image is built
- **THEN** the `kotlinc` binary is available on PATH

### Requirement: Build-time Kotlin toolchain assertion

The image build SHALL fail if the Kotlin toolchain is incomplete, so that a broken toolchain is caught at build time rather than at first use.

#### Scenario: Complete toolchain passes the assertion

- **WHEN** the image build reaches the Kotlin toolchain assertion
- **THEN** the build succeeds if `kotlinc` reports its version

#### Scenario: Incomplete toolchain fails the assertion

- **WHEN** `kotlinc` is missing or fails to report its version
- **THEN** the image build fails
