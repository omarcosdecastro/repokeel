#!/usr/bin/env python3
# Author: Marcos de Castro
# X/Twitter: @oMarcosdeCastro
"""Decide the next step of a PR follow-up loop from a GitHub CLI snapshot.

FIELDS: author,state,isDraft,mergeable,mergeStateStatus,reviewDecision,statusCheckRollup,commits,reviews,comments

The adjacent pr-next-policy.json is also used by the RepoKeel CLI. The result is
advice. Exit 0 means stop, wait or ready, 1 means action needed, and 2 means bad input.
"""
import argparse
from datetime import datetime
import json
import os
from pathlib import Path
import re
import stat
import sys

with Path(__file__).resolve().with_name("pr-next-policy.json").open(encoding="utf-8") as source:
    POLICY = json.load(source)

MAX_INPUT_BYTES = 2 * 1024 * 1024
MAX_SAFE_INTEGER = 2**53 - 1
MISSING = object()
FAILED = {"FAILURE", "TIMED_OUT", "CANCELLED", "ACTION_REQUIRED", "STARTUP_FAILURE"}
CHECK_RUNNING = {"QUEUED", "IN_PROGRESS", "WAITING", "PENDING", "REQUESTED"}
CHECK_PASSED = {"SUCCESS", "NEUTRAL", "SKIPPED"}
SUBMITTED_REVIEWS = ("APPROVED", "CHANGES_REQUESTED", "COMMENTED", "DISMISSED")
UTC_TIMESTAMP = re.compile(r"(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.(\d{1,9}))?Z", re.A)
ESCALATE = re.compile(r"\b(security|vulnerab\w*|secret|credential|auth|authn|authz|authentication|authorization|permission|privacy|design|architect\w*"
                      r"|breaking|api contract|data loss|migration)\b", re.I | re.A)
BOT_OK = re.compile(r"approval recommended|no (active |open )?(review )?(issues|findings|comments)|\blgtm\b", re.I | re.A)
BOTS = re.compile(r"\[bot\]$|-bot$|-reviewer$|^(github-actions|dependabot|renovate|codecov|copilot\w*|coderabbit\w*"
                  r"|sourcery-ai|gemini-code-assist|claude|codex)$", re.I | re.A)


def match_rule(facts):
    domains = POLICY["domains"]
    keys = domains if facts.get("state") == "open" else ("state",)
    if not all(any(type(facts.get(key)) is type(value) and facts[key] == value for value in domains[key])
               for key in keys):
        raise ValueError("PR next policy received an invalid normalized fact")
    for rule in POLICY["rules"]:
        if all(type(facts.get(key)) is type(value) and facts[key] == value
               for key, value in rule["when"].items()):
            return rule
    raise ValueError("PR next policy has no rule for the normalized facts")


def login(author) -> str:
    if isinstance(author, dict) and isinstance(author.get("login"), str):
        return author["login"]
    return ""


def valid_author(author) -> bool:
    return bool(login(author).strip()) and isinstance(author.get("is_bot", False), bool)


def is_bot(author, _body: str = "", extra: frozenset = frozenset()) -> bool:
    if not isinstance(author, dict):
        return False
    name = login(author)
    if name in extra:
        return True
    flag = author.get("is_bot")
    return flag if isinstance(flag, bool) else bool(BOTS.search(name))


def timestamp(value):
    match = UTC_TIMESTAMP.fullmatch(value) if isinstance(value, str) else None
    if match is None:
        return ""
    seconds, fraction = match.groups()
    try:
        datetime.fromisoformat(seconds)
    except ValueError:
        return ""
    return seconds + "." + (fraction or "").ljust(9, "0")


def read_feedback(rows, is_review):
    # gh can export an empty review or comment collection as null.
    if rows is None:
        return True, []
    if not isinstance(rows, list):
        return False, []
    events = []
    complete = True
    for row in rows:
        if not isinstance(row, dict):
            complete = False
            continue
        state = row.get("state") if is_review else "COMMENTED"
        if state == "PENDING":
            continue
        when = timestamp(row.get("submittedAt" if is_review else "createdAt"))
        author, body = row.get("author"), row.get("body")
        if not when or not valid_author(author) or not isinstance(body, str) or state not in SUBMITTED_REVIEWS:
            complete = False
            continue
        events.append((when, author, body, state))
    return complete, events


def upper(value):
    return value.upper() if isinstance(value, str) else ""


def check_state(check):
    if not isinstance(check, dict):
        return "unknown"
    kind = check.get("__typename", "StatusContext" if "state" in check else "CheckRun")
    if kind == "StatusContext" and "status" not in check and "conclusion" not in check:
        state = upper(check.get("state"))
        if state in ("ERROR", "FAILURE"):
            return "failed"
        if state in ("EXPECTED", "PENDING"):
            return "pending"
        return "clear" if state == "SUCCESS" else "unknown"
    if kind == "CheckRun" and "state" not in check:
        status = upper(check.get("status"))
        if status in CHECK_RUNNING:
            return "pending"
        if status != "COMPLETED":
            return "unknown"
        conclusion = upper(check.get("conclusion"))
        if conclusion in FAILED:
            return "failed"
        if conclusion in CHECK_PASSED:
            return "clear"
    return "unknown"


def read_checks(rollup):
    if not isinstance(rollup, list):
        return "unknown", [], 0
    failed = set()
    pending = 0
    unknown = False
    for check in rollup:
        state = check_state(check)
        if state == "failed":
            names = (check.get("name"), check.get("context"))
            failed.add(next((name for name in names if isinstance(name, str) and name.strip()), "?"))
        if state == "pending":
            pending += 1
        if state == "unknown":
            unknown = True
    checks = "pending" if pending else "unknown" if unknown else "clear"
    # Use the same ordering as JavaScript for check names outside the BMP.
    return checks, sorted(failed, key=lambda name: name.encode("utf-16-be", "surrogatepass")), pending


def merge_state(pr):
    status = pr.get("mergeStateStatus")
    draft = pr.get("isDraft") is True
    if status == "BLOCKED":
        return "blocked"
    if status == "UNSTABLE":
        return "unstable"
    if pr.get("mergeable") != "MERGEABLE":
        return "unknown"
    if status == "BEHIND":
        return "behind"
    if status == "DRAFT":
        return "draft" if draft else "unknown"
    if status in ("CLEAN", "HAS_HOOKS"):
        return "draft" if draft else "clear"
    return "unknown"


def review_state(decision):
    if decision == "CHANGES_REQUESTED":
        return "changes-requested"
    if decision == "REVIEW_REQUIRED":
        return "required"
    return "clear" if decision in ("", None, "APPROVED") else "unknown"


def decide(pr: dict, me: str, cap: int, pushes=None, bots=frozenset()) -> dict:
    state = pr.get("state") if isinstance(pr, dict) else None
    if state != "OPEN":
        terminal = state in ("MERGED", "CLOSED")
        rule = match_rule({"state": "terminal" if terminal else "unknown"})
        reason = f"PR is {state.lower()}" if terminal else rule["reason"]
        return {"action": rule["action"], "reasons": [reason], "ruleId": rule["id"]}

    entries = pr.get("commits")
    commits = ([timestamp(c.get("committedDate")) if isinstance(c, dict) else "" for c in entries]
               if isinstance(entries, list) else [])
    last_push = max(commits) if commits and all(commits) else ""
    reviews_complete, reviews = read_feedback(pr.get("reviews", MISSING), True)
    comments_complete, comments = read_feedback(pr.get("comments", MISSING), False)
    author = pr.get("author")
    me = me.strip() or (login(author) if valid_author(author) else "")
    human = [e for e in reviews + comments if me and login(e[1]) != me and not is_bot(e[1], e[2], bots)]
    fresh = [e for e in human if last_push and e[0] > last_push]
    last_human = max((e[0] for e in human), default="")
    if pushes is None:
        pushes = sum(when > last_human for when in commits) if last_human and last_push else 0
    raised = {m.group(0).lower() for e in fresh for m in ESCALATE.finditer(e[2])}

    # Only the latest post-push review counts per bot.
    latest_bot = {}
    for when, author, body, state in reviews:
        if not last_push or when <= last_push or not is_bot(author, body, bots):
            continue
        name = login(author)
        previous = latest_bot.get(name)
        if previous is None or when >= previous[0]:
            verdict = "APPROVED" if state == "COMMENTED" and BOT_OK.search(body) else state
            latest_bot[name] = (when, verdict)
    checks, failed, pending = read_checks(pr.get("statusCheckRollup"))
    facts = {
        "state": "open",
        "escalation": bool(raised),
        "atCap": pushes >= cap,
        "conflict": pr.get("mergeable") == "CONFLICTING" or pr.get("mergeStateStatus") == "DIRTY",
        "failedChecks": bool(failed),
        "feedback": any(e[3] != "APPROVED" for e in fresh) or any(s != "APPROVED" for _, s in latest_bot.values()),
        "checks": checks,
        "review": review_state(pr.get("reviewDecision", MISSING)),
        "snapshotComplete": (bool(me and last_push and reviews_complete and comments_complete)
                             and isinstance(pr.get("isDraft"), bool)
                             and all(field in pr for field in ("mergeable", "mergeStateStatus", "reviewDecision", "statusCheckRollup"))),
        "merge": merge_state(pr),
    }
    rule = match_rule(facts)
    action = rule["action"]
    reason = rule.get("reason")
    if reason is None:
        if action == "escalate":
            reason = f"a reviewer raised {', '.join(sorted(raised))}. Ask the author before patching."
        elif action == "ask-human":
            problem = match_rule({**facts, "atCap": False})["action"]
            reason = f"{pushes} pushes since the last human event and {problem} is still open (cap {cap})"
        elif action == "fix-ci":
            reason = f"failing checks include {', '.join(failed)}"
        elif action == "address-comments":
            reason = f"{len(fresh)} human and {len(latest_bot)} bot review event(s) after the last push"
        elif action == "wait":
            reason = f"{pending} check(s) still running"
        else:
            raise ValueError(f"PR next policy is missing a reason for {rule['id']}")
    reasons = [reason]
    if rule.get("guidance"):
        reasons.append(rule["guidance"])
    return {"action": action, "reasons": reasons, "ruleId": rule["id"]}


def read_file(name):
    info = os.stat(name)
    if not stat.S_ISREG(info.st_mode):
        raise ValueError("expected a regular file")
    if info.st_size > MAX_INPUT_BYTES:
        raise ValueError(f"file exceeds {MAX_INPUT_BYTES} bytes")
    # A path replaced by a pipe between stat and open must not block the command.
    flags = os.O_RDONLY | getattr(os, "O_NONBLOCK", 0) | getattr(os, "O_BINARY", 0)
    with os.fdopen(os.open(name, flags), "rb") as stream:
        opened = os.fstat(stream.fileno())
        if not stat.S_ISREG(opened.st_mode) or not os.path.samestat(info, opened):
            raise ValueError("file changed before reading")
        return stream.read(MAX_INPUT_BYTES + 1)


def reject_non_json(value):
    raise ValueError(f"{value} is not a valid JSON number")


def count_option(raw):
    if re.fullmatch(r"[0-9]+", raw):
        value = int(raw.lstrip("0") or "0")
        if value <= MAX_SAFE_INTEGER:
            return value
    raise argparse.ArgumentTypeError("expected a nonnegative safe integer")


def nonblank_option(raw):
    if not raw.strip():
        raise argparse.ArgumentTypeError("expected a non-blank value")
    return raw


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("pr_json", help="file with gh pr view --json output (max 2 MiB), or - for stdin")
    ap.add_argument("--me", type=nonblank_option, help="login whose events are not reviews (default: the PR author)")
    ap.add_argument("--cap", type=count_option, default=3, help="pushes since the last human event before asking (default 3)")
    ap.add_argument("--pushes", type=count_option, help="fix pushes this loop made on the open problem (overrides the count)")
    ap.add_argument("--bot", type=nonblank_option, action="append", default=[], help="extra bot or app login (repeatable)")
    args = ap.parse_args(argv)
    if args.cap < 1 or (args.pushes is not None and args.pushes < 0):
        print("error: --cap must be at least 1 and --pushes at least 0", file=sys.stderr)
        return 2
    try:
        raw = sys.stdin.buffer.read(MAX_INPUT_BYTES + 1) if args.pr_json == "-" else read_file(args.pr_json)
        if len(raw) > MAX_INPUT_BYTES:
            raise ValueError(f"input exceeds {MAX_INPUT_BYTES} bytes")
        pr = json.loads(raw.decode("utf-8"), parse_constant=reject_non_json)
        if not isinstance(pr, dict) or "state" not in pr:
            raise ValueError("expected a gh pr view --json object with 'state'")
    except (OSError, ValueError, RecursionError) as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 2
    result = decide(pr, args.me or "", args.cap, args.pushes, frozenset(args.bot))
    print(json.dumps(result))
    return 0 if result["action"] in ("stop", "wait", "ready") else 1


if __name__ == "__main__":
    sys.exit(main())
