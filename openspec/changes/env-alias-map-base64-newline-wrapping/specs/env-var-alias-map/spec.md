# Spec Delta

## MODIFIED Requirements

### Requirement: Strict validation of the map
The system SHALL validate the decoded map strictly. Whitespace (including newlines
introduced by `base64` line wrapping) SHALL be stripped from the raw environment
value before validation and decoding, so wrapped base64 is accepted. Invalid base64
after stripping, non-object JSON, arrays, nested objects, and empty keys or values
each throw an error naming the map variable and the defect. The map is never silently
ignored when broken.

#### Scenario: Invalid base64 throws naming the map variable
- **WHEN** `MADZ_ENV_ALIAS_MAP` holds a value that is not valid base64 after whitespace stripping
- **THEN** the loader throws an error naming `MADZ_ENV_ALIAS_MAP` and the base64 defect

#### Scenario: Newline-wrapped base64 decodes correctly
- **WHEN** `MADZ_ENV_ALIAS_MAP` holds base64-encoded JSON wrapped across multiple lines (e.g., a newline every 76 characters, as GNU `base64` produces by default)
- **THEN** the loader strips the whitespace and decodes the map to the same object as its single-line form

#### Scenario: Non-object JSON throws naming the map variable
- **WHEN** `MADZ_ENV_ALIAS_MAP` decodes to a non-object JSON value (e.g., a string or number)
- **THEN** the loader throws an error naming `MADZ_ENV_ALIAS_MAP` and the non-object defect

#### Scenario: Array map throws naming the map variable
- **WHEN** `MADZ_ENV_ALIAS_MAP` decodes to a JSON array
- **THEN** the loader throws an error naming `MADZ_ENV_ALIAS_MAP` and the array defect

#### Scenario: Nested object value throws naming the map variable
- **WHEN** `MADZ_ENV_ALIAS_MAP` decodes to an object whose value is a nested object
- **THEN** the loader throws an error naming `MADZ_ENV_ALIAS_MAP` and the nested-object defect

#### Scenario: Empty key or value throws naming the map variable
- **WHEN** `MADZ_ENV_ALIAS_MAP` decodes to an object with an empty key or an empty value
- **THEN** the loader throws an error naming `MADZ_ENV_ALIAS_MAP` and the empty-key-or-value defect