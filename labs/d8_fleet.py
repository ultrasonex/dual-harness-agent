"""Domain 8 lab: three agents, one repository. No API key, no cost.

    uv run python ../labs/d8_fleet.py

It works in a temporary Git repository. The “agents” are scripted edits, so that the clash is the same every time.

Tasks
1. Agents A and B both pass their tests. Before running, explain why main breaks after both merge.
2. Change the split so that A and B cannot clash. What has to be merged first?
3. In `guard`, allow a test to be deleted. What would you tell the person who reviews it?
4. Copy labs/templates/managed-settings.json and adapt it to your team. Which line would people argue about?
"""

import fnmatch
import subprocess
import sys
import tempfile
from collections import Counter
from pathlib import Path

FEES = "def fee(refunds):\n    return max(0, refunds - 100) * 0.15\n"
TEST = "from fees import fee\nassert fee(130) == 4.5\nprint('ok')\n"


# skill: parallel
def fleet() -> None:
    with tempfile.TemporaryDirectory() as root:
        main = Path(root) / "main"
        main.mkdir()

        def git(*args: str, cwd: Path = main) -> None:
            subprocess.run(
                ["git", "-c", "user.name=lab", "-c", "user.email=lab@example.com", *args],
                cwd=cwd,
                check=True,
                capture_output=True,
            )

        def passes(folder: Path) -> bool:
            return all(
                subprocess.run([sys.executable, "-B", t.name], cwd=folder, capture_output=True).returncode == 0
                for t in folder.glob("test_*.py")
            )

        git("init", "-b", "main")
        (main / "fees.py").write_text(FEES)
        (main / "test_fees.py").write_text(TEST)
        git("add", "."), git("commit", "-m", "start")
        edits = {
            "a-rename": {
                "fees.py": FEES.replace("fee(", "refund_fee("),
                "test_fees.py": TEST.replace("fee(", "refund_fee(").replace("import fee", "import refund_fee"),
            },
            "b-report": {
                "report.py": "from fees import fee\ntotal = fee(130)\n",
                "test_report.py": "import report\nassert report.total == 4.5\n",
            },
            "c-docs": {"README.md": "Refunds are free up to 100 a month.\n"},
        }
        for name, files in edits.items():
            tree = Path(root) / name
            git("worktree", "add", "-b", name, str(tree))
            for file, text in files.items():
                (tree / file).write_text(text)
            git("add", ".", cwd=tree), git("commit", "-m", name, cwd=tree)
            print(f"  {name:9} alone: {'pass' if passes(tree) else 'FAIL'}")
        print("  Merge queue: test each branch together with main")
        for name in edits:
            git("merge", "--no-edit", name)
            ok = passes(main)
            print(f"  main + {name:9} {'pass, merged' if ok else 'FAIL, sent back to its agent. Git saw no conflict'}")
            if not ok:
                git("reset", "--hard", "HEAD~1")
        assert passes(main), "main must stay green"


# skill: review
def shadow_mode() -> None:
    """Made-up verdicts for 300 pull requests: (severity of the real problem, did the AI reviewer flag it?)"""
    seen = Counter(
        {
            ("none", False): 262,
            ("none", True): 8,
            ("minor", True): 7,
            ("minor", False): 3,
            ("serious", True): 11,
            ("serious", False): 9,
        }
    )
    right = seen["none", False] + seen["minor", True] + seen["serious", True]
    serious = seen["serious", True] + seen["serious", False]
    flagged = sum(n for (_, flag), n in seen.items() if flag)
    print(f"  Agrees with people on {right / seen.total():.0%} of pull requests")
    print(
        f"  Finds {seen['serious', True] / serious:.0%} of the serious problems, and {1 - seen['none', True] / flagged:.0%} of its comments are real"
    )
    print("  Decision: useful as a first reader, not as an approver")


# skill: unattended
def guard(before: set[str], after: set[str], green: bool) -> str:
    """The goal “all tests pass” can be met by deleting tests. State what must not change, and check it."""
    if removed := before - after:
        return f"rejected: removed {sorted(removed)}"
    return "accepted" if green else "not done"


def unattended(limit: int = 3) -> None:
    tests = {"test_fees", "test_report", "test_window"}
    print(f"  Attempt that deletes the failing test: {guard(tests, tests - {'test_window'}, True)}")
    for attempt in range(1, limit + 1):
        print(f"  Attempt {attempt}: {guard(tests, tests, False)}")
    print(f"  After {limit} attempts: stop and page a person, with the diff, the log and what was tried")


# skill: orgconfig
def decide(action: str, rules: dict[str, list[str]]) -> str:
    """Claude Code's order: deny, then ask, then allow. The first match wins, however specific the others are."""
    for verdict in ("deny", "ask", "allow"):
        if any(fnmatch.fnmatch(action, pattern) for pattern in rules[verdict]):
            return verdict
    return "ask"


def orgconfig() -> None:
    managed = {"deny": ["Read(*.env)", "Bash(curl *)"], "ask": ["Bash(git push*)"], "allow": []}
    project = {"deny": [], "ask": [], "allow": ["Read(app/.env)", "Bash(uv run pytest*)", "Bash(git push origin main)"]}
    merged = {verdict: managed[verdict] + project[verdict] for verdict in managed}
    for action in ("Read(app/.env)", "Bash(uv run pytest -q)", "Bash(git push origin main)"):
        print(f"  {action:28} {decide(action, merged)}")


if __name__ == "__main__":
    print("Parallel agents: worktrees and a merge queue")
    fleet()
    print("AI review in shadow mode")
    shadow_mode()
    print("Unattended work: guard the goal, limit the attempts")
    unattended()
    print("Organisation settings: managed deny beats project allow (simplified matcher)")
    orgconfig()
