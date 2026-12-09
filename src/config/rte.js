/**
 * RTE late-injection flag — single source of truth.
 *
 * The flag lives here, in a module with no schema dependency, so both the
 * config schema gate (`schemas/api.js`) and the runtime consumers
 * (`config.js` and everything that imports it) read the same resolved value.
 * `loader.js` sets it from the fully resolved config before validation, so
 * the gate sees the flag regardless of whether it was supplied via the
 * `RTE_LATE_INJECTION` env var, `config.yaml`, or `MADZ_ENV_ALIAS_MAP`.
 */

// Module-level resolved value, set by loader.js (and synced by
// config.js `_setResolvedConfig`) before the config is validated.
let rteLateInjection = false;

/**
 * Whether the harness is running in RTE late-injection mode, where it must not
 * enforce required headers or config values for provider authorization and
 * defers all auth decoration to the runtime environment (RTE).
 * @returns {boolean} True when `rteLateInjection` is enabled
 */
export function isRteLateInjection() {
	return rteLateInjection;
}

/**
 * @internal - Called by loader.js with the resolved config value before
 * validation, and by config.js `_setResolvedConfig` to keep the two in sync.
 * @param {boolean} value - The resolved `rteLateInjection` flag
 */
export function _setRteLateInjection(value) {
	rteLateInjection = value === true;
}
