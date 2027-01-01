# Spec Delta: memory-namespace-enforcement

## Purpose

Defines read-only namespace enforcement for the memory system: which memory namespaces may be read but never written, how write paths are checked against those declarations, and how refusals are reported.

## ADDED Requirements

### Requirement: Read-Only Namespace Configuration
The system SHALL accept an optional `memory.namespaces` configuration section declaring an ordered list of namespace entries, each with a `path` (relative to the memory directory) and a `readOnly` boolean. When the section is absent or empty, the system SHALL treat all memory namespaces as writable, preserving existing behavior.

#### Scenario: No namespaces configured
- **WHEN** `memory.namespaces` is absent or an empty list
- **THEN** every memory write succeeds exactly as before the feature existed

#### Scenario: Namespace declared read-only
- **WHEN** `memory.namespaces` contains `{ path: "knowledge/", readOnly: true }`
- **THEN** the `knowledge/` namespace is read-only and all other namespaces remain writable

### Requirement: Write Enforcement Under Read-Only Namespaces
The system SHALL refuse any memory write (create, update, or delete) whose resolved target path falls under a namespace declared read-only, and SHALL allow the same read and list operations to succeed. The refusal error SHALL name the offending namespace.

#### Scenario: Write refused under a read-only namespace
- **WHEN** a write targets a path under a read-only namespace
- **THEN** the write is refused with an error naming the namespace and no file is created or modified

#### Scenario: Read allowed under a read-only namespace
- **WHEN** a read or list targets a path under a read-only namespace
- **THEN** the operation succeeds and returns the entry content

#### Scenario: Write allowed outside read-only namespaces
- **WHEN** a write targets a path not under any read-only namespace
- **THEN** the write succeeds

### Requirement: Resolve Before Compare
The system SHALL resolve a candidate write path to its real location — following symlinks and normalising relative segments — before comparing it against namespace declarations, using the existing sandbox path resolver rather than a second resolver. A write SHALL NOT be able to reach a read-only namespace through a relative path, a `../` traversal, an absolute path, or a symlink.

#### Scenario: Traversal escape refused
- **WHEN** a write path contains `../` segments that resolve into a read-only namespace
- **THEN** the write is refused

#### Scenario: Symlink escape refused
- **WHEN** a symlink inside a writable directory points into a read-only namespace and a write targets it through the link
- **THEN** the write is refused because the resolved target lies under the read-only namespace

#### Scenario: Non-existent namespace path enforced
- **WHEN** a read-only namespace path does not exist on disk yet and a write targets a path beneath it
- **THEN** the write is refused

### Requirement: Fail-Closed Resolution
The system SHALL refuse a memory write when its path cannot be resolved (for example a symlink loop or a permission error), rather than allowing the write.

#### Scenario: Unresolvable path refused
- **WHEN** a write path cannot be resolved to a real location
- **THEN** the write is refused

### Requirement: Deterministic Overlap Resolution
When multiple namespace declarations match a write path, the system SHALL apply the most specific (longest matching prefix) declaration. Ties SHALL be broken deterministically by declaration order.

#### Scenario: Nested writable namespace inside read-only namespace
- **WHEN** `knowledge/` is declared read-only and `knowledge/public/` is declared writable, and a write targets `knowledge/public/`
- **THEN** the write succeeds because the more specific declaration wins

### Requirement: Non-Disclosing Refusal Errors
The refusal error for a read-only namespace violation SHALL name the namespace but SHALL NOT disclose the full resolved filesystem path to the caller.

#### Scenario: Error names namespace without resolved path
- **WHEN** a write under a read-only namespace is refused
- **THEN** the error message identifies the namespace but contains no absolute resolved filesystem path