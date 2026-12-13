import React, { useState, useEffect, useCallback } from "react";
import { Box, Text, useInput, useWindowSize } from "ink";
import SelectInput from "ink-select-input";
import { join } from "node:path";
import { resumeSession } from "../session/resume.js";
import { isValidSessionId } from "../session/sessionId.js";
import { ActiveItem, ActiveIndicator } from "./selectComponents.js";
import { sanitizeLine } from "./sanitize.js";
import { useMarkdownEntries } from "./useMarkdownEntries.js";

/**
 * SessionsPanel — browse and resume past sessions.
 * Props:
 *   sessionState  - SessionStateManager instance
 *   config        - App config (for memory.sessionsDir)
 *   onViewChange  - Callback to switch back to conversation view
 *   onResumeSession - Callback to load the resumed conversation into the
 *                     always-mounted ConversationArea's message list
 *   activeView  - The current active view name (from PANELS)
 */
export function SessionsPanel({ sessionState, config, onViewChange, onResumeSession, activeView }) {
	const isActive = activeView === "sessions";
	const [sessions, setSessions] = useState([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState(null);
	const [resuming, setResuming] = useState(null);
	const { rows } = useWindowSize();
	// Bound the visible list to the terminal height minus header rows.
	const limit = Math.max(1, rows - 4);

	// Async load session list
	const sessionsDir = config?.memory?.sessionsDir || "memory/sessions/";
	const cwd = config?.cwd || process.cwd();
	const dir = join(cwd, sessionsDir);
	const transform = useCallback((file, filepath, st, frontmatter, content) => {
		const sessionId = file.replace(/\.md$/, "");
		// Files whose name is not a valid session ID cannot be resumed
		if (!isValidSessionId(sessionId)) return null;

		// Synthesize a topic from the first user message
		let topic = "";
		let isCronJob = false;
		try {
			const exchanges = JSON.parse(content);
			if (Array.isArray(exchanges)) {
				const firstUser = exchanges.find((e) => e.role === "user");
				if (firstUser?.content) {
					const msg = firstUser.content;
					topic = sanitizeLine(msg)
						.replace(/[\n\r]+/g, " ")
						.replace(/\s+/g, " ")
						.trim()
						.slice(0, 80);

					// Filter out cron-triggered skill executions
					isCronJob = /^run the .+ skill/i.test(msg.trim());
				}
			}
		} catch (_e) {
			// Body is not JSON — leave topic empty
		}

		// Skip cron job sessions
		if (isCronJob) return null;

		return {
			sessionId,
			fileName: file,
			mtime: st.mtime,
			size: st.size,
			messageCount: frontmatter.messageCount ?? 0,
			startedAt: frontmatter.startedAt || null,
			endedAt: frontmatter.endedAt || null,
			topic,
		};
	}, []);
	const {
		entries: loadedSessions,
		loading: sessionsLoading,
		error: loadError,
	} = useMarkdownEntries(dir, transform);
	useEffect(() => {
		// Sort by endedAt descending (most recent first), fallback to mtime
		const sorted = [...loadedSessions].sort((a, b) => {
			const aTime = a.endedAt ? new Date(a.endedAt).getTime() : a.mtime.getTime();
			const bTime = b.endedAt ? new Date(b.endedAt).getTime() : b.mtime.getTime();
			return bTime - aTime;
		});
		setSessions(sorted);
		setLoading(sessionsLoading);
		setError(loadError);
	}, [loadedSessions, sessionsLoading, loadError]);

	const handleResume = useCallback(
		async (sessionId) => {
			if (!sessionState || !sessionId) return;
			setResuming(sessionId);
			try {
				const sessionsDir = config?.memory?.sessionsDir || "memory/sessions/";
				const cwd = config?.cwd || process.cwd();
				const loaded = await resumeSession(sessionState, sessionsDir, sessionId, cwd);
				// Load the resumed conversation into the always-mounted
				// ConversationArea's message list. The ConversationArea stays
				// mounted across panel views (it is hidden, not unmounted), so
				// its mount effect never re-runs and it would otherwise keep
				// showing the previous session's messages.
				onResumeSession?.(loaded.conversation);
				// Navigate back to conversation view
				onViewChange?.("conversation");
			} catch (err) {
				setError(`Failed to resume session: ${err.message}`);
				setResuming(null);
			}
		},
		[sessionState, config, onViewChange, onResumeSession],
	);

	// Escape returns to conversation view
	useInput(
		(_input, key) => {
			if (key.escape) {
				onViewChange?.("conversation");
			}
		},
		{ isActive },
	);

	if (loading) {
		return React.createElement(
			Box,
			{ flexDirection: "column", paddingX: 1 },
			React.createElement(Text, { bold: true, color: "white" }, " Sessions"),
			React.createElement(Text, { color: "gray" }, " Loading sessions..."),
		);
	}

	if (error) {
		return React.createElement(
			Box,
			{ flexDirection: "column", paddingX: 1 },
			React.createElement(Text, { bold: true, color: "white" }, " Sessions"),
			React.createElement(Text, { color: "red" }, ` Error: ${error}`),
		);
	}

	if (sessions.length === 0) {
		return React.createElement(
			Box,
			{ flexDirection: "column", paddingX: 1 },
			React.createElement(Text, { bold: true, color: "white" }, " Sessions"),
			React.createElement(Text, { color: "gray" }, " No saved sessions."),
		);
	}

	const items = sessions.map((entry) => {
		const dateStr = entry.endedAt
			? new Date(entry.endedAt).toLocaleDateString(undefined, {
					month: "short",
					day: "numeric",
					hour: "2-digit",
					minute: "2-digit",
				})
			: entry.mtime.toLocaleDateString(undefined, {
					month: "short",
					day: "numeric",
					hour: "2-digit",
					minute: "2-digit",
				});
		const msgLabel = entry.messageCount === 1 ? "1 msg" : `${entry.messageCount} msgs`;
		const startStr = entry.startedAt
			? new Date(entry.startedAt).toLocaleDateString(undefined, {
					month: "short",
					day: "numeric",
					hour: "2-digit",
					minute: "2-digit",
				})
			: "";
		const isResumingThis = resuming === entry.sessionId;
		const label = `${isResumingThis ? "⟳ " : ""}${entry.sessionId.slice(0, 8)}...  ${msgLabel}  ${
			startStr ? `${startStr} → ` : ""
		}${dateStr}${entry.topic ? `  ${entry.topic}` : ""}`;
		return {
			label,
			value: entry,
			key: entry.sessionId,
		};
	});

	return React.createElement(
		Box,
		{ flexDirection: "column", paddingX: 1, flexGrow: 1 },
		React.createElement(Text, { bold: true, color: "white" }, " Sessions"),
		React.createElement(Text, { color: "gray" }, " ↑↓ navigate, Enter resume, Escape back"),
		React.createElement(SelectInput, {
			items,
			isFocused: isActive,
			limit,
			indicatorComponent: ActiveIndicator,
			itemComponent: ActiveItem,
			onSelect: (item) => handleResume(item.value.sessionId),
		}),
	);
}
