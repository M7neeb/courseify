/** One line of a WebVTT subtitle file. */
export interface Cue {
  start: number;
  end: number;
  text: string;
}

const STAMP = /^(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})$/;

function seconds(stamp: string): number | null {
  const m = STAMP.exec(stamp.trim());
  if (!m) return null;
  return Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4]!.padEnd(3, '0')) / 1000;
}

/** The cues of a WebVTT file, in time order. Notes, styles and broken cues are skipped. */
export function parseVtt(text: string): Cue[] {
  const cues: Cue[] = [];
  for (const chunk of text.replace(/\r\n?/g, '\n').split(/\n{2,}/)) {
    const lines = chunk.split('\n').filter((l) => l.trim() !== '');
    const at = lines.findIndex((l) => l.includes('-->'));
    if (at < 0) continue;
    const [from, rest] = lines[at]!.split('-->');
    const start = seconds(from ?? '');
    const end = seconds((rest ?? '').trim().split(/\s+/)[0] ?? '');
    // Tags like <b> or <v Speaker> are for styling; the transcript wants the words.
    const words = lines.slice(at + 1).join(' ').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
    if (start === null || end === null || end < start || words === '') continue;
    cues.push({ start, end, text: words });
  }
  return cues.sort((a, b) => a.start - b.start);
}

/** The cue being spoken at `time`, or the last one before it during a pause; -1 before the first. */
export function cueAt(cues: Cue[], time: number): number {
  let found = -1;
  for (let i = 0; i < cues.length; i++) {
    if (cues[i]!.start > time) break;
    found = i;
  }
  return found;
}
