"""Command line entry point.

    python -m pipeline download [hazard ...] [--force]
    python -m pipeline process  [hazard ...]
    python -m pipeline all      [hazard ...] [--force]
    python -m pipeline list

With no hazard names, every source is handled (wildfires last, as it is the largest).
"""
from __future__ import annotations

import argparse
import sys
import time
import traceback

from .config import END_YEAR, PROCESSED, RAW, START_YEAR
from .sources import SOURCES


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m pipeline", description=__doc__,
                                     formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("command", choices=["download", "process", "all", "list"])
    parser.add_argument("hazards", nargs="*", metavar="hazard",
                        help=f"any of: {', '.join(SOURCES)} (default: all)")
    parser.add_argument("--force", action="store_true", help="download again even if files exist")
    parser.add_argument("--debug", action="store_true", help="print full error tracebacks")
    args = parser.parse_args(argv)

    if args.command == "list":
        for name, mod in SOURCES.items():
            print(f"{name:12} {mod.SOURCE}")
        return 0

    unknown = [h for h in args.hazards if h not in SOURCES]
    if unknown:
        parser.error(f"unknown hazard(s): {', '.join(unknown)}. Choose from: {', '.join(SOURCES)}")
    names = args.hazards or list(SOURCES)
    steps = ["download", "process"] if args.command == "all" else [args.command]

    print(f"Window {START_YEAR}-{END_YEAR}. Raw files: {RAW}  Output: {PROCESSED}")
    failures = []
    for name in names:
        mod = SOURCES[name]
        for step in steps:
            print(f"\n[{name}] {step}")
            started = time.time()
            try:
                if step == "download":
                    mod.download_raw(force=args.force)
                else:
                    entry = mod.process()
                    extra = f", {entry['coverage']['first']} to {entry['coverage']['last']}"
                    print(f"  -> {entry['rows']:,} rows{extra}: {', '.join(entry['files'][:3])}"
                          + (" ..." if len(entry["files"]) > 3 else ""))
                print(f"  done in {time.time() - started:.0f}s")
            except KeyboardInterrupt:
                print("\nInterrupted. Run the same command again to continue; finished files are kept.")
                return 130
            except Exception as e:  # keep going with the other sources
                print(f"  FAILED: {e}")
                if args.debug:
                    traceback.print_exc()
                failures.append(f"{name} {step}: {e}")
                break  # don't process a source whose download failed

    if failures:
        print("\nSome steps failed:")
        for f in failures:
            print(f"  - {f}")
        return 1
    print("\nAll done.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
