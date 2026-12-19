/**
 * LabBot's composer conveniences, taken from Frappe Builder's assistant
 * ("Bob", MIT licence, Copyright (c) 2023-2026 Frappe Technologies Pvt. Ltd.
 * and contributors): `/` commands, and Up/Down through what you asked before,
 * shell-style. Pure functions, so they are tested without a browser.
 */

export type LabbotCommand = {
  name: string;
  /** What the menu says it does. */
  description: string;
  /** Typed text after the command, e.g. "batch 2 at 30 C" in "/fill batch 2 at 30 C". */
  takesText: boolean;
};

export const LABBOT_COMMANDS: LabbotCommand[] = [
  { name: 'fill', description: 'Turn what you did into records to check and save', takesText: true },
  { name: 'ask', description: 'Ask a question about the lab', takesText: true },
  { name: 'photo', description: 'Add a photo of your notes', takesText: false },
  { name: 'new', description: 'Start a new conversation', takesText: false },
  { name: 'help', description: 'What LabBot can do', takesText: false },
];

/** "/fill ran batch 2" → { name: 'fill', text: 'ran batch 2' }; anything else → null. */
export function parseCommand(draft: string): { command: LabbotCommand; text: string } | null {
  const m = /^\/([a-z]+)(?:\s+([\s\S]*))?$/i.exec(draft.trim());
  if (!m) return null;
  const command = LABBOT_COMMANDS.find((c) => c.name === m[1]!.toLowerCase());
  return command ? { command, text: (m[2] ?? '').trim() } : null;
}

/** The commands to offer while someone is typing "/…" with no space yet. */
export function commandSuggestions(draft: string): LabbotCommand[] {
  const m = /^\/([a-z]*)$/i.exec(draft);
  if (!m) return [];
  const typed = m[1]!.toLowerCase();
  return LABBOT_COMMANDS.filter((c) => c.name.startsWith(typed));
}

/** The caret is on the first line (going up) or the last line (going down). */
export function caretAtEdge(value: string, selectionStart: number, selectionEnd: number, up: boolean): boolean {
  return up ? !value.slice(0, selectionStart).includes('\n') : !value.slice(selectionEnd).includes('\n');
}

/**
 * One press of Up (older) or Down (newer) through earlier questions, newest
 * first. It starts only from an empty box, and keeps going while the box still
 * shows a recalled question, so in a draft the keys go on moving the caret.
 * Returns null when the key should do its ordinary job.
 */
export function stepHistory(input: {
  sent: string[];
  index: number;
  value: string;
  older: boolean;
  caretAtEdge: boolean;
}): { index: number; value: string } | null {
  const { sent, older } = input;
  const browsing = input.index >= 0 && input.value === sent[input.index];
  const index = browsing ? input.index : -1;
  const takes = browsing ? input.caretAtEdge : older && !input.value;
  if (!takes || sent.length === 0) return null;
  const next = Math.min(index + (older ? 1 : -1), sent.length - 1);
  return { index: next, value: next < 0 ? '' : sent[next]! };
}
