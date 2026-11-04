import { describe, expect, it } from 'vitest';
import { compareSnapshot } from '../src/commands/diff.js';
import { emptyNotes, type Snapshot } from '../src/types.js';

const saved: Snapshot = {
  tool: 'handoff',
  generatedAt: '2026-10-20T12:00:00.000Z',
  project: 'demo',
  git: {
    isRepo: true,
    branch: 'main',
    commit: 'abc1234',
    recentCommits: [],
    changes: [
      { path: 'keep.ts', status: 'modified', staged: false },
      { path: 'clean.ts', status: 'modified', staged: false },
      { path: 'stage.ts', status: 'modified', staged: false },
    ],
  },
  tests: null,
  notes: {
    ...emptyNotes(),
    next: [
      { text: 'finish tests', ts: '2026-10-20T11:00:00.000Z' },
      { text: 'old task', ts: '2026-10-20T10:00:00.000Z' },
    ],
    decisions: [{ text: 'use sqlite', ts: '2026-10-20T09:00:00.000Z' }],
  },
  env: { node: 'v22', os: 'linux' },
  fingerprint: 'saved-fingerprint',
};

describe('compareSnapshot', () => {
  it('finds commit, branch, working tree, and note changes', () => {
    const notes = {
      ...emptyNotes(),
      next: [
        { text: 'finish tests', ts: '2026-10-20T11:00:00.000Z', done: true },
        { text: 'new task', ts: '2026-10-20T13:00:00.000Z' },
      ],
      decisions: [],
    };

    const result = compareSnapshot(
      saved,
      [
        { path: 'keep.ts', status: 'modified', staged: false },
        { path: 'stage.ts', status: 'modified', staged: true },
        { path: 'new.ts', status: 'untracked', staged: false },
      ],
      notes,
      ['def5678\tadd feature'],
      false,
      'feature/work',
    );

    expect(result.commits).toEqual(['def5678\tadd feature']);
    expect(result.branchChanged).toBe(true);
    expect(result.addedFiles.map((file) => file.path)).toEqual(['new.ts']);
    expect(result.cleanedFiles.map((file) => file.path)).toEqual(['clean.ts']);
    expect(result.changedFiles.map((file) => file.path)).toEqual(['stage.ts']);
    expect(result.stillDirtyFiles.map((file) => file.path)).toEqual(['keep.ts']);
    expect(result.addedNotes).toEqual([{ kind: 'next', note: { text: 'new task', ts: '2026-10-20T13:00:00.000Z' } }]);
    expect(result.removedNotes.map(({ kind, note }) => [kind, note.text])).toEqual([['next', 'old task'], ['decision', 'use sqlite']]);
    expect(result.completedNotes.map((note) => note.text)).toEqual(['finish tests']);
  });

  it('marks history as unavailable when the saved commit is not comparable', () => {
    const result = compareSnapshot(saved, saved.git.changes, saved.notes, [], true, 'main');
    expect(result.historyUnavailable).toBe(true);
    expect(result.branchChanged).toBe(false);
  });
});
