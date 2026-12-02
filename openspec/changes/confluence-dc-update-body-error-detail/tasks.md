## 1. Implementation

- [ ] 1.1 Add `id` and `type: "page"` to the `dc` update body in `src/tools/confluence/index.js`
- [ ] 1.2 Surface the server `message` in `error` and return `body` in the failure path

## 2. Tests

- [ ] 2.1 Test the `dc` update PUT body contains `id` (string), `type`, title, body and version
- [ ] 2.2 Test failure with JSON `message`, non-JSON body and empty body

## 3. Verify

- [ ] 3.1 Run `npm run test`, `npm run lint`, `npm run coverage`
