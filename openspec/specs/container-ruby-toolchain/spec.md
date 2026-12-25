# container-ruby-toolchain Specification

## Purpose

The container image provides a functional Ruby toolchain — interpreter, Bundler, Rails, and the native-gem build libraries — verified at build time, so the software factory can build, run, and test Ruby and Rails projects it is asked to work on.

## Requirements

### Requirement: Native gem build dependencies present

The container image SHALL include the native development libraries required to compile the gems that Ruby on Rails depends on, so that `bundle install` of a standard Rails application succeeds without missing-header errors.

#### Scenario: Native gem compiles in the built image
- **WHEN** a native gem requiring SQLite or YAML headers (e.g. `sqlite3`, `psych`) is installed in the built image
- **THEN** the gem compiles successfully without missing-header or missing-library errors

### Requirement: Bundler and Rails installed at pinned versions

The container image SHALL include Bundler and Ruby on Rails installed as system gems at explicitly pinned versions, so that dependency resolution is deterministic and auditable across image rebuilds.

#### Scenario: Bundler and Rails are on PATH
- **WHEN** `bundle --version` and `rails --version` are run in the built image
- **THEN** both commands succeed and print their versions

#### Scenario: Gem versions are pinned
- **WHEN** the image is rebuilt from the same Dockerfile
- **THEN** the installed Bundler and Rails versions are identical, because the install layer pins exact versions

### Requirement: Build-time toolchain assertion

The image build SHALL fail if the Ruby toolchain is incomplete, so that a broken toolchain is caught at build time rather than at first use.

#### Scenario: Build fails when a tool is missing
- **WHEN** the image build runs and `ruby`, `bundle`, or `rails` is absent or errors
- **THEN** the build fails with a non-zero exit and a diagnostic message

#### Scenario: Build succeeds when the toolchain is complete
- **WHEN** the image build runs and `ruby --version`, `bundle --version`, and `rails --version` all succeed
- **THEN** the build proceeds past the assertion
