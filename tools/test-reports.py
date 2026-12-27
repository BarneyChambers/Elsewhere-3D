"""Validate the game files in a Node JUnit report or refresh scheduling weights."""
import argparse
from collections import defaultdict
import json
from pathlib import Path
from statistics import median
import xml.etree.ElementTree as ET


def read_report(path):
    times = defaultdict(float)
    for case in ET.parse(path).iter("testcase"):
        if any(case.find(tag) is not None for tag in ("failure", "error", "skipped")):
            raise ValueError(f"{path}: incomplete test {case.get('name')}")
        name = case.attrib["file"].replace("\\", "/").split("/")[-1]
        prefix = "Elsewhere/tests/" if name.endswith(".test.js") else "tests/"
        times[prefix + name] += float(case.attrib["time"])
    if not times:
        raise ValueError(f"{path}: empty test report")
    return times


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--expect", type=Path, help="one path per line from test-shards.mjs")
    mode.add_argument("--weights", type=Path, help="write median timings from complete game and atlas reports")
    parser.add_argument("reports", nargs="+", type=Path)
    args = parser.parse_args()
    samples = defaultdict(list)
    for path in args.reports:
        for file, seconds in read_report(path).items():
            samples[file].append(seconds)
    if args.expect:
        expected = sorted(args.expect.read_text(encoding="utf-8").splitlines())
        actual = sorted(file for file, runs in samples.items() for _ in runs)
        if expected != actual:
            raise ValueError(f"JUnit files differ from plan: missing {set(expected) - set(actual)}, "
                             f"unexpected {set(actual) - set(expected)}, or duplicate reports")
    else:
        # A fresh or very short test always gets the scheduler's default cost.
        weights = {file: round(median(runs)) for file, runs in sorted(samples.items())
                   if median(runs) >= 2.5 and Path(file).is_file()}
        args.weights.write_text(json.dumps(weights, indent=2) + "\n", encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
