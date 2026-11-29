#!/usr/bin/env python3
# Author: Marcos de Castro
# X/Twitter: @oMarcosdeCastro
"""Decide the next step of a PR follow-up loop from `gh pr view N --json FIELDS` output.

No-Node fallback for `repokeel pr next` (packages/lifecycle/src/pr-next.js). Both implementations must pass
packages/repokeel/test/fixtures/pr-next-cases.json; change them together.

FIELDS: author,state,isDraft,mergeable,mergeStateStatus,reviewDecision,statusCheckRollup,commits,reviews,comments

Order: stop (merged/closed) > escalate (a human raised design or security since your last push) >
ask-human (push cap reached on an open problem) > resolve-conflicts > fix-ci > address-comments >
wait (checks pending) > update-branch > ready. "ready" never means "merge": branch rules and
humans merge. The agent never merges.

Exit codes: 0 stop, wait or ready; 1 an action or a human decision is needed; 2 bad input.
"""
import argparse
import json
import re
import sys

FAILED = {"FAILURE", "TIMED_OUT", "CANCELLED", "ACTION_REQUIRED", "STARTUP_FAILURE", "ERROR"}
PENDING = {"PENDING", "QUEUED", "IN_PROGRESS", "WAITING", "REQUESTED", "EXPECTED"}
ESCALATE = re.compile(r"\b(security|vulnerab\w*|secret|credential|auth|authn|authz|authentication|authorization|permission|privacy|design|architect\w*"
                      r"|breaking|api contract|data loss|migration)\b", re.I)
BOT_OK = re.compile(r"approval recommended|no (active |open )?(review )?(issues|findings|comments)|\blgtm\b", re.I)
BOTS = re.compile(r"\[bot\]$|-bot$|-reviewer$|^(github-actions|dependabot|renovate|codecov|copilot\w*|coderabbit\w*"
                  r"|sourcery-ai|gemini-code-assist|claude|codex)$", re.I)


def login(author) -> str:
    return (author or {}).get("login", "") if isinstance(author, dict) else ""


def is_bot(author, body: str = "", extra: frozenset = frozenset()) -> bool:
    """Known bot logins, --bot logins, or a body that opens with an HTML marker (machine-posted report)."""
    if not isinstance(author, dict):
        return False
    return bool(author.get("is_bot") or BOTS.search(login(author)) or login(author) in extra
                or (body or "").lstrip().startswith("<!--"))


def decide(pr: dict, me: str, cap: int, pushes=None, bots=frozenset()) -> dict:
    state = pr.get("state")
    if state in ("MERGED", "CLOSED"):
        return {"action": "stop", "reasons": [f"PR is {state.lower()}"]}
    commits = [c for c in pr.get("commits") or [] if isinstance(c, dict)]
    last_push = max((c.get("committedDate", "") for c in commits), default="")
    events = [(r.get("submittedAt", ""), r.get("author"), r.get("body", ""), r.get("state", ""))
              for r in pr.get("reviews") or [] if isinstance(r, dict)]
    events += [(c.get("createdAt", ""), c.get("author"), c.get("body", ""), "COMMENTED")
               for c in pr.get("comments") or [] if isinstance(c, dict)]
    me = me or login(pr.get("author"))  # default: the PR author; their replies are not reviews
    human = [e for e in events if e[1] and not is_bot(e[1], e[2], bots) and login(e[1]) != me]
    # Bot reviews (not bot comments) still need answers, but never escalate or reset the push clock.
    latest_bot = {}
    for r in pr.get("reviews") or []:
        if isinstance(r, dict) and is_bot(r.get("author"), r.get("body", ""), bots) \
                and r.get("submittedAt", "") > last_push:
            state = "APPROVED" if BOT_OK.search(r.get("body") or "") else r.get("state", "")
            prev = latest_bot.get(login(r.get("author")))
            if prev is None or r.get("submittedAt", "") >= prev[0]:
                latest_bot[login(r.get("author"))] = (r.get("submittedAt", ""), state)
    bot_reviews = list(latest_bot.values())  # each bot's latest verdict only
    last_human = max((e[0] for e in human), default="")
    fresh = [e for e in human if e[0] > last_push]
    # Without a human event there is no evidence of a stalled loop: the caller passes --pushes it counted.
    pushes_since_human = pushes if pushes is not None else (
        sum(1 for c in commits if c.get("committedDate", "") > last_human) if last_human else 0)
    raised = sorted({m.group(0).lower() for e in fresh for m in ESCALATE.finditer(e[2] or "")})
    if raised:
        return {"action": "escalate", "reasons": [f"a reviewer raised {', '.join(raised)}: ask the author, do not patch"]}
    checks = [c for c in pr.get("statusCheckRollup") or [] if isinstance(c, dict)]
    failed = sorted({c.get("name") or c.get("context") or "?" for c in checks
                     if (c.get("conclusion") or c.get("state") or "").upper() in FAILED})
    pending = [c for c in checks if (c.get("status") or c.get("state") or "").upper() in PENDING
               and not (c.get("conclusion") or "")]
    conflict = pr.get("mergeable") == "CONFLICTING" or pr.get("mergeStateStatus") == "DIRTY"
    requested = [e for e in human if e[3] == "CHANGES_REQUESTED"]
    stale_request = pr.get("reviewDecision") == "CHANGES_REQUESTED" and not any(e[0] > last_push for e in requested)
    changes = any(e[3] != "APPROVED" for e in fresh) or any(st != "APPROVED" for _, st in bot_reviews) or (pr.get("reviewDecision") == "CHANGES_REQUESTED"
                                                         and not stale_request)
    todo = ("resolve-conflicts" if conflict else "fix-ci" if failed else "address-comments" if changes else None)
    if todo and pushes_since_human >= cap:
        return {"action": "ask-human", "reasons": [f"{pushes_since_human} pushes since the last human event and "
                                                   f"{todo} is still open (cap {cap})"]}
    if todo == "resolve-conflicts":
        return {"action": todo, "reasons": ["the base branch conflicts with this branch"]}
    if todo == "fix-ci":
        return {"action": todo, "reasons": [f"failing: {', '.join(failed)}"]}
    if todo:
        return {"action": todo, "reasons": [f"{len(fresh)} human and {len(bot_reviews)} bot review event(s) "
                                            f"after the last push" if fresh or bot_reviews else "changes requested"]}
    if pending:
        return {"action": "wait", "reasons": [f"{len(pending)} check(s) still running"]}
    if stale_request:
        return {"action": "wait", "reasons": ["changes were requested before your last push: ask for a re-review"]}
    if pr.get("mergeStateStatus") == "BEHIND":
        return {"action": "update-branch", "reasons": ["the branch is behind its base"]}
    note = ("draft: mark ready only when the user asks" if pr.get("isDraft") else
            "waiting for a required review; branch rules and humans merge"
            if pr.get("reviewDecision") == "REVIEW_REQUIRED" else "branch rules and humans merge")
    return {"action": "ready", "reasons": [note]}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("pr_json", help="file with gh pr view --json output, or - for stdin")
    ap.add_argument("--me", default="", help="login whose events are not reviews (default: the PR author)")
    ap.add_argument("--cap", type=int, default=3, help="pushes since the last human event before asking (default 3)")
    ap.add_argument("--pushes", type=int, help="fix pushes this loop made on the open problem (overrides the count)")
    ap.add_argument("--bot", action="append", default=[], help="extra bot or app login (repeatable)")
    a = ap.parse_args(argv)
    if a.cap < 1 or (a.pushes is not None and a.pushes < 0):
        print("error: --cap must be at least 1 and --pushes at least 0", file=sys.stderr)
        return 2
    try:
        raw = sys.stdin.read() if a.pr_json == "-" else open(a.pr_json, encoding="utf-8").read()
        pr = json.loads(raw)
        if not isinstance(pr, dict) or "state" not in pr:
            raise ValueError("expected a gh pr view --json object with 'state'")
    except (OSError, ValueError) as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 2
    result = decide(pr, a.me, a.cap, a.pushes, frozenset(a.bot))
    print(json.dumps(result))
    return 0 if result["action"] in ("stop", "wait", "ready") else 1


if __name__ == "__main__":
    sys.exit(main())
