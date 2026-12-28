/**
 * Pure loop checks. They work on already-split words, never on the raw stream,
 * so how the provider cut the stream into deltas does not matter, and the cost
 * of a check depends on the window, not on how long the stream has been
 * running. Kept free of I/O so the worker thread and the unit tests run the
 * exact same code.
 *
 * Two loop shapes are detected, both over the recent word window:
 * - A recurring chain: a word sequence of `minChain`..`maxChain` words that
 *   recurs more than `threshold` times anywhere in the window. This catches a
 *   model that keeps rephrasing the same thought in different sentences across
 *   multiple paragraphs — the chains repeat even though no whole sentence is
 *   identical.
 * - A repeated run: a unit of 1..`maxRun` words repeated back-to-back more than
 *   `threshold` times. This catches stuttering ("Ottawa, Ottawa, Ottawa") and
 *   phrase/paragraph loops ("Turn off phone notifications... " repeated).
 *
 * It is deliberately simple: no fuzzy or garbled matching, no sentence-level
 * comparison.
 */

/**
 * Take the words that have completed once `delta` is appended. A word ends at
 * whitespace; a trailing piece with no whitespace after it may continue in the
 * next delta, so it is carried forward.
 * @param {string} partial - Unfinished word carried from the previous delta
 * @param {string} delta - New text
 * @returns {{ words: string[], rest: string }} Completed words and the unfinished remainder
 */
export function takeWords(partial, delta) {
	const text = partial + delta;
	const parts = text.split(/\s+/);
	const rest = /\s$/.test(text) ? "" : parts.pop();
	return { words: parts.filter(Boolean), rest };
}

/**
 * Normalize a word into a canonical token: lowercase and strip punctuation.
 * Used so that "read," and "read" count as the same token, and so that words
 * with no letters or digits (`});`, `|`, `---`) are dropped.
 * @param {string} word - The word to normalize
 * @returns {string} The normalized token
 */
export function normalize(word) {
	return word
		.toLowerCase()
		.replace(/[^\p{L}\p{N}\s]/gu, " ")
		.replace(/\s+/g, " ")
		.trim();
}

/**
 * Look for a word chain of length `minChain`..`maxChain` that recurs more than
 * `threshold` times anywhere in `words`. Chains are compared as exact normalized
 * token sequences, so they are found across sentence and paragraph boundaries,
 * not just back-to-back at the tail. Words with no letters or digits are
 * dropped, as they are structure, not content.
 * @param {string[]} words - The recent completed words
 * @param {number} threshold - Occurrences above which a chain is looping
 * @param {number} [minChain=5] - Shortest chain length to detect
 * @param {number} [maxChain=8] - Longest chain length to detect
 * @returns {{ kind: string, detail: string } | null} The matched chain context, or null
 */
export function hasRepeatedChain(words, threshold, minChain = 5, maxChain = 8) {
	const tokens = words.map(normalize).filter(Boolean);
	for (let n = minChain; n <= maxChain; n++) {
		const counts = new Map();
		for (let i = 0; i + n <= tokens.length; i++) {
			const key = tokens.slice(i, i + n).join(" ");
			const count = (counts.get(key) ?? 0) + 1;
			if (count > threshold) return { kind: "chain", detail: key };
			counts.set(key, count);
		}
	}
	return null;
}

/**
 * Look for a unit of 1..`maxRun` words repeated back-to-back more than
 * `threshold` times anywhere in `words`. This catches stuttering ("Ottawa,
 * Ottawa, Ottawa") and phrase/paragraph loops ("Turn off phone notifications...
 * " repeated). Units are compared as exact normalized token sequences. Words
 * with no letters or digits are dropped, as they are structure, not content.
 * @param {string[]} words - The recent completed words
 * @param {number} threshold - Back-to-back repeats above which a run is looping
 * @param {number} [maxRun=50] - Longest unit, in words, to detect
 * @returns {{ kind: string, detail: string } | null} The matched run context, or null
 */
export function hasRepeatedRun(words, threshold, maxRun = 50) {
	const tokens = words.map(normalize).filter(Boolean);
	const n = tokens.length;
	const copies = threshold + 1;
	for (let unit = 1; unit <= maxRun; unit++) {
		const needed = unit * copies;
		if (needed > n) break;
		for (let i = 0; i + needed <= n; i++) {
			let ok = true;
			for (let c = 1; c < copies; c++) {
				for (let k = 0; k < unit; k++) {
					if (tokens[i + k] !== tokens[i + c * unit + k]) {
						ok = false;
						break;
					}
				}
				if (!ok) break;
			}
			if (ok) return { kind: "run", detail: tokens.slice(i, i + unit).join(" ") };
		}
	}
	return null;
}

/**
 * Look for a run of identical tool calls (same tool name + same target) that
 * recurs more than `threshold` times with no state change between calls. A
 * state change is a call whose name or target differs from the previous one,
 * which resets the run. This is a distinct signal from the word-chain text
 * detector: it observes tool-call metadata, which streamed text cannot.
 * @param {Array<{name: string, target: string}>} toolCalls - Recent tool-call records
 * @param {number} [threshold=3] - Consecutive identical calls above which a loop is flagged
 * @returns {{ kind: string, detail: string } | null} The matched tool-call context, or null
 */
export function hasRepeatedToolCall(toolCalls, threshold = 3) {
	let run = 0;
	let prev = null;
	for (const call of toolCalls) {
		const name = call?.name;
		const target = call?.target;
		if (typeof name !== "string" || typeof target !== "string") continue;
		if (name === prev?.name && target === prev?.target) {
			run++;
		} else {
			run = 1;
		}
		if (run > threshold) return { kind: "tool", detail: name };
		prev = { name, target };
	}
	return null;
}

/**
 * Check the recent words (and tool calls) for a loop.
 * @param {Object} task - The check
 * @param {string[]} task.words - Recent completed words
 * @param {number} task.threshold - Occurrences above which a loop is flagged
 * @param {number} [task.minChain=5] - Shortest recurring chain length to detect
 * @param {number} [task.maxChain=8] - Longest recurring chain length to detect
 * @param {number} [task.maxRun=50] - Longest repeated run unit, in words, to detect
 * @param {Array<{name: string, target: string}>} [task.toolCalls] - Recent tool-call records
 * @param {number} [task.toolCallThreshold=3] - Consecutive identical tool calls above which a loop is flagged
 * @returns {{ looping: boolean, context: { kind: string, detail: string } | null }} The verdict and, when looping, what matched
 */
export function checkLoop({
	words,
	threshold,
	minChain = 5,
	maxChain = 8,
	maxRun = 50,
	toolCalls,
	toolCallThreshold = 3,
}) {
	const context =
		hasRepeatedChain(words, threshold, minChain, maxChain) ??
		hasRepeatedRun(words, threshold, maxRun) ??
		(toolCalls?.length ? hasRepeatedToolCall(toolCalls, toolCallThreshold) : null);
	return { looping: context !== null, context };
}
