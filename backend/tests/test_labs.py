import subprocess
import sys
from pathlib import Path

import pytest

LABS = Path(__file__).parents[2] / "labs"
RUNS = [[lab.name] for lab in sorted(LABS.glob("d*.py"))] + [["d4_blind.py", "1"], ["d4_blind.py", "1", "data"]]


@pytest.mark.parametrize("args", RUNS, ids=" ".join)
def test_lab_runs(args):
    run = subprocess.run([sys.executable, LABS / args[0], *args[1:]], capture_output=True, text=True, timeout=90)
    assert run.returncode == 0, run.stderr[-1500:]
    assert run.stdout.strip()
