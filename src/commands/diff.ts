import { git, getGitState } from '../git.js';
import { loadNotes } from '../notes.js';
import { dim, header, sym, timeAgo } from '../render.js';
import type { GitFileChange, Note, NoteKind, NotesStore, Snapshot } from '../types.js';
import { readState } from './show.js';

export interface SnapshotDiff {
  commits: string[];
  historyUnavailable: boolean;
  branchChanged: boolean;
  addedFiles: GitFileChange[];
  cleanedFiles: GitFileChange[];
  changedFiles: Array<{ path: string; before: GitFileChange; after: GitFileChange }>;
  stillDirtyFiles: GitFileChange[];
  addedNotes: Array<{ kind: NoteKind; note: Note }>;
  removedNotes: Array<{ kind: NoteKind; note: Note }>;
  completedNotes: Note[];
}

const NOTE_LISTS: Array<[NoteKind, keyof NotesStore]> = [
  ['next', 'next'],
  ['decision', 'decisions'],
  ['failed', 'failed'],
  ['blocker', 'blockers'],
];

function noteKey(note: Note): string {
  return `${note.ts}\0${note.text}`;
}

/** Compare the saved Git and notes snapshot with current local state. */
export function compareSnapshot(
  saved: Snapshot,
  currentChanges: GitFileChange[],
  currentNotes: NotesStore,
  commits: string[] = [],
  historyUnavailable = false,
  currentBranch?: string,
): SnapshotDiff {
  const beforeFiles = new Map(saved.git.changes.map((change) => [change.path, change]));
  const afterFiles = new Map(currentChanges.map((change) => [change.path, change]));
  const addedFiles: GitFileChange[] = [];
  const cleanedFiles: GitFileChange[] = [];
  const changedFiles: SnapshotDiff['changedFiles'] = [];
  const stillDirtyFiles: GitFileChange[] = [];

  for (const [path, after] of afterFiles) {
    const before = beforeFiles.get(path);
    if (!before) addedFiles.push(after);
    else if (before.status !== after.status || before.staged !== after.staged) changedFiles.push({ path, before, after });
    else stillDirtyFiles.push(after);
  }
  for (const [path, before] of beforeFiles) {
    if (!afterFiles.has(path)) cleanedFiles.push(before);
  }

  const addedNotes: SnapshotDiff['addedNotes'] = [];
  const removedNotes: SnapshotDiff['removedNotes'] = [];
  const completedNotes: Note[] = [];
  for (const [kind, key] of NOTE_LISTS) {
    const before = saved.notes?.[key] ?? [];
    const after = currentNotes[key] ?? [];
    const afterByKey = new Map(after.map((note) => [noteKey(note), note]));
    const beforeByKey = new Map(before.map((note) => [noteKey(note), note]));

    for (const note of after) {
      const prior = beforeByKey.get(noteKey(note));
      if (!prior) addedNotes.push({ kind, note });
      else if (kind === 'next' && !prior.done && note.done) completedNotes.push(note);
    }
    for (const note of before) {
      if (!afterByKey.has(noteKey(note))) removedNotes.push({ kind, note });
    }
  }

  return {
    commits,
    historyUnavailable,
    branchChanged: Boolean(saved.git.branch && currentBranch && saved.git.branch !== currentBranch),
    addedFiles,
    cleanedFiles,
    changedFiles,
    stillDirtyFiles,
    addedNotes,
    removedNotes,
    completedNotes,
  };
}

export function runDiff(cwd: string): number {
  const saved = readState(cwd);
  if (!saved) {
    console.error(`${sym.warn} no snapshot yet. Run \`handoff save\` to create one.`);
    return 1;
  }

  const currentGit = getGitState(cwd);
  const currentNotes = loadNotes(cwd);
  let commits: string[] = [];
  let historyUnavailable = false;

  if (saved.git.isRepo && currentGit.isRepo && saved.git.commit) {
    const savedCommit = git(['rev-parse', '--verify', `${saved.git.commit}^{commit}`], cwd)?.trim();
    const currentCommit = git(['rev-parse', '--verify', 'HEAD^{commit}'], cwd)?.trim();
    if (!savedCommit || !currentCommit) {
      historyUnavailable = true;
    } else if (savedCommit !== currentCommit) {
      if (git(['merge-base', '--is-ancestor', savedCommit, 'HEAD'], cwd) === null) {
        historyUnavailable = true;
      } else {
        const raw = git(['log', '--format=%h%x09%s', `${savedCommit}..HEAD`], cwd);
        if (raw === null) historyUnavailable = true;
        else {
          commits = raw.trim().split('\n').filter(Boolean).reverse();
        }
      }
    }
  } else if (saved.git.isRepo || currentGit.isRepo) {
    historyUnavailable = true;
  }

  const diff = compareSnapshot(
    saved,
    currentGit.changes,
    currentNotes,
    commits,
    historyUnavailable,
    currentGit.branch,
  );

  console.log(header(`Changes since snapshot · ${saved.project}`));
  console.log(`  ${dim(`${timeAgo(saved.generatedAt)} (${saved.generatedAt})`)}`);

  let hasRecordedChanges = false;
  if (diff.branchChanged) {
    console.log(`\n${sym.info} branch: ${saved.git.branch} → ${currentGit.branch}`);
    hasRecordedChanges = true;
  }
  if (diff.commits.length > 0) {
    console.log(`\n${sym.info} ${diff.commits.length} commit${diff.commits.length === 1 ? '' : 's'} since saved HEAD`);
    for (const commit of diff.commits) console.log(`  ${commit.replace('\t', '  ')}`);
    hasRecordedChanges = true;
  }
  if (diff.historyUnavailable) {
    console.log(`\n${sym.warn} commit history could not be compared (saved HEAD may be on another history)`);
    hasRecordedChanges = true;
  }

  if (diff.addedFiles.length || diff.cleanedFiles.length || diff.changedFiles.length || diff.stillDirtyFiles.length) {
    console.log('\nWorking tree');
    if (diff.addedFiles.length) {
      console.log(`  New paths (${diff.addedFiles.length}):`);
      for (const file of diff.addedFiles) console.log(`    + ${file.path} (${file.status}${file.staged ? ', staged' : ''})`);
      hasRecordedChanges = true;
    }
    if (diff.cleanedFiles.length) {
      console.log(`  Now clean (${diff.cleanedFiles.length}):`);
      for (const file of diff.cleanedFiles) console.log(`    ✓ ${file.path}`);
      hasRecordedChanges = true;
    }
    if (diff.changedFiles.length) {
      console.log(`  Status changed (${diff.changedFiles.length}):`);
      for (const file of diff.changedFiles) {
        console.log(`    ~ ${file.path}: ${file.before.status}${file.before.staged ? ', staged' : ''} → ${file.after.status}${file.after.staged ? ', staged' : ''}`);
      }
      hasRecordedChanges = true;
    }
    if (diff.stillDirtyFiles.length) {
      console.log(`  Still uncommitted (${diff.stillDirtyFiles.length}):`);
      for (const file of diff.stillDirtyFiles) console.log(`    · ${file.path} (${file.status}${file.staged ? ', staged' : ''})`);
      console.log(`  ${dim('Handoff stores paths and status, not the uncommitted file contents.')}`);
    }
  }

  if (diff.addedNotes.length || diff.removedNotes.length || diff.completedNotes.length) {
    console.log('\nNotes');
    for (const { kind, note } of diff.addedNotes) {
      console.log(`  + ${kind}: ${note.text}`);
      hasRecordedChanges = true;
    }
    for (const note of diff.completedNotes) {
      console.log(`  ✓ completed: ${note.text}`);
      hasRecordedChanges = true;
    }
    for (const { kind, note } of diff.removedNotes) {
      console.log(`  − removed ${kind}: ${note.text}`);
      hasRecordedChanges = true;
    }
  }

  if (!hasRecordedChanges) console.log(`\n${sym.ok} No recorded changes since the snapshot.`);
  return 0;
}
