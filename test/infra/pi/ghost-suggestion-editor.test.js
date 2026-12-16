import test from "node:test";
import assert from "node:assert/strict";
import { findEndCursor, GhostSuggestionEditor } from "../../../dist/infra/pi/ghost-suggestion-editor.js";

function createHistoryStore() {
	let state = { entries: [], index: -1 };
	return {
		get() {
			return { entries: [...state.entries], index: state.index };
		},
		set(next) {
			state = { entries: [...next.entries], index: next.index };
		},
	};
}

function createEditor(store, { text = "", suggestion, ghostAcceptKeys = ["space"] } = {}) {
	const tui = {
		terminal: { rows: 24 },
		requestRender() {},
	};
	const theme = {
		borderColor(text) {
			return text;
		},
	};
	const keybindings = {
		matches() {
			return false;
		},
	};

	const editor = new GhostSuggestionEditor(
		tui,
		theme,
		keybindings,
		() => suggestion,
		() => 1,
		ghostAcceptKeys,
		() => store.get(),
		(state) => store.set(state),
	);
	editor.setText(text);
	return editor;
}

test("restores submitted prompt history after ghost editor swaps", () => {
	const store = createHistoryStore();
	const firstEditor = createEditor(store);

	firstEditor.addToHistory("older prompt");
	firstEditor.addToHistory("latest prompt");

	const swappedEditor = createEditor(store);
	swappedEditor.handleInput("\x1b[A");

	assert.equal(swappedEditor.getText(), "latest prompt");
});

test("preserves active history navigation state across ghost editor swaps", () => {
	const store = createHistoryStore();
	const firstEditor = createEditor(store);

	firstEditor.addToHistory("older prompt");
	firstEditor.addToHistory("latest prompt");
	firstEditor.handleInput("\x1b[A");
	assert.equal(firstEditor.getText(), "latest prompt");

	const swappedEditor = createEditor(store, { text: firstEditor.getText() });
	swappedEditor.handleInput("\x1b[B");

	assert.equal(swappedEditor.getText(), "");
});

test("accepts ghost suggestion with Space by default", () => {
	const store = createHistoryStore();
	const editor = createEditor(store, { suggestion: "hello world" });

	editor.handleInput(" ");

	assert.equal(editor.getText(), "hello world");
});

test("accepts ghost suggestion with right arrow when configured", () => {
	const store = createHistoryStore();
	const editor = createEditor(store, { suggestion: "hello world", ghostAcceptKeys: ["right"] });

	editor.handleInput("\x1b[C");

	assert.equal(editor.getText(), "hello world");
});

const PI_CURSOR_MARKER = "\x1b_pi:c\x07";
const PI_FAKE_CURSOR_START = "\x1b_pi:fc\x07";
const PI_FAKE_CURSOR_END = "\x1b_pi:/fc\x07";
const GHOST_COLOR = "\x1b[38;5;244m";

function stripAnsi(line) {
	return line.replace(/\x1b_[^\x07]*\x07/g, "").replace(/\x1b\[[0-9;]*m/g, "");
}

test("findEndCursor locates Pi 1.10 fake cursor markers", () => {
	const line = `hel${PI_CURSOR_MARKER}${PI_FAKE_CURSOR_START} ${PI_FAKE_CURSOR_END}    `;
	const cursor = findEndCursor(line);
	assert.ok(cursor);
	assert.equal(line.slice(cursor.index, cursor.end), `${PI_FAKE_CURSOR_START} ${PI_FAKE_CURSOR_END}`);
});

test("findEndCursor prefers Pi fake cursor markers over ANSI-styled spaces in text", () => {
	const line = `\x1b[1m \x1b[0mab${PI_CURSOR_MARKER}${PI_FAKE_CURSOR_START} ${PI_FAKE_CURSOR_END}  `;
	const cursor = findEndCursor(line);
	assert.ok(cursor);
	assert.equal(line.slice(cursor.index, cursor.end), `${PI_FAKE_CURSOR_START} ${PI_FAKE_CURSOR_END}`);
});

test("findEndCursor keeps supporting legacy ANSI and block cursors", () => {
	for (const cursorText of ["\x1b[7m \x1b[0m", "\x1b[5;7m \x1b[27m", "█", "▌", "▋", "▉", "▓"]) {
		const line = `hel${PI_CURSOR_MARKER}${cursorText}   `;
		const cursor = findEndCursor(line);
		assert.ok(cursor, `expected cursor match for ${JSON.stringify(cursorText)}`);
		assert.equal(line.slice(cursor.index, cursor.end), cursorText);
	}
	assert.equal(findEndCursor("plain text without cursor"), undefined);
});

test("renders ghost suggestion after the cursor of the installed Pi editor", () => {
	const store = createHistoryStore();
	const editor = createEditor(store, { text: "hel", suggestion: "hello world" });
	editor.focused = true;

	const lines = editor.render(40);

	assert.match(lines[1], new RegExp(`${GHOST_COLOR.replace(/[[\]]/g, "\\$&")}lo world`));
	assert.equal(stripAnsi(lines[1]).trimEnd(), "hel lo world");
});

test("renders ghost suggestion after Pi 1.10 fake cursor markers", (t) => {
	const width = 40;
	const contentLine = `hel${PI_CURSOR_MARKER}${PI_FAKE_CURSOR_START} ${PI_FAKE_CURSOR_END}${" ".repeat(width - 4)}`;
	t.mock.method(Object.getPrototypeOf(GhostSuggestionEditor.prototype), "render", () => [
		"─".repeat(width),
		contentLine,
		"─".repeat(width),
	]);
	const store = createHistoryStore();
	const editor = createEditor(store, { text: "hel", suggestion: "hello world" });

	const lines = editor.render(width);

	assert.equal(lines.length, 3);
	assert.ok(
		lines[1].startsWith(`hel${PI_CURSOR_MARKER}${PI_FAKE_CURSOR_START} ${PI_FAKE_CURSOR_END}${GHOST_COLOR}lo world`),
		JSON.stringify(lines[1]),
	);
	assert.equal(stripAnsi(lines[1]).length, width);

	// Pi's TUI drops the fake cursor when the hardware cursor is shown; the ghost must survive that.
	const focusedFakeCursor = /(\x1b_pi:c\x07)\x1b_pi:fc\x07(.*?)(?:\x1b_pi:\/fc\x07|$)/s;
	assert.equal(stripAnsi(lines[1].replace(focusedFakeCursor, "$1$2")).trimEnd(), "hel lo world");
});

test("renders multiline ghost suggestion below Pi 1.10 fake cursor on empty editor", (t) => {
	const width = 40;
	const contentLine = `${PI_CURSOR_MARKER}${PI_FAKE_CURSOR_START} ${PI_FAKE_CURSOR_END}${" ".repeat(width - 1)}`;
	t.mock.method(Object.getPrototypeOf(GhostSuggestionEditor.prototype), "render", () => [
		"─".repeat(width),
		contentLine,
		"─".repeat(width),
	]);
	const store = createHistoryStore();
	const editor = createEditor(store, { suggestion: "first line\nsecond line" });

	const lines = editor.render(width);

	assert.equal(lines.length, 4);
	assert.equal(stripAnsi(lines[1]).trimEnd(), " first line");
	assert.equal(stripAnsi(lines[2]).trimEnd(), "second line");
	assert.equal(lines[3], "─".repeat(width));
});
