// Other Yard — shared runtime state for the `yard` Sprite.
// Owned by issue #9 / #10 (server + fork proof). No secrets live here:
// DATA_DIR contains runtime records, not provider credentials.

import { promises as fs } from 'node:fs';
import path from 'node:path';

// DATA_DIR is overridable so tests and scripts never touch a real yard disk.
export const DATA_DIR = process.env.OTHER_YARD_DATA_DIR || path.join(process.cwd(), 'data');

export const NIGHT_LOG_JSONL = path.join(DATA_DIR, 'night-log.jsonl');
export const CHECKPOINT_FILE = path.join(DATA_DIR, 'checkpoint-version.txt');
export const FORK_STATE_FILE = path.join(DATA_DIR, 'fork-state.json');

// The plain night log the dusk automation and issue #9 point at
// (/home/sprite/night.log on the Sprite, $HOME here). Best effort only.
export const NIGHT_LOG_TEXT = path.join(
  process.env.OTHER_YARD_HOME_LOG_DIR || process.env.HOME || process.cwd(),
  'night.log',
);

export const YARD_TIMEZONE = 'Asia/Tokyo';

/** Human-readable clock line, e.g. `21:14`. */
export function tokyoClock(date = new Date()) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: YARD_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

async function ensureDir(dir) {
  await fs.mkdir(dir, { recursive: true });
}

/** Append one structured night-log line; also best-effort append the plain text line. */
export async function appendNightLog(entry) {
  await ensureDir(DATA_DIR);
  const line = {
    time: new Date().toISOString(),
    localTime: tokyoClock(),
    ...entry,
  };
  await fs.appendFile(NIGHT_LOG_JSONL, JSON.stringify(line) + '\n', 'utf8');
  try {
    await fs.appendFile(
      NIGHT_LOG_TEXT,
      `${tokyoClock()}  ${entry.animal ?? '-'}  ${entry.impulse ?? '-'}  ${entry.verdict ?? '-'}\n`,
      'utf8',
    );
  } catch {
    // The JSONL log under DATA_DIR is the source of truth; the $HOME copy
    // is a courtesy for the dusk automation, never fatal.
  }
  return line;
}

/** Read the whole night log, oldest first. Missing file means empty log. */
export async function readNightLog() {
  let raw;
  try {
    raw = await fs.readFile(NIGHT_LOG_JSONL, 'utf8');
  } catch {
    return [];
  }
  const lines = [];
  for (const l of raw.split('\n')) {
    const t = l.trim();
    if (!t) continue;
    try {
      lines.push(JSON.parse(t));
    } catch {
      // keep going: one corrupt line must not blank the log
    }
  }
  return lines;
}

/** Checkpoint version counter, bumped once per successful checkpoint. */
export async function bumpCheckpointVersion() {
  await ensureDir(DATA_DIR);
  const current = await readCheckpointVersion();
  const next = current + 1;
  await fs.writeFile(CHECKPOINT_FILE, String(next), 'utf8');
  return next;
}

export async function readCheckpointVersion() {
  try {
    const n = Number.parseInt((await fs.readFile(CHECKPOINT_FILE, 'utf8')).trim(), 10);
    return Number.isFinite(n) ? n : 0;
  } catch {
    return 0;
  }
}

/** Record the current fork state: null, or {name, checkpointId, createdAt}. */
export async function setForkState(fork) {
  await ensureDir(DATA_DIR);
  if (fork == null) {
    await fs.rm(FORK_STATE_FILE, { force: true });
    return null;
  }
  const record = { createdAt: new Date().toISOString(), ...fork };
  const temp = `${FORK_STATE_FILE}.tmp`;
  await fs.writeFile(temp, JSON.stringify(record), { encoding: 'utf8', mode: 0o600 });
  await fs.rename(temp, FORK_STATE_FILE);
  return record;
}

export async function readForkState() {
  try {
    return JSON.parse(await fs.readFile(FORK_STATE_FILE, 'utf8'));
  } catch {
    return null;
  }
}
