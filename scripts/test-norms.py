"""Works out the comparison tables in src/core/tests/norms.ts.

Download these two files from openpsychometrics.org/_rawdata/ into one folder first:
  IPIP-FFM-data-8Nov2018.zip   (Big Five)
  RIASEC_data12Dec2018.zip     (career interests)

Run: python3 -I scripts/test-norms.py <folder>
"""
import csv
import io
import sys
import zipfile

TRAITS = [
    ("extraversion", "EXT", {2, 4, 6, 8, 10}),
    ("agreeableness", "AGR", {1, 3, 5, 7}),
    ("conscientiousness", "CSN", {2, 4, 6, 8}),
    ("stability", "EST", {1, 3, 5, 6, 7, 8, 9, 10}),
    ("openness", "OPN", {2, 4, 6}),
]
AREAS = [("practical", "R"), ("research", "I"), ("creative", "A"), ("social", "S"), ("business", "E"), ("office", "C")]


def rows(path, name):
    archive = zipfile.ZipFile(path)
    member = next(n for n in archive.namelist() if n.endswith("/" + name))
    reader = csv.reader(io.TextIOWrapper(archive.open(member), encoding="utf-8", errors="replace"), delimiter="\t")
    head = next(reader)
    return {h: i for i, h in enumerate(head)}, reader


def show(name, counts, lowest, people):
    below, out = 0, []
    for total in range(lowest, len(counts)):
        out.append(round(100 * (below + counts[total] / 2) / people))
        below += counts[total]
    print(f"  {name}: {out},")


def big_five(folder):
    col, reader = rows(f"{folder}/IPIP-FFM-data-8Nov2018.zip", "data-final.csv")
    counts, people = [[0] * 51 for _ in TRAITS], 0
    for row in reader:
        # One record per address, every statement answered, not nearly the same answer throughout.
        try:
            if row[col["IPC"]] != "1":
                continue
            answers = [[int(row[col[f"{key}{i}"]]) for i in range(1, 11)] for _, key, _ in TRAITS]
        except (ValueError, IndexError):
            continue
        flat = [a for scale in answers for a in scale]
        if min(flat) < 1 or max(flat) > 5 or max(flat.count(v) for v in range(1, 6)) >= 45:
            continue
        people += 1
        for k, (_, _, reverse) in enumerate(TRAITS):
            counts[k][sum(6 - a if i in reverse else a for i, a in enumerate(answers[k], 1))] += 1
    print("Big Five:", people, "people")
    for k, (name, _, _) in enumerate(TRAITS):
        show(name, counts[k], 10, people)


def interests(folder):
    col, reader = rows(f"{folder}/RIASEC_data12Dec2018.zip", "data.csv")
    counts, people = [[0] * 41 for _ in AREAS], 0
    for row in reader:
        try:
            answers = [[int(row[col[f"{key}{i}"]]) for i in range(1, 9)] for _, key in AREAS]
            age = int(row[col["age"]])
        except (ValueError, IndexError):
            continue
        flat = [a for scale in answers for a in scale]
        if min(flat) < 1 or max(flat) > 5 or len(set(flat)) == 1 or not 16 <= age <= 99 or row[col["uniqueNetworkLocation"]] != "1":
            continue
        people += 1
        for k, scale in enumerate(answers):
            counts[k][sum(scale)] += 1
    print("Interests:", people, "people")
    for k, (name, _) in enumerate(AREAS):
        show(name, counts[k], 8, people)


if __name__ == "__main__":
    big_five(sys.argv[1])
    interests(sys.argv[1])
