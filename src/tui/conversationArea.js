import React, {
	useState,
	useEffect,
	useRef,
	useCallback,
	useMemo,
	forwardRef,
	useImperativeHandle,
} from "react";
import { Box } from "ink";
import { AIMessage, HumanMessage, SystemMessage } from "@langchain/core/messages";
import { hasId } from "./messages.js";
import { sanitizeLine } from "./sanitize.js";
import { isCancelledTool } from "../shared/cancelledToolMessage.js";
import { ConversationPanel } from "./conversationPanel.js";
import { CommandParser } from "./commandParser.js";
import { createSession } from "../session/factory.js";
import { setConfigValue } from "../config/loader.js";
import { isAvailable, getGcCalls } from "../memory/gc.js";
import { logger } from "../shared/logger.js";
import { formatClarifyPrompt } from "../shared/clarifyPrompt.js";
import {
	formatToolApprovalPrompt,
	parseDecision,
	applyRejectionMessage,
} from "../shared/toolApprovalPrompt.js";
import { validateDecisions } from "../stream/interrupt.js";
import {
	calibratedContextSize,
	getContextInputTokens,
	getContextOverhead,
	resetContextCalibration,
} from "../provider/contextCalibration.js";

/**
/**
 * Count the token count of a tool-message text using the model's tokenizer.
 *
 * This is decoupled from display: the tool text is counted toward the live
 * context window but is never folded into the assistant's rendered content.
 *
 * @param {Object} model - The LLM model instance (may expose getNumTokensFromMessages)
 * @param {string} text - The tool-message text to count
 * @returns {Promise<number>} The token count (0 if the model has no tokenizer)
 */
export async function countToolMessageTokens(model, text) {
	if (!text) return 0;
	if (model && typeof model.getNumTokensFromMessages === "function") {
		const { totalCount } = await model.getNumTokensFromMessages([new AIMessage(text)]);
		return totalCount || 0;
	}
	return 0;
}

/** Last-event types that mean a turn ended without a final assistant message. */
const AUTO_CONTINUE_EVENT_TYPES = new Set(["reasoning", "tool", "on_tool_end"]);

/**
 * Decide whether to dispatch a silent "Continue" after a turn ends.
 *
 * The auto-continue fires only when the streaming bubble is the last in the
 * message list AND the turn ended on reasoning or a tool message (the model
 * never produced a final response) AND the turn was not paused by an interrupt
 * AND the loop guard is not exhausted. Earlier incomplete bubbles must never
 * trigger it.
 *
 * @param {Object} params - Decision inputs
 * @param {string | undefined} params.lastEventType - The last non-subagent event type
 * @param {string | undefined} params.streamingMsgId - The streaming bubble's message ID
 * @param {string | undefined} params.lastMessageId - The last message ID in the list
 * @param {number} params.autoContinueCount - Current auto-continue count
 * @param {number} params.autoContinueLimit - Max auto-continue count
 * @param {boolean} [params.interrupted] - True when the turn paused on an interrupt
 * @returns {boolean} True when a silent "Continue" should be dispatched
 */
export function shouldAutoContinue({
	lastEventType,
	streamingMsgId,
	lastMessageId,
	autoContinueCount,
	autoContinueLimit,
	interrupted = false,
}) {
	return (
		!interrupted &&
		AUTO_CONTINUE_EVENT_TYPES.has(lastEventType) &&
		streamingMsgId === lastMessageId &&
		autoContinueCount < autoContinueLimit
	);
}

/** Silent nudge sent when the assistant narrates while `agent.silent` is enabled. */
export const SILENT_MODE_NUDGE = "Silent mode is enabled. Stop narrating and continue the task.";

/** Maximum characters of repeated text quoted in a loop nudge. */
export const LOOP_NUDGE_QUOTE_LIMIT = 200;

/** Generic loop nudge used when no loop context is available. */
export const GENERIC_LOOP_NUDGE = "You're looping";

/**
 * Compose the loop nudge from the loop context captured at flag time.
 *
 * Tool loops name the repeated tool; text loops indicate the model is
 * repeating the same text, with an optional short, sanitized quote of the
 * repeated content. Missing context falls back to the generic message.
 *
 * @param {{ kind: string, detail: string } | null | undefined} loopContext - What matched when the loop was flagged
 * @returns {string} The nudge message to send to the model
 */
export function composeLoopNudge(loopContext) {
	if (!loopContext || typeof loopContext.kind !== "string") return GENERIC_LOOP_NUDGE;
	if (loopContext.kind === "tool") {
		const tool = typeof loopContext.detail === "string" ? loopContext.detail.trim() : "";
		if (!tool) return GENERIC_LOOP_NUDGE;
		return `You keep calling ${tool} with the same arguments. Try a different approach.`;
	}
	if (loopContext.kind === "chain" || loopContext.kind === "run") {
		const detail =
			typeof loopContext.detail === "string"
				? loopContext.detail
						// eslint-disable-next-line no-control-regex -- intentional: strip control characters from the quote
						.replace(/[\u0000-\u001f\u007f]/g, " ")
						.trim()
						.slice(0, LOOP_NUDGE_QUOTE_LIMIT)
				: "";
		if (!detail) return GENERIC_LOOP_NUDGE;
		return `You're repeating the same text: "${detail}". Try a different approach.`;
	}
	return GENERIC_LOOP_NUDGE;
}

/**
 * Decide whether to send the silent-mode nudge after a turn ends.
 *
 * Fires only when the stream was abandoned for a silent-mode violation (a second
 * message streaming in the same turn), the streaming bubble is the last in the
 * list, and the turn was not paused by an interrupt. The nudge corrects behavior
 * rather than continuing a turn, so it is not counted against `autoContinueLimit`.
 *
 * @param {Object} params - Decision inputs
 * @param {boolean | undefined} params.silentViolation - Whether the stream was abandoned
 * @param {boolean} [params.interrupted] - True when the turn paused on an interrupt
 * @param {string | undefined} params.streamingMsgId - The streaming bubble's message ID
 * @param {string | undefined} params.lastMessageId - The last message ID in the list
 * @returns {boolean} True when the silent-mode nudge should be dispatched
 */
export function shouldNudgeSilent({
	silentViolation,
	interrupted = false,
	streamingMsgId,
	lastMessageId,
}) {
	return silentViolation === true && !interrupted && streamingMsgId === lastMessageId;
}

/**
 * Decide whether to send a silent "Continue" after a loop-triggered compaction.
 *
 * The model is resumed only when the compaction succeeded (a failed one leaves
 * the looping context in place, so continuing would loop again) and the shared
 * auto-continue guard is not exhausted, so a model that keeps looping cannot
 * cycle through nudge, compact, continue forever.
 *
 * @param {Object} params - Decision inputs
 * @param {boolean} params.compacted - Whether the compaction succeeded
 * @param {number} params.autoContinueCount - Current auto-continue count
 * @param {number} params.autoContinueLimit - Max auto-continue count
 * @returns {boolean} True when a silent "Continue" should be dispatched
 */
export function shouldContinueAfterCompact({ compacted, autoContinueCount, autoContinueLimit }) {
	return compacted === true && autoContinueCount < autoContinueLimit;
}

/**
 * Decide what to do after a turn when the loop detector may have abandoned the stream.
 *
 * Mirrors `shouldAutoContinue`: it acts only when the streaming bubble is the
 * last in the message list AND the stream was abandoned because the loop
 * detector flagged it. Each detected loop is a strike. Strikes within
 * `escalationWindowMs` are counted, this one included, and the `escalationCount`th
 * strike compacts the context instead of nudging (three strikes and you're out:
 * strikes 1 and 2 nudge, strike 3 compacts).
 *
 * @param {Object} params - Decision inputs
 * @param {boolean | undefined} params.loopDetected - Whether the loop detector flagged the stream
 * @param {boolean} [params.interrupted] - True when the turn paused on an interrupt; a paused
 *   turn is waiting for the user's answer, so it is never nudged or compacted
 * @param {string | undefined} params.streamingMsgId - The streaming bubble's message ID
 * @param {string | undefined} params.lastMessageId - The last message ID in the list
 * @param {number[]} params.nudges - Timestamps (ms) of previous strikes that were nudged
 * @param {number} params.now - Current time in ms
 * @param {number} params.escalationCount - The strike, within the window, that compacts
 * @param {number} params.escalationWindowMs - Rolling window (ms) for counting strikes
 * @returns {{ action: "none" | "nudge" | "compact", nudges: number[] }} The action and the
 *   updated strike timestamps (pruned to the window)
 */
export function decideLoopAction({
	loopDetected,
	interrupted = false,
	streamingMsgId,
	lastMessageId,
	nudges,
	now,
	escalationCount,
	escalationWindowMs,
}) {
	if (loopDetected !== true || interrupted || streamingMsgId !== lastMessageId) {
		return { action: "none", nudges };
	}
	const recent = nudges.filter((ts) => now - ts <= escalationWindowMs);
	// This loop is itself a strike, so it is counted before deciding.
	if (recent.length + 1 >= escalationCount) return { action: "compact", nudges: [] };
	return { action: "nudge", nudges: [...recent, now] };
}

/**
 * ConversationArea — owns all conversation and streaming state.
 * Communicates with InputArea exclusively via stable App-provided callbacks.
 * @type {React.ForwardRefRenderFunction}
 */
const ConversationArea = forwardRef(function ConversationArea(
	{
		config,
		registry,
		sessionState,
		dispatchProvider,
		switchProvider,
		onProviderSwitched,
		resumeProvider,
		scheduleManager,
		onSaveSession,
		gcManager,
		gcTrigger,
		onContextChange,
		onCompactingChange,
		onStreamingChange,
		onInterruptInput,
		onSubagentUpdate,
		onTodoUpdate,
		onQuit,
		onNewSession,
		onViewChange,
		messageCountRef,
		compactContext,
		getContextMessages,
		resetThreadState,
		model,
		systemPrompt,
		activeProject,
		setActiveProject,
		selection,
		reasoningCollapsed,
		toolCallCollapsed,
		hidden = false,
	},
	ref,
) {
	const [contextSize, setContextSize] = useState(0);
	const [, setIsCompacting] = useState(false);
	// Wrapper that updates both local state and the status bar (via InputArea)
	const updateContextDisplay = useCallback(
		(size) => {
			setContextSize(size);
			onContextChange?.(size);
		},
		[setContextSize, onContextChange],
	);
	const messageListRef = useRef(null);
	const abortControllerRef = useRef(null);
	const isStreamingRef = useRef(false);
	const dispatchPromiseRef = useRef(null);
	const streamingMsgIdRef = useRef(null);
	// Counts silent "Continue" nudges dispatched when a turn ends on reasoning.
	// Bounded by config.agent.autoContinueLimit to prevent an infinite loop.
	const autoContinueCountRef = useRef(0);
	const autoContinueLimit = config?.agent?.autoContinueLimit;
	// Timestamps of loop strikes that were nudged. The `escalationCount`th strike
	// within `escalationWindowMs` compacts the context instead of nudging.
	const loopNudgesRef = useRef([]);
	const escalationCount = config?.loopDetection?.escalationCount;
	const escalationWindowMs = config?.loopDetection?.escalationWindowMs;
	const contextUpdateTimerRef = useRef(null);
	// Tracks the last segment id seen per segment type so the live context
	// count only recalculates when a NEW segment begins (a new block id),
	// not on every chunk. This keeps the status bar stable during long
	// streams instead of bouncing on each token.
	const lastSegmentIdRef = useRef({ message: null, reasoning: null });
	// Tracks a pending clarification question surfaced by the `clarify` tool.
	// When set, the next user input is treated as the answer and routed to
	// `resumeProvider` instead of dispatching a new message.
	const pendingClarifyRef = useRef(null);
	// Tracks a pending tool-approval interrupt surfaced by the HITL middleware
	// (issue #2872). When set, the next user input is parsed as a decision
	// (approve/reject/respond/edit), validated against the interrupt's allowed
	// decisions, and routed to `resumeProvider` as a structured payload.
	const pendingApprovalRef = useRef(null);
	// Subagent store is lifted to App state. The streaming handler reports each
	// subagent_* event via onSubagentUpdate, which updates App's state and
	// re-renders the SUBAGENTS panel live. This component no longer owns the
	// store — it just forwards events upward.

	const skillList = useMemo(() => (registry ? registry.list() : []), [registry]);
	const parser = useMemo(() => new CommandParser(), []);

	// Latest addMessage for the long-lived process handlers below.
	const addMessageRef = useRef(null);

	// Register global error handlers once on mount, remove on unmount
	useEffect(() => {
		function onUncaught(err) {
			// An uncaught exception leaves the process in an undefined state:
			// restore the terminal, report it, and exit instead of continuing.
			try {
				process.stdout.write("\x1b[?1000l\x1b[?1002l\x1b[?1003l\x1b[?1006l");
			} catch {
				// stdout may be closed
			}
			logger.error(`Uncaught error: ${err?.stack || err?.message || String(err)}`);
			process.exit(1);
		}
		function onUnhandled(reason) {
			const msg = sanitizeLine(reason?.message || String(reason));
			addMessageRef.current?.({ role: "system", content: `Unhandled rejection: ${msg}` });
		}
		process.on("uncaughtException", onUncaught);
		process.on("unhandledRejection", onUnhandled);
		// Initialize contextSize from the current conversation token count + system prompt
		if (sessionState) {
			updateContextSize(sessionState, config);
		}
		return () => {
			process.off("uncaughtException", onUncaught);
			process.off("unhandledRejection", onUnhandled);
			if (contextUpdateTimerRef.current) {
				clearTimeout(contextUpdateTimerRef.current);
				contextUpdateTimerRef.current = null;
			}
		};
	}, []);

	// On mount, load any existing conversation from session state.
	// This covers session resume: the panel populates sessionState before
	// switching back to the conversation view, and this component mounts
	// fresh (the ref is null during the synchronous view change, so the
	// App-level loadConversation call is a no-op).
	useEffect(() => {
		const conv = sessionState?.getConversation();
		if (conv && conv.length > 0) {
			messageListRef.current?.clear();
			for (const exchange of conv) {
				if (exchange.role && exchange.content !== undefined) {
					messageListRef.current?.addMessage(exchange.role, exchange.content, {
						time: exchange.timestamp,
					});
				}
			}
			if (messageCountRef) {
				messageCountRef.current = messageListRef.current?.getMessageCount() || 0;
			}
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	/**
	 * Interrupt the current streaming response.
	 */
	const handleInterrupt = async () => {
		// Abandon any pending clarification: the paused question no longer
		// applies, so the next message must not be routed to it as an answer.
		pendingClarifyRef.current = null;
		// Abandon any pending tool approval for the same reason (issue #2872).
		pendingApprovalRef.current = null;

		// Abort any active stream
		if (abortControllerRef.current) {
			abortControllerRef.current.abort();
			abortControllerRef.current = null;
		}
		isStreamingRef.current = false;

		// Clear input buffer via callback to InputArea
		onInterruptInput?.();

		// Clean up session state if needed. Only the aborted turn's partial
		// assistant output (an orphaned tool-call message) is removed; the
		// incoming user message is preserved so rapid successive messages are
		// not pruned and the agent keeps full context. See issue #2811.
		if (sessionState) {
			sessionState.removeLastAssistantToolCallMessage();
		}

		// Clear the graph's checkpointed `messages` channel back to the baseline
		// captured at the start of this turn, so a stale partial AIMessage (or
		// dangling tool_calls) from the aborted turn is not left for the next
		// HumanMessage to be appended after. This preserves the prior conversation
		// history — only the aborted turn's messages are dropped. Best effort: a
		// failure is logged and the interrupt still proceeds.
		if (resetThreadState) {
			await resetThreadState();
		}

		// Reset abort controller and streaming flags
		abortControllerRef.current = new AbortController();
		isStreamingRef.current = false;

		// Update message list if there's a streaming message. Set turnDuration
		// so the timer stays visible after an interrupt — the bubble renders the
		// timer when `localStreaming || localTurnDuration`, and a plain
		// `streaming: false` update leaves both falsy, hiding the elapsed time.
		if (streamingMsgIdRef.current) {
			const msgData = messageListRef.current?.getMessageData(streamingMsgIdRef.current);
			const startTime = msgData?.turnStartTime;
			const elapsed = startTime ? Date.now() - startTime : 0;
			messageListRef.current?.updateMessage(streamingMsgIdRef.current, {
				streaming: false,
				turnDuration: elapsed,
			});
		}

		// Wait for the dispatchProvider promise to resolve
		const dispatchPromise = dispatchPromiseRef.current;
		dispatchPromiseRef.current = null;
		if (dispatchPromise) {
			try {
				await dispatchPromise;
			} catch (_err) {
				// AbortError is expected
			}
		}
	};

	/**
	 * Compact the context window on demand.
	 * Invokes the agent's compaction routine, syncs the TUI conversation view,
	 * recomputes the context size.
	 * @returns {Promise<boolean>} True when the context was compacted
	 */
	const handleCompact = async () => {
		if (!compactContext) {
			addMessage({ role: "system", content: "Compaction is not available." });
			return false;
		}
		const compactMsgId = addMessage({ role: "system", content: "Compacting context window..." });
		try {
			const result = await compactContext();
			if (result?.ok) {
				const parts = [];
				if (result.removedVision > 0) {
					parts.push(`${result.removedVision} vision message(s) removed`);
				}
				if (result.trimmed > 0) {
					parts.push(`${result.trimmed} message(s) trimmed`);
				}
				const detail = parts.length > 0 ? parts.join(", ") : "no changes needed";
				const msg = `Context compacted: ${detail}.`;
				messageListRef.current?.updateMessage(compactMsgId, { content: msg });
				// Recompute the context size so the status bar reflects the reduced window.
				await updateContextSize(sessionState, config);
				return true;
			}
			const msg = `Compaction failed: ${result?.error || "unknown error"}`;
			messageListRef.current?.updateMessage(compactMsgId, { content: msg });
			return false;
		} catch (err) {
			const msg = `Compaction failed: ${err.message}`;
			messageListRef.current?.updateMessage(compactMsgId, { content: msg });
			return false;
		}
	};

	/**
	 * Handle user input: parse commands or dispatch as chat.
	 */
	const handleCommand = async (trimmed) => {
		try {
			const result = parser.parse(trimmed, {
				_sessionState: sessionState,
				_setConfigValue: (dotPath, valueStr) => {
					if (config) {
						setConfigValue(config, dotPath, valueStr);
					}
				},
				_scheduleList: scheduleManager ? scheduleManager.list() : [],
				_schedulePause: (name) => {
					scheduleManager?.pause(name);
					return scheduleManager.list();
				},
				_scheduleResume: (name) => {
					scheduleManager?.resume(name);
					return scheduleManager.list();
				},
				_contextList: false,
				_gcTrigger: gcTrigger,
				_gcStatus: gcTrigger
					? () => ({
							available: isAvailable(),
							calls: getGcCalls(),
							hourCalls: getGcCalls().length,
						})
					: null,
				_onViewChange: onViewChange,
				_skillList: skillList,
				_activeProject: activeProject,
				_setActiveProject: setActiveProject,
				_clearActiveProject: () => setActiveProject(""),
			});
			if (result.action === "quit") {
				onQuit?.();
				return;
			}
			if (result.action === "new") {
				onNewSession?.();
				return;
			}
			if (result.action === "clear") {
				messageListRef.current?.clear();
				return;
			}
			if (result.action === "compact") {
				await handleCompact();
				return;
			}
			if (result.action === "unknown") {
				return;
			}
			if (result.action === "view") {
				onViewChange?.(result.value);
				return;
			}
			if (result.action === "project" && result.subAction === "clear") {
				// Silently notify the agent that we've returned to the application
				// root directory. The active project was already reset via
				// _clearActiveProject above.
				await handleChat(buildClearProjectMessage(config), { silentUser: true });
			} else if (result.action === "skill" && result.subAction === "invoke") {
				// Route /SKILL through the deepagents skill system by synthesizing the
				// "Run the <skill> skill [args]" prompt and dispatching it via handleChat.
				// The synthesized prompt is silent — it stays out of the TUI message list
				// (and is not rendered as a user message), but the agent's streaming
				// response still renders normally.
				const skillPrompt = `Run the ${result.name} skill${result.args?.length ? " " + result.args.join(" ") : ""}`;
				await handleChat(skillPrompt, { silentUser: true });
			} else {
				// Show the user's command in the chat display for non-skill commands
				addMessage({ role: "user", content: trimmed });
			}
			if (result.action === "provider" && result.subAction === "set") {
				try {
					const switched = await switchProvider(result.value);
					sessionState.setProvider(switched.provider);
					// Refresh the status bar (model, token budget, context window)
					// so it reflects the new provider instead of the startup values.
					onProviderSwitched?.(switched);
					addMessage({
						role: "system",
						content: `Provider: ${switched.provider} (${switched.model || "model unset"}).`,
					});
				} catch (err) {
					addMessage({
						role: "system",
						content: `Provider switch failed: ${err.message}`,
					});
				}
			} else if (
				result.message &&
				result.action !== "schedule" &&
				result.action !== "skill" &&
				result.action !== "project"
			) {
				addMessage({ role: "system", content: result.message });
			}
		} catch (err) {
			addMessage({ role: "system", content: `Command error: ${err.message}` });
		}
	};

	const handleChat = async (text, options = {}) => {
		if (shouldAbort()) return;
		gcManager?.();
		// Reset the segment-id tracker so the first block of this turn (which
		// may reuse a block index from the previous turn) triggers a context
		// recalculation.
		lastSegmentIdRef.current = { message: null, reasoning: null };

		// If a clarification question is pending, the input is the user's answer.
		// Route it to `resumeProvider` to continue the paused agent rather than
		// dispatching a new message.
		if (pendingClarifyRef.current) {
			pendingClarifyRef.current = null;
			addMessage({ role: "user", content: text });
			if (sessionState) {
				// Record the answer so an abort during the resumed turn pops this
				// exchange rather than an unrelated earlier one.
				sessionState.addExchange({ role: "user", content: text });
			}
			await resumeClarify(text);
			return;
		}

		// If a tool approval is pending, the input is the user's decision.
		// Parse it, validate against the interrupt's allowed decisions, and
		// resume with a structured payload (issue #2872).
		if (pendingApprovalRef.current) {
			const pending = pendingApprovalRef.current;
			pendingApprovalRef.current = null;
			const first = pending.actionRequests?.[0];
			const { decision, error } = parseDecision(text, first?.name);
			if (error) {
				addMessage({ role: "system", content: `Decision error: ${error}` });
				// Re-arm: the agent is still paused, so the user can retry.
				pendingApprovalRef.current = pending;
				return;
			}
			// Configured rejection-message fallback when the user rejected
			// without their own text.
			const config = (pending.reviewConfigs || []).find((c) => c.actionName === first?.name);
			applyRejectionMessage(decision, config?.rejectionMessage);
			const validation = validateDecisions({ decisions: [decision] }, [config || {}]);
			if (!validation.valid) {
				addMessage({ role: "system", content: `Decision refused: ${validation.error}` });
				pendingApprovalRef.current = pending;
				return;
			}
			addMessage({ role: "user", content: text });
			if (sessionState) {
				sessionState.addExchange({ role: "user", content: text });
			}
			await resumeClarify({ decisions: [decision] });
			return;
		}

		// silentUser: dispatch the message without rendering it as a user message
		// in the TUI (e.g., synthesized skill prompts). The assistant's streaming
		// response still renders normally.
		if (!options.silentUser) {
			addMessage({ role: "user", content: text });
		}

		if (sessionState) {
			sessionState.addExchange({ role: "user", content: text });
		}

		await runTurn((handler, signal) =>
			dispatchProvider(text, sessionState ? sessionState.getProvider() : null, handler, signal),
		);
	};

	/**
	 * Run one assistant turn: open a streaming bubble, dispatch to the provider,
	 * then finalize. Shared by normal chat and clarify resumes so the lifecycle
	 * (abort handling, session bookkeeping, cleanup) cannot drift between them.
	 * @param {(handler: Function, signal: AbortSignal) => Promise<Object>} dispatch - Starts the
	 *   provider call with the streaming handler and abort signal
	 * @returns {Promise<void>}
	 */
	const runTurn = async (dispatch) => {
		const assistantTime = getTimestamp();
		const turnStartTime = Date.now();
		streamingMsgIdRef.current = messageListRef.current.addMessage("assistant", "", {
			time: assistantTime,
			streaming: true,
			turnStartTime,
		});
		if (messageCountRef) {
			messageCountRef.current = messageListRef.current?.getMessageCount() || 0;
		}

		const committedContentRef = { current: "" };
		const committedReasoningRef = { current: "" };
		const lastToolCallDisplayRef = { current: "" };
		const todoStatusLines = "";
		/** @type {Object<string, number>} */
		const completedToolCalls = {};

		abortControllerRef.current = new AbortController();
		isStreamingRef.current = true;
		onStreamingChange?.(true);

		try {
			const preStreamContextSize = contextSize;

			const dispatchPromise = dispatch(
				createStreamingHandler(
					committedContentRef,
					committedReasoningRef,
					lastToolCallDisplayRef,
					undefined,
					preStreamContextSize,
					updateContextDisplay,
					completedToolCalls,
					turnStartTime,
				),
				abortControllerRef.current?.signal,
			);

			dispatchPromiseRef.current = dispatchPromise;
			const response = await dispatchPromise;

			const responseContent = committedContentRef.current;
			const committedReasoning = committedReasoningRef.current;

			if (shouldAbort()) return;

			finalizeStreaming(
				responseContent,
				committedReasoning,
				lastToolCallDisplayRef.current,
				todoStatusLines,
				turnStartTime,
				completedToolCalls,
			);

			// Silent mode: the stream was abandoned because a second message started
			// streaming. Nudge the assistant to stay quiet. This is not a continuation,
			// so it does not count against autoContinueLimit.
			if (
				shouldNudgeSilent({
					silentViolation: response?.silentViolation,
					interrupted: response?.interrupted,
					streamingMsgId: streamingMsgIdRef.current,
					lastMessageId: messageListRef.current?.getLastMessageId(),
				})
			) {
				await handleChat(SILENT_MODE_NUDGE, { silentUser: true });
				return;
			}

			// Loop nudge: when the loop detector abandoned the stream, nudge the model
			// with a silent "You're looping", the same way the reasoning-only
			// "Continue" below is dispatched. Scoped to the LAST bubble. After
			// `escalationCount`th strike within `escalationWindowMs`, compact the
			// context instead of nudging.
			const loop = decideLoopAction({
				loopDetected: response?.loopDetected,
				interrupted: response?.interrupted,
				streamingMsgId: streamingMsgIdRef.current,
				lastMessageId: messageListRef.current?.getLastMessageId(),
				nudges: loopNudgesRef.current,
				now: Date.now(),
				escalationCount,
				escalationWindowMs,
			});
			loopNudgesRef.current = loop.nudges;
			if (loop.action === "compact") {
				const compacted = await handleCompact();
				// After a successful compaction, resume the model with a silent
				// "Continue", counted against the same autoContinueLimit guard.
				if (
					shouldContinueAfterCompact({
						compacted,
						autoContinueCount: autoContinueCountRef.current,
						autoContinueLimit,
					})
				) {
					autoContinueCountRef.current += 1;
					await handleChat("Continue", { silentUser: true });
				}
				return;
			}
			if (loop.action === "nudge") {
				await handleChat(composeLoopNudge(response?.loopContext), { silentUser: true });
				return;
			}

			// Auto-continue: when the last bubble ends on reasoning or a tool
			// message (the model produced no final message content), nudge it with
			// a silent "Continue" so it produces an actual response. Skipped for
			// interrupted turns. Scoped to the LAST bubble only — earlier
			// incomplete bubbles must not trigger it. Bounded
			// by config.agent.autoContinueLimit to prevent an infinite loop.
			if (
				shouldAutoContinue({
					lastEventType: response?.lastEventType,
					streamingMsgId: streamingMsgIdRef.current,
					lastMessageId: messageListRef.current?.getLastMessageId(),
					autoContinueCount: autoContinueCountRef.current,
					autoContinueLimit,
					interrupted: response?.interrupted,
				})
			) {
				autoContinueCountRef.current += 1;
				await handleChat("Continue", { silentUser: true });
				return;
			}

			// A turn that ended on a `clarify` interrupt is paused, not complete:
			// the agent has not produced its answer yet, so no assistant exchange
			// is recorded. The resumed turn records the real response.
			if (sessionState && !response?.interrupted) {
				sessionState.addExchange({
					role: "assistant",
					content: responseContent,
				});
			}
			if (onSaveSession) {
				onSaveSession();
			}
			gcManager?.();
		} catch (err) {
			if (err.name === "AbortError") {
				if (sessionState) {
					// Only the aborted turn's partial assistant output (an
					// orphaned tool-call message) is removed; the incoming user
					// message is preserved. See issue #2811.
					sessionState.removeLastAssistantToolCallMessage();
				}
			} else {
				// A hard stream error (network, provider, etc.) can leave a partial
				// text-only AIMessage checkpointed on the thread. Clear it back to
				// the turn baseline so the next dispatch starts fresh rather than
				// resuming the failed turn's context, while preserving prior history.
				// Best effort: a failure is logged and the error still surfaces.
				if (resetThreadState) {
					await resetThreadState();
				}
				if (onSaveSession) {
					onSaveSession();
				}
				addMessage({
					role: "system",
					content: `I couldn't connect right now - ${err.message}. Try sending your message again?`,
				});
			}
		} finally {
			abortControllerRef.current = null;
			isStreamingRef.current = false;
			onStreamingChange?.(false);
		}
		gcManager?.();
	};

	/**
	 * Check if the current stream should be aborted.
	 */
	const shouldAbort = () => {
		if (abortControllerRef.current?.signal?.aborted) return true;
		return false;
	};

	/**
	 * Start a new session.
	 */
	const handleNewSession = async () => {
		pendingClarifyRef.current = null;
		pendingApprovalRef.current = null;
		if (onSaveSession) {
			await onSaveSession();
		}
		const newSession = createSession({ provider: sessionState.getProvider() });
		sessionState.createNewSession(newSession.sessionId);
		setIsCompacting(false);
		onCompactingChange?.(false);
		// Reset the auto-continue counter so the loop guard is scoped per-session,
		// not per-process. A reasoning loop is a per-thread phenomenon; a fresh
		// session must not inherit a counter exhausted by a prior thread.
		autoContinueCountRef.current = 0;
		loopNudgesRef.current = [];
		messageListRef.current?.clear();
		// A new session starts with an empty context meter. Drop the prior
		// thread's provider-reported calibration (otherwise the meter would hold
		// the old value) and cancel any pending debounced update that could
		// overwrite the reset.
		resetContextCalibration();
		if (contextUpdateTimerRef.current) {
			clearTimeout(contextUpdateTimerRef.current);
			contextUpdateTimerRef.current = null;
		}
		updateContextDisplay(0);
		addMessage({
			role: "system",
			content: `New session started (thread: ${newSession.sessionId.slice(0, 8)}...).`,
		});
	};

	/**
	 * Generate a raw timestamp for a message bubble. The bubble formats it at
	 * render time, so this returns a Date rather than a pre-formatted string.
	 * @returns {Date}
	 */
	const getTimestamp = () => new Date();

	/**
	 * Calculate total context tokens and set contextSize. Uses the model's own
	 * tokenizer via `model.getNumTokensFromMessages(messages)` so the count
	 * reflects the message set the model sees. The configured output budget
	 * (`maxTokens`) is deliberately NOT added — the status-bar context meter
	 * must reflect actual context usage against the context window, not the
	 * reserved output budget.
	 */
	/**
	 * Normalize a message into a real LangChain message object.
	 *
	 * `model.getNumTokensFromMessages` calls `_getType()` on each message, so
	 * plain `{ role, content }` objects (from `sessionState.getConversation()`)
	 * crash. Real LangChain messages (BaseMessage instances) pass through
	 * unchanged; plain objects are converted to the matching message class.
	 * @param {Object} message - A message from the conversation or graph state
	 * @returns {Object} A real LangChain message object
	 */
	const toLangChainMessage = (message) => {
		if (message && typeof message._getType === "function") return message;
		const role = message?.role || "user";
		const content = message?.content ?? "";
		if (role === "assistant") return new AIMessage(content);
		if (role === "system") return new SystemMessage(content);
		return new HumanMessage(content);
	};

	const updateContextSize = useCallback(
		async (sessionState, config, messages) => {
			// Cancel any pending debounced update so a stale streaming-era
			// value doesn't overwrite this accurate full-conversation recount.
			if (contextUpdateTimerRef.current) {
				clearTimeout(contextUpdateTimerRef.current);
				contextUpdateTimerRef.current = null;
			}
			if (!sessionState) return 0;
			// When an explicit message set is provided (e.g. the user's just-sent
			// message, which isn't in the checkpointer yet on the first turn), use
			// it directly. Otherwise source the conversation from the real
			// checkpointer session when the accessor is available, so the counter
			// reflects the full message set the model sees (tool calls, tool
			// messages, content blocks). Fall back to the lossy sessionState array
			// when the accessor is unavailable.
			let counted = messages;
			if (!counted) {
				counted = sessionState.getConversation();
				if (typeof getContextMessages === "function") {
					const contextMessages = await getContextMessages();
					if (contextMessages && contextMessages.length > 0) {
						counted = contextMessages;
					}
				}
			}
			// Once a real model call has been measured, the provider-reported input
			// token count is the single source of truth for the meter. It reflects
			// exactly what the provider saw, so the meter is not influenced by the
			// user's typed/submitted input. Until then, fall back to the tokenizer
			// estimate (plus the calibrated overhead, or the base system prompt).
			const providerTokens = getContextInputTokens();
			let totalTokens = 0;
			if (providerTokens !== null) {
				totalTokens = providerTokens;
			} else {
				// Normalize every message to a real LangChain object before counting.
				counted = counted.map(toLangChainMessage);
				// Once a real model call has been measured, the request overhead (system
				// prompt, deepagents prompt sections, tool schemas) is known exactly from
				// the provider's reported usage and is added below. Until then, fall back
				// to the base system prompt, which is not part of graph state.
				if (getContextOverhead() === null && systemPrompt) {
					counted = [new SystemMessage(systemPrompt), ...counted];
				}
				// The output budget (maxTokens) is intentionally not added to the
				// count. The status-bar context meter must reflect actual context
				// usage against the context window, not the reserved output budget.
				if (model && typeof model.getNumTokensFromMessages === "function") {
					const { totalCount } = await model.getNumTokensFromMessages(counted);
					totalTokens = calibratedContextSize(totalCount);
				}
			}
			setContextSize(totalTokens);
			onContextChange?.(totalTokens);
			return totalTokens;
		},
		[model, getContextMessages, systemPrompt],
	);

	const addMessage = (msg) => {
		const time = getTimestamp();
		const id = messageListRef.current?.addMessage(msg.role, msg.content, { time });
		if (messageCountRef) {
			messageCountRef.current = messageListRef.current?.getMessageCount() || 0;
		}
		return id;
	};
	addMessageRef.current = addMessage;

	/**
	 * Streaming event handler.
	 */
	const createStreamingHandler = useCallback(
		(
			committedContentRef,
			committedReasoningRef,
			lastToolCallDisplayRef,
			onTextReceived,
			preStreamContextSize,
			onContextUpdate,
			completedToolCalls = {},
		) => {
			// Debounced context size update — coalesces rapid chunks into a single
			// update so the status bar stays responsive. During an in-flight stream
			// the meter HOLDS at the last provider-reported value rather than
			// estimating content tokens live: the provider has not reported usage
			// for the current turn yet, so estimating would make the meter react to
			// tokens the provider has not seen. The meter only moves when a real
			// model call completes and reports input tokens.
			const debouncedContextUpdate = (content, reasoning = "", segmentType, segmentId) => {
				if (segmentType && hasId(segmentId)) {
					if (lastSegmentIdRef.current[segmentType] === segmentId) return;
					lastSegmentIdRef.current[segmentType] = segmentId;
				}
				if (contextUpdateTimerRef.current) {
					clearTimeout(contextUpdateTimerRef.current);
				}
				contextUpdateTimerRef.current = setTimeout(() => {
					contextUpdateTimerRef.current = null;
					// Hold at the last provider-reported value; fall back to the
					// pre-stream context size before the first real call.
					onContextUpdate(getContextInputTokens() ?? preStreamContextSize);
				}, 33);
			};

			// Append reasoning text to the committed reasoning buffer, skipping
			// continuation fragments that would split a sentence (the buffer ends
			// in sentence punctuation) or start mid-sentence (lowercase first char).
			const appendReasoning = (ref, text) => {
				if (
					!(ref.current.endsWith(".") || ref.current.endsWith("?") || ref.current.endsWith("!")) &&
					!/^[A-Z]/.test(text)
				) {
					ref.current = (ref.current || "") + text;
				}
			};

			// Render a streaming segment into the active bubble and force a render.
			const renderStreamingSegment = (segments, extra = {}) => {
				messageListRef.current?.updateMessage(streamingMsgIdRef.current, {
					segments,
					streaming: true,
					...extra,
				});
				messageListRef.current?._triggerRender();
			};

			return async (event) => {
				if (shouldAbort()) return;
				try {
					// Subagent events are routed to the dedicated subagent store
					// keyed by namespace, never to the orchestrator's assistant
					// bubble. This keeps each subagent's reasoning/message
					// segments and tool calls separate from the main conversation.
					if (
						event.type === "subagent_message" ||
						event.type === "subagent_reasoning" ||
						event.type === "subagent_tool" ||
						event.type === "subagent_tool_start" ||
						event.type === "subagent_tool_end"
					) {
						onSubagentUpdate?.(event);
						return;
					}

					// A `clarify` interrupt fired. Surface the question to the
					// user and arm the pending-clarify state so the next input is
					// routed to `resumeProvider` as the answer.
					if (event.type === "clarify") {
						const question = event.question || "";
						const choices = event.choices || [];
						addMessage({ role: "assistant", content: formatClarifyPrompt(question, choices) });
						pendingClarifyRef.current = { question, choices };
						return;
					}

					// A tool-approval interrupt fired (issue #2872). Surface the
					// pending action(s) and allowed decisions, and arm the
					// pending-approval state so the next input is parsed as a
					// decision and routed to `resumeProvider`.
					if (event.type === "toolApproval") {
						const actionRequests = event.actionRequests || [];
						const reviewConfigs = event.reviewConfigs || [];
						addMessage({
							role: "assistant",
							content: formatToolApprovalPrompt(actionRequests, reviewConfigs),
						});
						pendingApprovalRef.current = { actionRequests, reviewConfigs };
						return;
					}

					const currentEvents =
						messageListRef.current?.getMessageData(streamingMsgIdRef.current)?.events || [];
					messageListRef.current?.updateMessage(streamingMsgIdRef.current, {
						events: [...currentEvents, event],
					});

					if (event.type === "message") {
						const newText = event.data?.text || event.text || "";
						committedContentRef.current = (committedContentRef.current || "") + newText;
						messageListRef.current?.updateMessage(streamingMsgIdRef.current, {
							segments: [
								{
									type: "message",
									content: newText,
									// Normalize the content-block index to `id` so message
									// segments coalesce by block identity, mirroring how
									// reasoning segments target by `id`.
									...(hasId(event.index) ? { id: event.index } : {}),
								},
							],
							content: committedContentRef.current,
							streaming: true,
						});
						messageListRef.current?._triggerRender();
						if (onTextReceived) onTextReceived();
						debouncedContextUpdate(committedContentRef.current, "", "message", event.index);
					}

					if (event.type === "reasoning") {
						const reasoningText = event.data?.text || event.text || "";
						if (reasoningText) {
							appendReasoning(committedReasoningRef, reasoningText);
							renderStreamingSegment([
								{
									type: "reasoning",
									content: reasoningText,
									...(hasId(event.id) ? { id: event.id } : {}),
								},
							]);
							debouncedContextUpdate(
								committedContentRef.current,
								committedReasoningRef.current,
								"reasoning",
								event.id,
							);
						}
					}

					if (event.type === "on_chat_model_stream") {
						if (event.data?.chunk?.content) {
							const chunkContent = event.data.chunk.content;
							committedContentRef.current = (committedContentRef.current || "") + chunkContent;
							renderStreamingSegment([{ type: "message", content: chunkContent }], {
								content: committedContentRef.current,
							});
							debouncedContextUpdate(committedContentRef.current, "", "message", undefined);
						}
						if (event.data?.chunk?.reasoning) {
							const reasoningChunk = event.data.chunk.reasoning;
							appendReasoning(committedReasoningRef, reasoningChunk);
							renderStreamingSegment([{ type: "reasoning", content: reasoningChunk }]);
							debouncedContextUpdate(
								committedContentRef.current,
								committedReasoningRef.current,
								"reasoning",
								undefined,
							);
						}
					}

					if (event.type === "on_tool_start") {
						// Todo tool events also feed the TODO panel store. The event
						// still renders in the conversation as a normal tool call.
						if (event.name === "todo") onTodoUpdate?.(event);
						messageListRef.current?.updateMessage(streamingMsgIdRef.current, {
							activeToolCall: {
								name: event.name,
								input: event.data?.input,
								status: "running",
							},
						});
					}

					if (event.type === "on_tool_end") {
						// Todo tool events also feed the TODO panel store.
						if (event.name === "todo") onTodoUpdate?.(event);
						completedToolCalls[event.name] = (completedToolCalls[event.name] || 0) + 1;
						messageListRef.current?.updateMessage(streamingMsgIdRef.current, {
							activeToolCall: null,
							completedToolCalls: { ...completedToolCalls },
						});
					}

					if (event.type === "tool") {
						const toolText = event.data?.text || event.text || "";
						const toolName = event.data?.name || event.name || "";
						if (toolText) {
							// The tool text is never folded into committedContentRef,
							// so it does not pollute the rendered assistant message.
							// The meter holds at the last provider-reported value
							// during streaming, so tool tokens are not counted live.
							debouncedContextUpdate(committedContentRef.current, "", "tool", undefined);

							// Cancelled tool calls (synthetic message) stay in provider
							// context but never render as a tool call.
							if (!isCancelledTool(event)) {
								// Render the tool text as a distinct `tool` segment so it
								// shows as a separate block toggled by toolCallCollapsed.
								messageListRef.current?.updateMessage(streamingMsgIdRef.current, {
									segments: [{ type: "tool", content: toolText, name: toolName }],
									streaming: true,
								});
								messageListRef.current?._triggerRender();
							}
						}
					}

					if (event.type === "on_tool_error") {
						messageListRef.current?.updateMessage(streamingMsgIdRef.current, {
							activeToolCall: {
								name: event.name,
								error: event.data?.error,
								status: "error",
							},
						});
					}
				} catch (cbErr) {
					logger.debug(`[streaming] callback error: ${cbErr.message}`);
				}
			};
		},
	);

	/**
	 * Resume a paused agent after a `clarify` interrupt, streaming the
	 * continuation into a fresh assistant bubble.
	 * @param {string} answer - The user's answer to the clarification question
	 * @returns {Promise<void>}
	 */
	const resumeClarify = (answer) =>
		runTurn((handler, signal) => resumeProvider(answer, handler, signal));

	/**
	 * Finalize streaming message.
	 */
	const finalizeStreaming = (
		responseContent,
		committedReasoning,
		lastToolCallDisplay,
		todoStatusLines,
		turnStartTime = 0,
		completedToolCalls = {},
	) => {
		const elapsed = turnStartTime ? Date.now() - turnStartTime : 0;
		const updates = {
			content: responseContent,

			streaming: false,
			activeToolCall: null,
			turnDuration: elapsed,
			completedToolCalls,
		};
		if (lastToolCallDisplay) {
			updates.toolCallDisplay = lastToolCallDisplay;
		}
		if (todoStatusLines) {
			const prevTool = messageListRef.current?.getMessageData(
				streamingMsgIdRef.current,
			)?.toolCallDisplay;
			if (prevTool) {
				updates.toolCallDisplay = prevTool + "\n" + todoStatusLines;
			} else {
				updates.toolCallDisplay = todoStatusLines;
			}
		}
		messageListRef.current?.updateMessage(streamingMsgIdRef.current, updates);
	};

	// Expose imperative methods to App
	useImperativeHandle(ref, () => ({
		interrupt: handleInterrupt,
		handleCommand,
		handleChat,
		newSession: handleNewSession,
		clear: () => messageListRef.current?.clear(),
		addMessage,
		/**
		 * Bulk-load conversation exchanges into the message list.
		 * Clears existing messages and repopulates from the array. Exchanges
		 * flagged `cancelled` are skipped, mirroring MessageList.setMessages.
		 * @param {Array<{ role: string, content: string, cancelled?: boolean }>} conversation
		 */
		loadConversation: (conversation) => {
			messageListRef.current?.clear();
			if (Array.isArray(conversation)) {
				for (const exchange of conversation) {
					if (exchange.cancelled) continue;
					if (exchange.role && exchange.content !== undefined) {
						messageListRef.current?.addMessage(exchange.role, exchange.content, {
							time: exchange.timestamp,
						});
					}
				}
			}
			if (messageCountRef) {
				messageCountRef.current = messageListRef.current?.getMessageCount() || 0;
			}
		},
		scrollBy: (delta) => messageListRef.current?.scrollBy(delta),
		scrollToBottom: () => messageListRef.current?.scrollToBottom(),
		getViewportHeight: () =>
			messageListRef.current?.getScrollRef()?.current?.getViewportHeight?.() || 1,
		getScrollOffset: () =>
			messageListRef.current?.getScrollRef()?.current?.getScrollOffset?.() || 0,
		/**
		 * Get the rendered message layout for selection mapping.
		 * Returns an array of `{ text, top }` where `text` is the message's
		 * plain content and `top` is the content row of its first text line.
		 * @returns {Array<{text: string, top: number}>}
		 */
		getSelectionMessages: () => {
			const list = messageListRef.current;
			if (!list || typeof list.getMessages !== "function") return [];
			return list.getMessages();
		},
		/**
		 * Set the in-conversation search query.
		 * @param {string} query - The search query
		 */
		setSearchQuery: (query) => messageListRef.current?.setSearchQuery?.(query),
		/**
		 * Clear the in-conversation search.
		 */
		clearSearch: () => messageListRef.current?.clearSearch?.(),
		/**
		 * Jump to the next search match.
		 */
		searchNext: () => messageListRef.current?.searchNext?.(),
		/**
		 * Jump to the previous search match.
		 */
		searchPrev: () => messageListRef.current?.searchPrev?.(),
		messageCountRef,
		isStreaming: () => isStreamingRef.current,
	}));

	// When hidden (a panel view is active), keep the full subtree mounted but
	// hide it with `display: "none"` so the MessageList state (idsRef, dataRef,
	// contentRef, scroll position) survives the round-trip. Returning an empty
	// Box here would unmount ConversationPanel → MessageList and destroy that
	// state, so returning to the conversation view would remount it empty.
	return React.createElement(
		Box,
		{
			key: "conversation-wrapper",
			flexDirection: "column",
			flexGrow: 1,
			display: hidden ? "none" : "flex",
		},
		React.createElement(ConversationPanel, {
			assistantName: config?.tui?.name || "Assistant",
			showToolResults: config?.tui?.showToolResults,
			overscan: config?.tui?.overscan,
			messageListRef,
			selection,
			reasoningCollapsed,
			toolCallCollapsed,
		}),
	);
});

export default ConversationArea;

/**
 * Build the silent message sent to the agent when the active project is cleared.
 * Both the /projects clear command and the projects panel's clear entry use this
 * to avoid drift between the two call sites.
 *
 * @param {Object} config - The application config object
 * @returns {string} The silent message string
 */
export function buildClearProjectMessage(config) {
	const appPath = config?.appPath || config?.cwd;
	return `We are now working in ${appPath} directory`;
}
