#!/usr/bin/env python3
"""Build the Pages artifact from discovered assets. No external dependencies."""
from __future__ import annotations
import argparse
from pathlib import Path, PurePosixPath
import shutil
import tempfile
from scan_assets import scan_assets, write_manifest

PAGE_FILES = ('index.html', 'styles.css', 'demo-data.js', 'app.js')

def build_site(root: Path) -> Path:
    root = root.resolve()
    output = root / '_site'
    if output.is_symlink() or (output.exists() and not output.is_dir()):
        raise ValueError('The generated _site output must be a regular directory.')
    manifest = scan_assets(root)
    media = [item['file'] for item in manifest['waveforms']]
    for speech in manifest['speeches']:
        if speech['groundTruth']:
            media.append(speech['groundTruth'])
        media.extend(item['file'] for item in speech['samples'])
    with tempfile.TemporaryDirectory(prefix='.pages-build-', dir=root) as temporary:
        stage = Path(temporary)
        for relative in [*PAGE_FILES, *media]:
            parts = PurePosixPath(relative)
            source = root.joinpath(*parts.parts)
            if parts.is_absolute() or '..' in parts.parts or source.is_symlink():
                raise ValueError(f'Invalid asset path: {relative}')
            source.resolve().relative_to(root)
            target = stage.joinpath(*parts.parts)
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(source, target)
        write_manifest(manifest, stage / 'assets-manifest.js')
        (stage / '.nojekyll').touch()
        # Only replace this builder's fixed output directory inside the root.
        if output.exists():
            if output.resolve() != root / '_site':
                raise ValueError('Unexpected build output location.')
            shutil.rmtree(output)
        stage.rename(output)
        # TemporaryDirectory cleanup tolerates its path having been renamed.
    print(f'Built {len(manifest["waveforms"])} figures, {len(manifest["speeches"])} speech samples; {len(media)} media files.')
    return output

def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root', type=Path, default=Path(__file__).resolve().parents[1])
    args = parser.parse_args()
    print(build_site(args.root))

if __name__ == '__main__':
    main()
