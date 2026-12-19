import { describe, expect, it } from 'vitest';
import { caretAtEdge, commandSuggestions, parseCommand, stepHistory } from './labbot-commands';

describe('parseCommand', () => {
  it('reads a command and the text after it, and ignores everything else', () => {
    expect(parseCommand('/fill ran batch 2 at 30 C')).toMatchObject({ command: { name: 'fill' }, text: 'ran batch 2 at 30 C' });
    expect(parseCommand('/NEW')).toMatchObject({ command: { name: 'new' }, text: '' });
    expect(parseCommand('/nope')).toBeNull();
    expect(parseCommand('what is 1/2?')).toBeNull();
  });

  it('suggests commands while the name is being typed', () => {
    expect(commandSuggestions('/').length).toBeGreaterThan(3);
    expect(commandSuggestions('/f').map((c) => c.name)).toEqual(['fill']);
    expect(commandSuggestions('/fill ')).toEqual([]);
    expect(commandSuggestions('fill')).toEqual([]);
  });
});

describe('stepHistory', () => {
  const sent = ['newest', 'middle', 'oldest'];
  it('starts from an empty box going up, walks back and forward, and leaves the box empty past the newest', () => {
    let s = stepHistory({ sent, index: -1, value: '', older: true, caretAtEdge: true })!;
    expect(s).toEqual({ index: 0, value: 'newest' });
    s = stepHistory({ sent, index: s.index, value: s.value, older: true, caretAtEdge: true })!;
    expect(s).toEqual({ index: 1, value: 'middle' });
    s = stepHistory({ sent, index: s.index, value: s.value, older: false, caretAtEdge: true })!;
    expect(s).toEqual({ index: 0, value: 'newest' });
    expect(stepHistory({ sent, index: 0, value: 'newest', older: false, caretAtEdge: true })).toEqual({ index: -1, value: '' });
    expect(stepHistory({ sent, index: 2, value: 'oldest', older: true, caretAtEdge: true })).toEqual({ index: 2, value: 'oldest' });
  });

  it('never takes the key over a draft, or mid-way through a multi-line question', () => {
    expect(stepHistory({ sent, index: -1, value: 'my draft', older: true, caretAtEdge: true })).toBeNull();
    expect(stepHistory({ sent, index: 0, value: 'newest', older: true, caretAtEdge: false })).toBeNull();
    expect(stepHistory({ sent: [], index: -1, value: '', older: true, caretAtEdge: true })).toBeNull();
  });

  it('knows when the caret is on the first or last line', () => {
    expect(caretAtEdge('a\nb', 0, 0, true)).toBe(true);
    expect(caretAtEdge('a\nb', 3, 3, true)).toBe(false);
    expect(caretAtEdge('a\nb', 3, 3, false)).toBe(true);
  });
});
