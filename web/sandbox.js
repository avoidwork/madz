/**
 * Sandbox IDE frontend module.
 * Fetches file tree, renders code/diff views, connects to WebSocket for real-time updates.
 */

const fileTreeEl = document.getElementById("file-tree");
const codeViewerEl = document.getElementById("code-viewer");
const currentFileEl = document.getElementById("current-file");
const diffToggleBtn = document.getElementById("diff-toggle");

let currentPath = null;
let diffMode = false;
let ws = null;

// --- File Tree ---

/**
 * Fetch and render the file tree from the API.
 */
async function loadFileTree() {
	try {
		const res = await fetch("/api/sandbox/files");
		if (!res.ok) return;
		const entries = await res.json();
		renderFileTree(entries);
	} catch {
		fileTreeEl.textContent = "Failed to load files";
	}
}

/**
 * Render a flat list of entries into a tree structure.
 * @param {Array<{path: string, type: string, size?: number}>} entries
 */
function renderFileTree(entries) {
	fileTreeEl.innerHTML = "";
	const tree = buildTree(entries);
	renderNodes(tree, fileTreeEl, 0);
}

/**
 * Build a nested tree from flat entries.
 * @param {Array} entries
 * @returns {Object} Tree structure
 */
function buildTree(entries) {
	const root = { children: {}, files: [] };
	for (const entry of entries) {
		const parts = entry.path.replace(/\/$/, "").split("/");
		let node = root;
		for (let i = 0; i < parts.length - 1; i++) {
			if (!node.children[parts[i]]) {
				node.children[parts[i]] = { children: {}, files: [] };
			}
			node = node.children[parts[i]];
		}
		if (entry.type === "directory") {
			if (!node.children[parts[parts.length - 1]]) {
				node.children[parts[parts.length - 1]] = { children: {}, files: [] };
			}
		} else {
			node.files.push({ name: parts[parts.length - 1], path: entry.path, size: entry.size });
		}
	}
	return root;
}

/**
 * Recursively render tree nodes.
 * @param {Object} node - Tree node
 * @param {HTMLElement} container - DOM container
 * @param {number} depth - Nesting depth
 */
function renderNodes(node, container, depth) {
	const dirs = Object.keys(node.children).sort();
	const files = node.files.sort((a, b) => a.name.localeCompare(b.name));

	for (const dirName of dirs) {
		const dirNode = node.children[dirName];
		const item = document.createElement("div");
		item.className = "tree-item directory";
		item.innerHTML = `<span class="icon"></span><span class="label">${escapeHtml(dirName)}</span>`;

		const childContainer = document.createElement("div");
		childContainer.className = "tree-children collapsed";

		item.addEventListener("click", () => {
			item.classList.toggle("expanded");
			childContainer.classList.toggle("collapsed");
		});

		container.appendChild(item);
		container.appendChild(childContainer);
		renderNodes(dirNode, childContainer, depth + 1);
	}

	for (const file of files) {
		const item = document.createElement("div");
		item.className = "tree-item file";
		item.dataset.path = file.path;
		item.innerHTML = `<span class="icon"></span><span class="label">${escapeHtml(file.name)}</span>`;
		item.addEventListener("click", () => selectFile(file.path));
		container.appendChild(item);
	}
}

// --- File Content ---

/**
 * Select and display a file.
 * @param {string} path - Relative file path
 */
async function selectFile(path) {
	currentPath = path;
	diffMode = false;
	diffToggleBtn.classList.remove("active");
	currentFileEl.textContent = path;

	// Highlight in tree
	fileTreeEl.querySelectorAll(".tree-item").forEach((el) => el.classList.remove("active"));
	const treeItem = fileTreeEl.querySelector(`[data-path="${CSS.escape(path)}"]`);
	if (treeItem) treeItem.classList.add("active");

	try {
		const res = await fetch(`/api/sandbox/file?path=${encodeURIComponent(path)}`);
		if (!res.ok) {
			codeViewerEl.innerHTML = `<div class="placeholder">Error: ${res.status}</div>`;
			return;
		}
		const data = await res.json();
		renderCode(data.content);
	} catch {
		codeViewerEl.innerHTML = `<div class="placeholder">Failed to load file</div>`;
	}
}

/**
 * Render file content with line numbers and basic syntax highlighting.
 * @param {string} content - File content
 */
function renderCode(content) {
	const lines = content.split("\n");
	codeViewerEl.innerHTML = "";
	const fragment = document.createDocumentFragment();

	for (let i = 0; i < lines.length; i++) {
		const lineEl = document.createElement("div");
		lineEl.className = "code-line";

		const numEl = document.createElement("span");
		numEl.className = "line-number";
		numEl.textContent = String(i + 1);

		const contentEl = document.createElement("span");
		contentEl.className = "line-content";
		contentEl.innerHTML = highlightSyntax(lines[i]);

		lineEl.appendChild(numEl);
		lineEl.appendChild(contentEl);
		fragment.appendChild(lineEl);
	}
	codeViewerEl.appendChild(fragment);
}

// --- Diff View ---

/**
 * Toggle between file view and diff view.
 */
async function toggleDiff() {
	if (!currentPath) return;
	diffMode = !diffMode;
	diffToggleBtn.classList.toggle("active", diffMode);

	if (diffMode) {
		await loadDiff(currentPath);
	} else {
		await selectFile(currentPath);
	}
}

/**
 * Load and render the diff for a file.
 * @param {string} path - Relative file path
 */
async function loadDiff(path) {
	try {
		const res = await fetch(`/api/sandbox/diff?path=${encodeURIComponent(path)}`);
		const diffText = await res.text();
		if (!diffText.trim()) {
			codeViewerEl.innerHTML = `<div class="placeholder">No changes</div>`;
			return;
		}
		renderDiff(diffText);
	} catch {
		codeViewerEl.innerHTML = `<div class="placeholder">Failed to load diff</div>`;
	}
}

/**
 * Parse and render a unified diff.
 * @param {string} diffText - Unified diff text
 */
function renderDiff(diffText) {
	const lines = diffText.split("\n");
	codeViewerEl.innerHTML = "";
	const fragment = document.createDocumentFragment();
	let oldLine = 0;
	let newLine = 0;

	for (const line of lines) {
		const lineEl = document.createElement("div");
		lineEl.className = "code-line";

		const numEl = document.createElement("span");
		numEl.className = "line-number";

		const contentEl = document.createElement("span");
		contentEl.className = "line-content";
		contentEl.textContent = line;

		if (line.startsWith("+") && !line.startsWith("+++")) {
			lineEl.classList.add("diff-added");
			newLine++;
			numEl.textContent = String(newLine);
		} else if (line.startsWith("-") && !line.startsWith("---")) {
			lineEl.classList.add("diff-removed");
			oldLine++;
			numEl.textContent = String(oldLine);
		} else if (line.startsWith("@@")) {
			const match = line.match(/@@ -(\d+).*?\+(\d+)/);
			if (match) {
				oldLine = parseInt(match[1], 10) - 1;
				newLine = parseInt(match[2], 10) - 1;
			}
			numEl.textContent = "";
			contentEl.style.color = "#569cd6";
		} else {
			lineEl.classList.add("diff-context");
			oldLine++;
			newLine++;
			numEl.textContent = `${oldLine}`;
		}

		lineEl.appendChild(numEl);
		lineEl.appendChild(contentEl);
		fragment.appendChild(lineEl);
	}
	codeViewerEl.appendChild(fragment);
}

// --- WebSocket ---

/**
 * Connect to the sandbox WebSocket for real-time updates.
 */
function connectWebSocket() {
	const protocol = location.protocol === "https:" ? "wss:" : "ws:";
	const url = `${protocol}//${location.host}/ws/sandbox`;

	ws = new WebSocket(url);

	ws.onmessage = (event) => {
		try {
			const data = JSON.parse(event.data);
			handleFileEvent(data);
		} catch {
			// Ignore malformed messages
		}
	};

	ws.onclose = () => {
		// Reconnect after 2 seconds
		setTimeout(connectWebSocket, 2000);
	};

	ws.onerror = () => {
		ws.close();
	};
}

/**
 * Handle a file event from the WebSocket.
 * @param {{type: string, path: string, timestamp: number}} event
 */
function handleFileEvent(event) {
	const { type, path } = event;

	if (type === "file:create" || type === "file:delete") {
		// Refresh the file tree
		loadFileTree();
	}

	if (type === "file:write" && path === currentPath) {
		// Refresh the currently-viewed file
		if (diffMode) {
			loadDiff(currentPath);
		} else {
			selectFile(currentPath);
		}
	}
}

// --- Syntax Highlighting ---

/**
 * Apply basic syntax highlighting to a line of code.
 * @param {string} line - Source code line
 * @returns {string} HTML with highlighting spans
 */
function highlightSyntax(line) {
	let result = escapeHtml(line);

	// Comments (// and #)
	const commentMatch = result.match(/^(\s*)(\/\/.*|#.*)$/);
	if (commentMatch) {
		return `${commentMatch[1]}<span class="hl-comment">${commentMatch[2]}</span>`;
	}

	// Strings
	result = result.replace(/(["'`])(?:(?!\1|\\).|\\.)*\1/g, '<span class="hl-string">$&</span>');

	// Keywords
	const keywords = /\b(const|let|var|function|return|if|else|for|while|class|import|export|from|async|await|try|catch|throw|new|this|typeof|instanceof)\b/g;
	result = result.replace(keywords, '<span class="hl-keyword">$1</span>');

	// Numbers
	result = result.replace(/\b(\d+\.?\d*)\b/g, '<span class="hl-number">$1</span>');

	return result;
}

/**
 * Escape HTML entities to prevent XSS.
 * @param {string} str - Raw string
 * @returns {string} Escaped string
 */
function escapeHtml(str) {
	return str
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;")
		.replace(/'/g, "&#039;");
}

// --- Panel Resizing ---

function initResizers() {
	const dividerLeft = document.getElementById("divider-left");
	const dividerRight = document.getElementById("divider-right");
	const panelLeft = document.getElementById("panel-left");
	const panelRight = document.getElementById("panel-right");
	const container = document.getElementById("app");

	let startX, startWidth, panel, isLeft;

	function onMouseMove(e) {
		const diff = e.clientX - startX;
		const newWidth = isLeft ? startWidth + diff : startWidth - diff;
		if (newWidth > 100 && newWidth < 600) {
			panel.style.width = `${newWidth}px`;
			container.style.gridTemplateColumns =
				`${panelLeft.style.width || "250px"} 4px 1fr 4px ${panelRight.style.width || "300px"}`;
		}
	}

	function onMouseUp() {
		document.removeEventListener("mousemove", onMouseMove);
		document.removeEventListener("mouseup", onMouseUp);
		dividerLeft.classList.remove("active");
		dividerRight.classList.remove("active");
	}

	dividerLeft.addEventListener("mousedown", (e) => {
		isLeft = true;
		panel = panelLeft;
		startX = e.clientX;
		startWidth = panelLeft.offsetWidth;
		dividerLeft.classList.add("active");
		document.addEventListener("mousemove", onMouseMove);
		document.addEventListener("mouseup", onMouseUp);
	});

	dividerRight.addEventListener("mousedown", (e) => {
		isLeft = false;
		panel = panelRight;
		startX = e.clientX;
		startWidth = panelRight.offsetWidth;
		dividerRight.classList.add("active");
		document.addEventListener("mousemove", onMouseMove);
		document.addEventListener("mouseup", onMouseUp);
	});
}

// --- Init ---

diffToggleBtn.addEventListener("click", toggleDiff);
loadFileTree();
connectWebSocket();
initResizers();