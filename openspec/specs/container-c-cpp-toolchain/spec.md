# container-c-cpp-toolchain Specification

## Purpose

TBD - created by archiving change c-cpp-tooling-and-review-catalog. Update Purpose after archive.

## Requirements

### Requirement: C/C++ analysis tooling installed in the container image

The container image SHALL include the C/C++ compiler, formatter, and static analyzers `clang`, `clang-format`, `clang-tidy`, and `cppcheck` in the runtime stage's package install, so that C/C++ codebases landing in the factory's path can be compiled, formatted, and statically analyzed inside the container.

#### Scenario: C/C++ tools are in the Dockerfile package list

- **WHEN** the Dockerfile runtime stage is parsed
- **THEN** `clang`, `clang-format`, `clang-tidy`, and `cppcheck` appear in the runtime stage's package install command

#### Scenario: C/C++ tools are available in the container

- **WHEN** the container is built and started
- **THEN** `clang --version`, `clang-format --version`, `clang-tidy --version`, and `cppcheck --version` each execute successfully without "command not found"

#### Scenario: A C/C++ source file compiles in the built image

- **WHEN** a C or C++ source file is compiled inside the built image
- **THEN** compilation succeeds using the installed toolchain

### Requirement: Build-time C/C++ toolchain assertion

The image build SHALL fail if the C/C++ toolchain is incomplete, so that a broken toolchain is caught at build time rather than at first use.

#### Scenario: Build fails when a tool is missing

- **WHEN** the image build runs and `clang`, `clang-tidy`, or `cppcheck` is absent or errors
- **THEN** the build fails with a non-zero exit and a diagnostic message

#### Scenario: Build succeeds when the toolchain is complete

- **WHEN** the image build runs and `clang --version`, `clang-tidy --version`, and `cppcheck --version` all succeed
- **THEN** the build proceeds past the assertion

### Requirement: Toolchain versions are not pinned

The C/C++ toolchain SHALL be installed from the distribution's package repositories without version pinning, matching how the image's other distribution-provided language toolchains are installed, so that the image tracks stable distribution releases.

#### Scenario: Packages come from the distribution repositories

- **WHEN** the Dockerfile runtime stage is parsed
- **THEN** the C/C++ packages are installed from the distribution package manager with no version constraint
