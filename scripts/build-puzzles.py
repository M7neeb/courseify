"""Builds src/assets/puzzles/puzzles.json from the Lichess puzzle database (CC0).

The database is a zstd-compressed CSV of several million puzzles stored in random order, so the
start of the file is already a fair sample. Download a slice of it and point this script at it:

    curl -r 0-12582911 -o part.csv.zst https://database.lichess.org/lichess_db_puzzle.csv.zst
    python scripts/build-puzzles.py part.csv.zst

Needs the `zstandard` package. The cut-off end of the slice is ignored.
"""

import csv
import io
import json
import sys
from collections import defaultdict

import zstandard

# The themes the app can filter by. Anything else is dropped to keep the file small.
THEMES = ['mateIn1', 'mateIn2', 'mateIn3', 'fork', 'pin', 'skewer', 'discoveredAttack', 'hangingPiece',
          'sacrifice', 'backRankMate', 'promotion', 'endgame', 'middlegame', 'opening', 'short', 'long']
LOW, HIGH, STEP = 400, 2600, 100
PER_BUCKET = 185


def rows(path):
    with open(path, 'rb') as fh:
        reader = zstandard.ZstdDecompressor().stream_reader(fh)
        text = io.TextIOWrapper(reader, encoding='utf-8', errors='replace', newline='')
        try:
            yield from csv.reader(text)
        except (zstandard.ZstdError, csv.Error, EOFError):
            return


def main(path, out):
    buckets = defaultdict(list)
    for row in rows(path):
        if len(row) < 8 or row[0] == 'PuzzleId':
            continue
        pid, fen, moves, rating, deviation, popularity, plays, themes = row[:8]
        try:
            rating, deviation, popularity, plays = int(rating), int(deviation), int(popularity), int(plays)
        except ValueError:
            continue
        uci = moves.split()
        # Well-tested puzzles only, at most four moves for the player.
        if deviation > 90 or popularity < 85 or plays < 300 or len(uci) < 2 or len(uci) > 8:
            continue
        if not LOW <= rating < HIGH:
            continue
        bucket = (rating - LOW) // STEP
        if len(buckets[bucket]) >= PER_BUCKET:
            continue
        kept = [THEMES.index(t) for t in themes.split() if t in THEMES]
        buckets[bucket].append([pid, fen, ' '.join(uci), rating, kept])
    puzzles = sorted((p for b in buckets.values() for p in b), key=lambda p: p[0])
    with open(out, 'w', encoding='utf-8') as fh:
        json.dump({'themes': THEMES, 'puzzles': puzzles}, fh, separators=(',', ':'))
    counts = {LOW + b * STEP: len(v) for b, v in sorted(buckets.items())}
    print(len(puzzles), 'puzzles', counts)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else 'src/assets/puzzles/puzzles.json')
