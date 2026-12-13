# Spec Delta

## Purpose

Provides a shared TUI hook that loads markdown entries from a directory with cancellation support, a readdir-failure fallback to an empty list, per-file transform application, and unreadable-file skipping, so panels do not repeat the loader skeleton.

## ADDED Requirements

### Requirement: Hook SHALL load markdown entries from a directory

The hook SHALL accept a directory path and a per-file transform function, read the directory, filter to `.md` files, apply the transform to each file, and return `{ entries, loading }`.

#### Scenario: Entries are loaded from a directory

- **WHEN** the hook is invoked with a directory containing `.md` files and a transform
- **THEN** it returns an array of entries produced by applying the transform to each `.md` file, and `loading` is false

#### Scenario: Directory with no markdown files

- **WHEN** the hook is invoked with a directory containing no `.md` files
- **THEN** it returns an empty entries array and `loading` is false

### Requirement: Hook SHALL fall back to an empty list on readdir failure

When the directory cannot be read, the hook SHALL return an empty entries array without throwing.

#### Scenario: Missing directory

- **WHEN** the hook is invoked with a directory path that does not exist
- **THEN** it returns an empty entries array and `loading` is false without throwing

### Requirement: Hook SHALL skip unreadable files

When a file in the directory cannot be read or statted, the hook SHALL skip that file and continue loading the remaining files without throwing.

#### Scenario: Unreadable file mid-list

- **WHEN** one file in the directory fails to read or stat while others succeed
- **THEN** the hook returns entries for the readable files and skips the unreadable one without throwing

### Requirement: Hook SHALL prevent state updates after unmount

The hook SHALL track a cancelled flag so that state updates are not applied after the component unmounts.

#### Scenario: Cancellation on unmount

- **WHEN** the component using the hook unmounts before the async load completes
- **THEN** the hook does not update state after unmount
