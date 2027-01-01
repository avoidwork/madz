import { surfaceInterrupt } from "./interrupt.js";
import { isSubagentNamespace } from "./namespace.js";
import { detectRefusal, ModelRefusalError } from "../provider/refusal.js";
import { getNotificationMetadata } from "@langchain/core/messages";
import { logger } from "../shared/logger.js";

/**
 * Extract the stable per-subagent id from a subagent-scoped namespace. A subagent
 * run is nested under a `tools:<id>` segment, so the id is the text after the
 * `tools:` prefix of the first matching segment. Used to key subagent reasoning
 * in the loop detector so concurrent subagents never share detector state.
 * @param {unknown} namespace - The namespace from a `[namespace, mode, payload]` stream tuple.
 * @returns {string | undefined} The subagent id, or undefined when not subagent-scoped.
 */
function subagentId(namespace) {
	if (!Array.isArray(namespace)) return undefined;
	for (const part of namespace) {
		if (typeof part === "string" && part.startsWith("tools:")) return part.slice("tools:".length);
	}
	return undefined;
}

/**
 * Extract the subagent identity from a `task` tool's `on_tool_start` input. The
 * input carries `{ description, subagent_type }`, which identifies the agent
 * type and the task description the orchestrator delegated.
 * @param {unknown} input - The `on_tool_start` payload input.
 * @returns {{subagentType: string, description: string} | undefined} The identity, or undefined when absent.
 */
function subagentIdentityFromInput(input) {
	if (!input || typeof input !== "object") return undefined;
	const subagentType = input.subagent_type;
	const description = input.description;
	if (typeof subagentType !== "string" && typeof description !== "string") return undefined;
	return {
		...(typeof subagentType === "string" ? { subagentType } : {}),
		...(typeof description === "string" ? { description } : {}),
	};
}

/**
 * Resolve the subagent identity for a namespace from the identity map.
 * @param {Map<string, {subagentType?: string, description?: string}>} map - The identity map.
 * @param {unknown} namespace - The stream namespace.
 * @returns {{subagentType?: string, description?: string} | undefined} The identity, or undefined when unknown.
 */
function resolveSubagentIdentity(map, namespace) {
	const id = subagentId(namespace);
	if (id == null) return undefined;
	return map.get(id);
}

/**
 * Extract the subagent type from a stream payload's run metadata.
 *
 * deepagents' `task` tool sets `lc_agent_name: subagent_type` in the subagent's
 * config metadata, which LangGraph surfaces on the subagent's stream events.
 * This is the authoritative agent type regardless of how the `task` tool was
 * invoked (ToolNode or the REPL bridge's direct `subagentTaskTool.invoke()`),
 * so it does not depend on an `on_tool_start` event reaching the consumer.
 *
 * The `messages` mode payload is `[data, metadata]`; the metadata object carries
 * the run's `lc_agent_name`. Returns undefined when absent.
 * @param {unknown} payload - The stream payload for the current event.
 * @returns {string | undefined} The subagent type, or undefined when unknown.
 */
function subagentTypeFromPayload(payload) {
	if (!Array.isArray(payload) || payload.length !== 2) return undefined;
	const metadata = payload[1];
	if (!metadata || typeof metadata !== "object") return undefined;
	const lc = metadata.lc_agent_name;
	return typeof lc === "string" && lc.length > 0 ? lc : undefined;
}

/**
 * Consume an agent stream, forwarding events to `streamingCallback` and
 * collecting the orchestrator's own text and reasoning.
 *
 * Tracks the last non-subagent event type forwarded to the callback so the
 * TUI can detect a turn that ended on reasoning or a tool message (the model
 * produced no final message content) and nudge it with a silent "Continue".
 *
 * @param {AsyncIterable} stream - The agent stream (subgraphs mode)
 * @param {Function} [streamingCallback] - Callback for streamed chunks
 * @param {Object} [options] - Options
 * @param {boolean} [options.showToolResults=true] - Whether to emit `tool` events
 * @param {boolean} [options.silent=false] - Silent mode (`agent.silent`). When a second
 *   text-bearing assistant message starts while the turn is still streaming, the stream is
 *   abandoned before that text is forwarded and `silentViolation` is returned true.
 * @param {boolean} [options.subagent=true] - Whether loop detection also applies to
 *   subagent reasoning and message streams. When false, subagent reasoning and
 *   message text are not fed to the detector.
 * @param {boolean} [options.toolCalls=true] - Whether tool-call metadata is fed to the
 *   loop detector. When false, tool-call metadata is not evaluated for loops.
 * @param {import("../run/buffer.js").StreamBuffer} [options.buffer] - Optional stream
 *   buffer. When provided, each event emitted via streamingCallback is also pushed to
 *   the buffer with a monotonically increasing sequence number.
 * @param {{push: Function, settle?: Function, reset: Function}} [options.loopDetector] - Loop
 *   detector. Each non-subagent message/reasoning delta is pushed to it together with
 *   the stream block's id (the content-block index for messages, `block.id` for
 *   Responses API reasoning), so detection is restricted to one block and concurrent
 *   blocks never mix. Chat Completions `reasoning_content` carries no id. When it
 *   flags a loop the stream is abandoned (closing the underlying iterator) and
 *   `loopDetected` is returned true. Checks run in a worker, so a loop can be
 *   flagged after the stream ends; `settle()` is awaited to collect it. When a
 *   message turn ends (its last chunk carries a `finish_reason`, a different message
 *   id arrives, or a tool result follows) `end()` collects the verdict and releases
 *   the detector's word and sentence lists. The detector is also reset when the
 *   stream itself ends, however it ends.
 * @returns {Promise<{content: string, reasoning: string, interrupted: boolean, lastEventType: string | null, loopDetected: boolean, loopContext: { kind: string, detail: string } | null, silentViolation: boolean}>}
 */
export async function consumeStream(stream, streamingCallback, options = {}) {
	// When a buffer is provided, wrap the callback to also push events to it.
	const buffer = options.buffer;
	let effectiveCallback = streamingCallback;
	if (buffer) {
		effectiveCallback = (event) => {
			buffer.push(event);
			if (streamingCallback) streamingCallback(event);
		};
	}

	try {
		return await drainStream(stream, effectiveCallback, options);
	} finally {
		// The turn is over (finished, interrupted, abandoned on a loop, or thrown):
		// release the detector's lists so nothing from this turn is retained.
		options.loopDetector?.reset();
	}
}

/**
 * Drain the agent stream. See `consumeStream`.
 * @param {AsyncIterable} stream - The agent stream (subgraphs mode)
 * @param {Function} [streamingCallback] - Callback for streamed chunks
 * @param {Object} options - Options
 * @returns {Promise<{content: string, reasoning: string, interrupted: boolean, lastEventType: string | null, loopDetected: boolean, loopContext: { kind: string, detail: string } | null, silentViolation: boolean}>}
 */
async function drainStream(stream, streamingCallback, options) {
	const showToolResults = options.showToolResults;
	const includeSubagent = options.subagent !== false;
	const includeToolCalls = options.toolCalls !== false;
	let content = "";
	let reasoning = "";
	let interrupted = false;
	let lastEventType = null;
	let loopDetected = false;
	/** What matched when a loop was flagged: { kind, detail } or null. */
	let loopContext = null;
	let silentViolation = false;
	/** Id of the last assistant message that carried text, and how many have. */
	let lastTextMsgId = null;
	let textMessageCount = 0;
	const loopDetector = options.loopDetector;
	/** The id shared by the chunks of the message currently streaming. */
	let currentMsgId = null;
	/** The id of the subagent message currently streaming, tracked separately so it
	 * never interferes with the orchestrator's own message-end detection. */
	let currentSubagentMsgId = null;
	/** Identity map keyed by tool call id, populated from `task` tool `on_tool_start`
	 * events. Each entry is `{ subagentType, description }`. Used to attach the real
	 * agent type and task description to emitted `subagent_*` events. */
	const subagentIdentity = new Map();

	// A message turn is start, stream, end. When it ends, collect the verdict of
	// any worker check still running and release the detector's lists.
	const endMessage = async () => {
		currentMsgId = null;
		const verdict = await loopDetector?.end?.();
		if (verdict?.flagged) {
			loopDetected = true;
			loopContext ??= verdict.context ?? null;
		}
	};

	// A subagent's reasoning turn is keyed by its namespace id. When it ends,
	// release that stream's state so it does not leak into the next turn, without
	// disturbing the orchestrator's own streams.
	const endSubagentMessage = (namespace) => {
		const id = subagentId(namespace);
		if (loopDetector?.release && id != null) loopDetector.release("reasoning", id);
	};

	for await (const [namespace, mode, payload] of stream) {
		// Subagent runs are nested under a `tools:<id>` namespace segment. Their
		// events get a `subagent_` prefix so the TUI routes them separately.
		const isSubagent = isSubagentNamespace(namespace);
		// Resolve the subagent identity (agent type + task description) for this
		// namespace, so it can be attached to emitted `subagent_*` events. The
		// agent type is derived from the run metadata (`lc_agent_name`) when the
		// `on_tool_start` identity map has no entry for this namespace, since the
		// task tool may be invoked via the REPL bridge rather than the ToolNode.
		let identity = isSubagent ? resolveSubagentIdentity(subagentIdentity, namespace) : undefined;
		if (isSubagent && !identity?.subagentType) {
			const subagentType = subagentTypeFromPayload(payload);
			if (subagentType) identity = { ...identity, subagentType };
		}

		// A human-in-the-loop interrupt (e.g. `clarify`) pauses the agent; stop
		// consuming so the caller can ask the question and resume.
		if (surfaceInterrupt(mode, payload, streamingCallback)) {
			interrupted = true;
			break;
		}

		if (mode === "messages") {
			const [msg] = payload;
			const msgType = msg?._getType ? msg._getType() : msg?.type;
			const text = msg?.text ?? "";

			// Human messages are inputs or injected nudges (e.g. the loop-detection
			// "You're looping" nudge), not assistant output. Skip them so they are
			// never rendered into the assistant's streaming bubble. Async subagent
			// completion notifications are the exception: they are delivered as a
			// distinct `async_subagent_notification` event so the caller can surface
			// them without treating them as assistant output.
			if (msgType === "human") {
				const notification = getNotificationMetadata(msg);
				if (notification?.source === "async_subagent") {
					if (streamingCallback) {
						streamingCallback({
							type: "async_subagent_notification",
							text,
							data: notification.data,
							namespace,
						});
					}
				}
				continue;
			}

			if (!isSubagent) {
				// A different message id means the previous message's turn has ended.
				if (msg?.id != null && currentMsgId != null && msg.id !== currentMsgId) await endMessage();
				if (msg?.id != null) currentMsgId = msg.id;
				// A tool result means the AI message that called the tool has ended.
				if (msgType === "tool") await endMessage();
			} else if (includeSubagent) {
				// A subagent's reasoning turn ends when a different message id arrives
				// or a finish reason is carried; release its detector state then.
				if (msg?.id != null && currentSubagentMsgId != null && msg.id !== currentSubagentMsgId)
					endSubagentMessage(namespace);
				if (msg?.id != null) currentSubagentMsgId = msg.id;
			}

			if (text) {
				// ToolMessage text is emitted as a distinct `tool` event, never
				// folded into the message segment.
				if (msgType === "tool") {
					if (showToolResults !== false && streamingCallback) {
						streamingCallback({
							type: isSubagent ? "subagent_tool" : "tool",
							text,
							name: msg?.name,
							namespace,
							...identity,
						});
					}
					if (!isSubagent) lastEventType = "tool";
					continue;
				}

				// Silent mode: a second text-bearing message in the same turn means the
				// assistant is narrating. Stop before its text reaches the bubble.
				if (options.silent && !isSubagent && currentMsgId != null) {
					if (currentMsgId !== lastTextMsgId) {
						lastTextMsgId = currentMsgId;
						textMessageCount += 1;
					}
					if (textMessageCount >= 2) {
						silentViolation = true;
						break;
					}
				}

				if (!isSubagent) {
					content += text;
					const blockIndex = msg?.content?.[0]?.index;
					if (loopDetector?.push("message", text, blockIndex)) {
						loopDetected = true;
						const verdict = loopDetector.settle ? await loopDetector.settle() : null;
						loopContext ??= verdict?.context ?? null;
					}
				} else if (includeSubagent) {
					// Subagent message text is keyed per subagent so concurrent subagents
					// never share detector state, mirroring subagent reasoning.
					if (loopDetector?.push("message", text, subagentId(namespace))) {
						loopDetected = true;
						const verdict = loopDetector.settle ? await loopDetector.settle() : null;
						loopContext ??= verdict?.context ?? null;
					}
				}

				if (streamingCallback) {
					streamingCallback({
						type: isSubagent ? "subagent_message" : "message",
						text,
						namespace,
						// The content-block index is the stable identifier for a streamed
						// text block; it is normalized to `id` downstream.
						...(msg?.content?.[0]?.index != null ? { index: msg.content[0].index } : {}),
						...identity,
					});
				}
				if (!isSubagent) lastEventType = "message";
			}

			// Reasoning from additional_kwargs (Chat Completions API)
			const reasoningContent =
				msg?.additional_kwargs?.reasoning_content ?? msg?.additional_kwargs?.reasoning;
			if (reasoningContent) {
				if (!isSubagent) {
					reasoning += reasoningContent;
					if (loopDetector?.push("reasoning", reasoningContent)) {
						loopDetected = true;
						const verdict = loopDetector.settle ? await loopDetector.settle() : null;
						loopContext ??= verdict?.context ?? null;
					}
				} else if (includeSubagent) {
					// Subagent reasoning is keyed per subagent so concurrent subagents
					// never share detector state.
					if (loopDetector?.push("reasoning", reasoningContent, subagentId(namespace))) {
						loopDetected = true;
						const verdict = loopDetector.settle ? await loopDetector.settle() : null;
						loopContext ??= verdict?.context ?? null;
					}
				}
				if (streamingCallback) {
					streamingCallback({
						type: isSubagent ? "subagent_reasoning" : "reasoning",
						text: reasoningContent,
						namespace,
						...identity,
					});
				}
				if (!isSubagent) lastEventType = "reasoning";
			} else if (Array.isArray(msg?.content)) {
				// Reasoning from content blocks (Responses API). Skipped when
				// additional_kwargs already supplied it, to avoid double-counting.
				for (const block of msg.content) {
					if (block?.type === "reasoning" && block.reasoning) {
						if (!isSubagent) {
							reasoning += block.reasoning;
							if (loopDetector?.push("reasoning", block.reasoning, block.id)) {
								loopDetected = true;
								const verdict = loopDetector.settle ? await loopDetector.settle() : null;
								loopContext ??= verdict?.context ?? null;
							}
						} else if (includeSubagent) {
							// Subagent reasoning is keyed per subagent so concurrent subagents
							// never share detector state.
							if (loopDetector?.push("reasoning", block.reasoning, subagentId(namespace))) {
								loopDetected = true;
								const verdict = loopDetector.settle ? await loopDetector.settle() : null;
								loopContext ??= verdict?.context ?? null;
							}
						}
						if (streamingCallback) {
							streamingCallback({
								type: isSubagent ? "subagent_reasoning" : "reasoning",
								text: block.reasoning,
								id: block.id,
								namespace,
								...identity,
							});
						}
						if (!isSubagent) lastEventType = "reasoning";
					}
				}
			}
			// The chunk that carries a finish reason is the last of its message.
			if (!isSubagent && msg?.response_metadata?.finish_reason) {
				// A refusal finish reason means the model refused to respond. Raise a
				// dedicated error instead of ending the turn as if it succeeded, so the
				// caller can distinguish a refusal from a genuine completion.
				const refusal = detectRefusal(msg);
				if (refusal) {
					logger.error({ reason: refusal }, "[stream] model refusal detected");
					throw new ModelRefusalError(refusal);
				}
				await endMessage();
			}
			if (isSubagent && includeSubagent && msg?.response_metadata?.finish_reason) {
				// A subagent refusal is non-fatal: surface it as the subagent's task
				// result so the orchestrator continues, rather than raising.
				const refusal = detectRefusal(msg);
				if (refusal) {
					logger.warn({ reason: refusal }, "[stream] subagent model refusal detected");
				}
				// Signal the subagent's terminal status so the TUI can update the
				// live status indicator. A refusal is an error; otherwise done.
				if (streamingCallback) {
					streamingCallback({
						type: refusal ? "subagent_error" : "subagent_done",
						namespace,
						...identity,
					});
				}
				endSubagentMessage(namespace);
			}
		} else if (mode === "tools") {
			if (payload?.event === "on_tool_start") {
				// Record the subagent identity when the orchestrator delegates via the
				// `task` tool. The input carries `{ description, subagent_type }`, and
				// the subagent's stream runs under the `tools:<call_id>` namespace, so
				// the identity is keyed by the task tool's call id.
				if (payload.name === "task" && typeof payload.tool_call_id === "string") {
					const identity = subagentIdentityFromInput(payload.input);
					if (identity) subagentIdentity.set(payload.tool_call_id, identity);
				}
				// Feed tool-call metadata (tool name + target) into the loop detector,
				// a distinct signal from streamed text. The target is the serialized
				// input, so repeated calls to the same target with no state change are
				// flagged as a loop.
				if (includeToolCalls && loopDetector?.pushTool && typeof payload.name === "string") {
					const target =
						typeof payload.input === "string" ? payload.input : JSON.stringify(payload.input ?? "");
					if (
						loopDetector.pushTool(
							payload.name,
							target,
							isSubagent ? subagentId(namespace) : undefined,
						)
					) {
						loopDetected = true;
						const verdict = loopDetector.settle ? await loopDetector.settle() : null;
						loopContext ??= verdict?.context ?? null;
					}
				}
				if (streamingCallback) {
					streamingCallback({
						type: isSubagent ? "subagent_tool_start" : "on_tool_start",
						name: payload.name,
						data: { input: payload.input },
						namespace,
						...identity,
					});
				}
				if (!isSubagent) lastEventType = "on_tool_start";
			}
			if (payload?.event === "on_tool_end") {
				if (streamingCallback) {
					streamingCallback({
						type: isSubagent ? "subagent_tool_end" : "on_tool_end",
						name: payload.name,
						data: { output: payload.output },
						namespace,
						...identity,
					});
				}
				if (!isSubagent) lastEventType = "on_tool_end";
			}
		}

		// Abandon the stream; leaving the for-await closes the iterator.
		if (loopDetected) break;
	}

	// Worker checks may still be in flight when the stream ends; collect them so
	// a loop in the final deltas is not missed.
	if (!loopDetected && loopDetector?.settle) {
		const verdict = await loopDetector.settle();
		if (verdict?.flagged) {
			loopDetected = true;
			loopContext ??= verdict.context ?? null;
		}
	}

	return {
		content,
		reasoning,
		interrupted,
		lastEventType,
		loopDetected,
		loopContext,
		silentViolation,
	};
}
