"""Smoke-test the Pugmode frontend module under real Node ESM import.

The module is intentionally DOM-safe at import time so we can pin its basic
contract without spinning up a browser: the pref key stays stable and the
default inline SVG keeps the animation hook classes the UI expects.
"""

import json
import shutil
import subprocess
import textwrap
from pathlib import Path

import pytest

_REPO = Path(__file__).resolve().parent.parent
_HAS_NODE = shutil.which("node") is not None


@pytest.fixture(scope="module")
def node_available():
    if not _HAS_NODE:
        pytest.skip("node binary not on PATH")


def _run_node(script: str) -> dict:
    res = subprocess.run(
        ["node", "--input-type=module", "-e", script],
        cwd=_REPO,
        capture_output=True,
        timeout=15,
        text=True,
    )
    if res.returncode != 0:
        raise AssertionError(f"node failed:\n{res.stderr}")
    lines = [ln for ln in res.stdout.splitlines() if ln.strip()]
    if not lines:
        raise AssertionError("node produced no stdout")
    return json.loads(lines[-1])


def test_pugmode_exports_svg_contract(node_available):
    script = textwrap.dedent(
        """
        const mod = await import('./static/js/pugmode.js');
        const svg = mod.buildPugSvg();
        const party = mod.buildPugSvg('party');
        console.log(JSON.stringify({
          prefKey: mod.default.PUGMODE_PREF_KEY,
          avatarPrefKey: mod.default.PUGMODE_AVATAR_PREF_KEY,
          eventName: mod.default.PUGMODE_EVENT,
          presetCount: Object.keys(mod.default.PUGMODE_AVATAR_PRESETS || {}).length,
          classicLabel: mod.default.PUGMODE_AVATAR_PRESETS?.classic?.label,
          hasSvg: typeof svg === 'string' && svg.trim().startsWith('<svg'),
          hasTailClass: svg.includes('pugmode-tail'),
          hasEyesClass: svg.includes('pugmode-eyes'),
          hasHeadClass: svg.includes('pugmode-head-wrap'),
          partyHasAccessory: party.includes('pugmode-mask') && party.includes('pugmode-head'),
        }));
        """
    )
    out = _run_node(script)
    assert out == {
        "prefKey": "pugmode_enabled",
        "avatarPrefKey": "pugmode_avatar",
        "eventName": "odysseus:pugmode:bounce",
        "presetCount": 4,
        "classicLabel": "Classic",
        "hasSvg": True,
        "hasTailClass": True,
        "hasEyesClass": True,
        "hasHeadClass": True,
        "partyHasAccessory": True,
    }
