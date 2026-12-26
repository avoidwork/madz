# container-scala-toolchain Specification

## Purpose

The container image provides a functional Scala compiler, verified at build time, so the software factory can compile and statically analyze Scala codebases.

## Requirements

### Requirement: Scala compiler present

The container image SHALL include the Scala compiler, so that the software factory can compile and statically analyze Scala source code.

#### Scenario: Compiler installed in the runtime image

- **WHEN** the runtime image is built
- **THEN** the `scala` binary is available on PATH

### Requirement: Build-time Scala toolchain assertion

The image build SHALL fail if the Scala toolchain is incomplete, so that a broken toolchain is caught at build time rather than at first use.

#### Scenario: Complete toolchain passes the assertion

- **WHEN** the image build reaches the Scala toolchain assertion
- **THEN** the build succeeds if `scala` reports its version

#### Scenario: Incomplete toolchain fails the assertion

- **WHEN** `scala` is missing or fails to report its version
- **THEN** the image build fails
