# container-lua-toolchain Specification

## Purpose

The container image provides a functional Lua toolchain — lua5.4, luajit, luarocks, and luacheck — verified at build time, so the software factory can run, lint, and statically analyze Lua codebases.

## Requirements

### Requirement: Lua analysis tooling present

The container image SHALL include lua5.4, luajit, luarocks, and luacheck, so that the software factory can run, lint, and statically analyze Lua source code.

#### Scenario: Tooling installed in the runtime image

- **WHEN** the runtime image is built
- **THEN** the `lua5.4`, `luajit`, `luarocks`, and `luacheck` binaries are available on PATH

### Requirement: Build-time Lua toolchain assertion

The image build SHALL fail if the Lua toolchain is incomplete, so that a broken toolchain is caught at build time rather than at first use.

#### Scenario: Complete toolchain passes the assertion

- **WHEN** the image build reaches the Lua toolchain assertion
- **THEN** the build succeeds if `lua5.4` and `luacheck` both report their versions

#### Scenario: Incomplete toolchain fails the assertion

- **WHEN** either `lua5.4` or `luacheck` is missing or fails to report its version
- **THEN** the image build fails
