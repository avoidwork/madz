# Tasks

## 1. Refactor src/tui/app.js

- [x] 1.1 Extract `exitOnboarding()` and `dismissOnboarding()` helpers in the `App` component and replace the duplicated `setShowBanner(true); setShowOnboarding(false);` sequences (including the `exitRef.current()` variants) in `processOnboardingInput` and the `OnboardingPanel` `onComplete`/`onExit` callbacks. Verify no duplicated sequence remains and `npm run lint` passes on `src/tui/app.js`.

## 2. Refactor src/tui/commandParser.js

- [x] 2.1 Extract a private `#setConfig(ctx, dotPath, valueStr)` handler in `CommandParser` and use it in both the `args[0] === "set"` and bare `args[0]` branches of the `config` command. Verify both config-set paths produce identical results and `npm run lint` passes on `src/tui/commandParser.js`.

## 3. Refactor src/tui/conversationArea.js

- [x] 3.1 Extract a shared reasoning-append helper (the `endsWith(".") || endsWith("?") || endsWith("!")` + `!/^[A-Z]/` guard) and a shared streaming-segment update helper, and use them in the `reasoning` and `on_chat_model_stream` branches. Verify streaming behavior is unchanged and `npm run lint` passes on `src/tui/conversationArea.js`.

## 4. Add doc comments

- [x] 4.1 Add a JSDoc comment to the exported `BANNER_ART` constant in `src/tui/banner.js`. Verify the comment is present.
- [x] 4.2 Add a JSDoc comment to the exported `OnboardingPanel` component in `src/tui/onboardingPanel.js`. Verify the comment is present.

## 5. Verification

- [x] 5.1 Run `npm run test` and confirm the full test suite passes.
- [x] 5.2 Run `npm run lint` and confirm lint passes.

## Workflow follow-up

- Archive the change after implementation is complete.
- Verify the archived result.
