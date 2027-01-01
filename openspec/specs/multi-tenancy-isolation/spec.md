# multi-tenancy-isolation Specification

## Purpose

Provides per-user resource isolation for the Agent Protocol server: thread ownership tags with IDOR enforcement, per-user store namespace scoping, role-based access control on mutating endpoints, and per-user permission override resolution.

## Requirements

### Requirement: Thread ownership tags

The system SHALL tag every Agent Protocol thread with the identity of the user who created it, and SHALL set that owner from the authenticated request identity rather than from client-supplied data.

#### Scenario: Thread created by an authenticated user

- **WHEN** an authenticated user creates a thread via `POST /threads`
- **THEN** the thread record carries an owner equal to that user's identity

#### Scenario: Thread created in unconfigured-auth mode

- **WHEN** a thread is created while no authentication is configured
- **THEN** the thread is created with no owner and remains accessible as in single-user mode

### Requirement: Thread ownership enforcement

The system SHALL reject access to a thread owned by another user on every thread route and run route, responding 404 without disclosing that the thread exists.

#### Scenario: Reading another user's thread

- **WHEN** user B requests `GET /threads/{id}` for a thread owned by user A
- **THEN** the server responds 404 with a generic not-found message

#### Scenario: Patching another user's thread

- **WHEN** user B sends `PATCH /threads/{id}` for a thread owned by user A
- **THEN** the server responds 404 and the thread is unmodified

#### Scenario: Deleting another user's thread

- **WHEN** user B sends `DELETE /threads/{id}` for a thread owned by user A
- **THEN** the server responds 404 and the thread still exists for user A

#### Scenario: Running on another user's thread

- **WHEN** user B sends `POST /runs/wait` referencing a thread id owned by user A
- **THEN** the server creates a fresh thread for user B and user A's thread is untouched

### Requirement: Per-user store namespace scoping

The system SHALL scope all `/store/items` writes and searches to the authenticated user by prefixing the namespace server-side, and SHALL NOT allow a client-supplied namespace to escape that scope.

#### Scenario: Same key written by two users

- **WHEN** user A and user B each write key `k` in namespace `mem`
- **THEN** each user's subsequent search of namespace `mem` returns only their own item

#### Scenario: Namespace prefix is server-controlled

- **WHEN** a client supplies a namespace containing segments resembling another user's scope
- **THEN** the stored namespace still begins with the server-assigned user prefix and the item is not visible to the other user

### Requirement: Workspace role-based access control

The system SHALL enforce an `admin > member > viewer` role hierarchy on Agent Protocol endpoints: viewers may only read, members may additionally create threads, run, and write store items, and admins may additionally delete threads and write thread state. Denied requests SHALL receive a generic 403.

#### Scenario: Viewer attempts a mutation

- **WHEN** a viewer sends `POST /threads`
- **THEN** the server responds 403 and no thread is created

#### Scenario: Member attempts an admin-only mutation

- **WHEN** a member sends `DELETE /threads/{id}` for their own thread
- **THEN** the server responds 403 and the thread still exists

#### Scenario: Admin performs a mutation

- **WHEN** an admin sends `DELETE /threads/{id}` for their own thread
- **THEN** the server responds 200 and the thread is deleted

#### Scenario: Ownership checked before role denial

- **WHEN** a viewer requests a thread owned by another user
- **THEN** the server responds 404 (not 403), so the response does not confirm the thread exists

### Requirement: Per-user permission override resolution

The system SHALL resolve a user's permission profile by shallow-merging a per-user override profile over a defaults profile, keyed by user id, and SHALL return the defaults unchanged for users without an override. Override objects SHALL NOT be able to introduce prototype-pollution keys.

#### Scenario: Override wins over defaults

- **WHEN** a user has an override profile that sets a key also present in defaults
- **THEN** the resolved profile carries the override's value for that key

#### Scenario: Defaults fill gaps

- **WHEN** a user's override profile omits keys present in defaults
- **THEN** the resolved profile carries the defaults' values for those keys

#### Scenario: Unknown user

- **WHEN** a user id with no override profile is resolved
- **THEN** the resolved profile equals the defaults profile

#### Scenario: Polluting override keys are ignored

- **WHEN** an override profile contains `__proto__` or `constructor` keys
- **THEN** the resolved profile is unaffected and the object's prototype is intact
