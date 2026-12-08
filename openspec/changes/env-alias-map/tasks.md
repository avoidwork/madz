# Tasks

## 1. Alias map decode and validation

- [ ] 1.1 Add a module-level constant naming the alias map environment variable and a function
  that reads it, treats an unset variable as "no map", and decodes the value with
  `decodeBase64Json` (`src/config/loader.js:477`); verify with a unit test that an unset
  variable yields an empty map and a valid base64 JSON object yields that object
- [ ] 1.2 Add strict shape validation rejecting invalid base64, non-object JSON, arrays, nested
  objects, and empty keys or values, each throwing an error naming the variable and the specific
  defect; verify with unit tests asserting the thrown message for each of the five defects
- [ ] 1.3 Ensure no decoded value is logged at any level and that the thrown errors never
  interpolate a secret value; verify by asserting the thrown message and any log output contain
  the variable name and defect but not the value

## 2. Alias consultation in syncEnv

- [ ] 2.1 Consult the decoded map at the top of the `process.env` loop in `syncEnv`
  (`src/config/loader.js:355`), before the `prefixSet` check at line 360, and on a hit use the
  mapped dot-path directly, skipping the reverse-map, indexed-array, record-pattern, and
  `_derivePathFromEnvName` fallbacks; verify with a unit test that a variable whose first segment
  fails the allowlist is still placed at its mapped path
- [ ] 2.2 Assign alias-resolved values as strings, bypassing `parseValue`
  (`src/config/parse.js:6`); verify with unit tests that a purely numeric value and the string
  `true` both remain strings in the resolved config
- [ ] 2.3 Make explicit-YAML precedence explicit by logging at debug level, naming the variable
  and the path but not the value, when an alias is overridden by an existing non-empty YAML value;
  verify with a unit test that the YAML value wins and the debug record is emitted
- [ ] 2.4 Verify a variable absent from the map and an unset map both leave existing resolution
  behavior unchanged; verify with unit tests covering an unaliased variable and an empty map

## 3. Documentation

- [ ] 3.1 Add an `envAliases` section to `docs/CONFIGURATION.md` following the existing env-var
  table format, stating that the map holds variable names and config dot-paths only, never secret
  values, and that the map targets the full dot-path rather than the `DROPPED_KEYS`-stripped form;
  verify by reading the section back and confirming the documented variable name and example match
  the implementation

## 4. Integration verification

- [ ] 4.1 Run `npm run test`, `npm run lint`, and `npm run coverage` and confirm all three pass
  with the new tests included

## Workflow follow-up

- Archive the change after the project's review requirements are satisfied.
- Verify the archived result.