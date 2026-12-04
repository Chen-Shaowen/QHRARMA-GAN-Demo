#!/usr/bin/env python3
"""Discover demo assets from directory entries without opening media files.

Run from anywhere. By default the root is the directory above ``scripts``.
The generated script can be loaded with an ordinary HTML ``script`` element,
including when index.html is opened directly from disk.
"""

from __future__ import annotations

import argparse
from collections import Counter
from decimal import Decimal
import json
import math
from pathlib import Path
import re
import sys
from typing import Callable


MODELS = frozenset({"real", "complex", "original"})
SYNTHESES = frozenset({"qhm", "frequency_domain_impulse", "time_varying_arma"})
EXCLUDED_DIRS = frozenset({"scripts", "tests", "outputs", "dist", "_site", "work", "node_modules", "__pycache__"})
PITCH_NAME = re.compile(r"^x(\d+(?:[p.]\d+)?)$", re.IGNORECASE)


def natural_key(name: str) -> tuple:
    """Sort sample2 before sample10, with a deterministic case tie-breaker."""
    parts = tuple((0, int(part)) if part.isdigit() else (1, part.casefold())
                  for part in re.split(r"(\d+)", name))
    return parts, name


def entries(directory: Path) -> list[Path]:
    return sorted((item for item in directory.iterdir() if not item.is_symlink()),
                  key=lambda item: natural_key(item.name))


def is_visible_directory(item: Path) -> bool:
    return (not item.name.startswith(".") and item.name.casefold() not in EXCLUDED_DIRS
            and not item.is_symlink() and item.is_dir())


def pitch_info(name: str) -> tuple[float, dict] | None:
    match = PITCH_NAME.fullmatch(name)
    if not match:
        return None
    decimal_value = Decimal(match.group(1).lower().replace("p", "."))
    value = float(decimal_value)
    if not math.isfinite(value) or value <= 0:
        return None
    power = math.log2(value)
    nearest_half = round(power * 2) / 2
    if abs(power - nearest_half) < 1e-6:
        power = nearest_half
    exponent = f"{power:.6f}".rstrip("0").rstrip(".")
    if exponent == "-0":
        exponent = "0"
    value_text = format(decimal_value, "f")
    if "." in value_text:
        value_text = value_text.rstrip("0").rstrip(".")
    label = "Original pitch" if power == 0 else "Lower pitch" if power < 0 else "Higher pitch"
    return value, {"id": name, "exponent": exponent, "value": value_text, "label": label}


def scan_assets(root: Path, warn: Callable[[str], None] | None = None) -> dict:
    """Return a deterministic manifest, using directory names and stat only."""
    root = Path(root).resolve()
    if not root.is_dir():
        raise ValueError(f"Asset root is not a directory: {root}")
    if warn is None:
        warn = lambda message: print(f"Warning: {message}", file=sys.stderr)
    root_entries = entries(root)

    svg_files = [item for item in root_entries if item.is_file() and item.suffix.casefold() == ".svg"]
    stems = Counter(item.stem for item in svg_files)
    waveforms = []
    used_ids: set[str] = set()
    for item in svg_files:
        base_id = item.stem if stems[item.stem] == 1 else item.name
        identifier = base_id
        suffix = 2
        while identifier in used_ids:
            identifier = f"{base_id}__{suffix}"
            suffix += 1
        used_ids.add(identifier)
        waveforms.append({"id": identifier, "file": item.relative_to(root).as_posix()})

    speeches = []
    all_pitches: dict[str, tuple[float, dict]] = {}
    for speech_dir in (item for item in root_entries if is_visible_directory(item)):
        speech_entries = entries(speech_dir)
        samples: dict[tuple[str, str, str], dict] = {}
        ambiguous: set[tuple[str, str, str]] = set()
        speech_pitches: dict[str, tuple[float, dict]] = {}
        for pitch_dir in (item for item in speech_entries if is_visible_directory(item)):
            info = pitch_info(pitch_dir.name)
            if info is None:
                continue
            for model_dir in (item for item in entries(pitch_dir) if is_visible_directory(item)):
                model = model_dir.name.casefold()
                if model not in MODELS:
                    continue
                for audio_file in entries(model_dir):
                    if not audio_file.is_file() or audio_file.suffix.casefold() != ".wav":
                        continue
                    synthesis = audio_file.stem.casefold()
                    if synthesis not in SYNTHESES:
                        continue
                    key = (pitch_dir.name, model, synthesis)
                    if key in ambiguous:
                        continue
                    if key in samples:
                        warn(f"Ambiguous recording for {speech_dir.name}/{pitch_dir.name}/{model}/{synthesis}; omitted.")
                        del samples[key]
                        ambiguous.add(key)
                        continue
                    samples[key] = {"pitch": pitch_dir.name, "model": model,
                                    "synthesis": synthesis, "file": audio_file.relative_to(root).as_posix()}
                    speech_pitches[pitch_dir.name] = info
        if not samples:
            continue

        ground_truths = [item for item in speech_entries
                         if item.is_file() and item.suffix.casefold() == ".wav"]
        selected_gt = None
        if len(ground_truths) == 1:
            selected_gt = ground_truths[0]
        elif ground_truths:
            explicitly_named = [item for item in ground_truths
                                if item.stem.casefold() in {"gt", "ground_truth"}]
            if len(explicitly_named) == 1:
                selected_gt = explicitly_named[0]
            else:
                warn(f"Multiple ground truth WAV files in {speech_dir.name}; use a unique GT.wav or ground_truth.wav. Reference omitted.")
        else:
            warn(f"No root-level ground truth WAV in {speech_dir.name}; reference omitted.")

        ordered_samples = sorted(samples.values(), key=lambda item: (
            speech_pitches[item["pitch"]][0], natural_key(item["pitch"]),
            natural_key(item["model"]), natural_key(item["synthesis"]), natural_key(item["file"])))
        used_pitches = {item["pitch"] for item in ordered_samples}
        all_pitches.update({key: value for key, value in speech_pitches.items() if key in used_pitches})
        speeches.append({"id": speech_dir.name,
                         "groundTruth": selected_gt.relative_to(root).as_posix() if selected_gt else None,
                         "samples": ordered_samples})

    pitches = [info for _, info in sorted(all_pitches.values(), key=lambda item: (item[0], natural_key(item[1]["id"])))]
    return {"schemaVersion": 1, "waveforms": waveforms, "speeches": speeches, "pitches": pitches}


def write_manifest(manifest: dict, destination: Path) -> None:
    destination = Path(destination)
    destination.parent.mkdir(parents=True, exist_ok=True)
    data = json.dumps(manifest, ensure_ascii=True, indent=2)
    destination.write_text("/* Generated from filenames only. Do not maintain sample lists here. */\n"
                           "globalThis.DEMO_MANIFEST = " + data + ";\n", encoding="utf-8", newline="\n")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parents[1],
                        help="Website/material root (default: parent of scripts).")
    parser.add_argument("--output", type=Path, help="Output JS path (default: ROOT/assets-manifest.js).")
    args = parser.parse_args()
    try:
        manifest = scan_assets(args.root)
        destination = args.output or args.root / "assets-manifest.js"
        write_manifest(manifest, destination)
    except (OSError, ValueError) as error:
        parser.exit(1, f"Asset scan failed: {error}\n")
    count = sum(len(item["samples"]) for item in manifest["speeches"])
    print(f"Discovered {len(manifest['waveforms'])} SVGs, {len(manifest['speeches'])} speech folders, "
          f"{len(manifest['pitches'])} pitch scales, and {count} synthesized recordings.")
    print(f"Manifest written: {destination}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
