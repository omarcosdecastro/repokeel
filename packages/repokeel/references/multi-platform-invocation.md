<!--
Author: Marcos de Castro · X/Twitter: @oMarcosdeCastro
License: MIT
-->

# Multi-Platform Invocation Guide for RepoKeel

This guide explains how to invoke and operate RepoKeel across all major AI coding environments.

## 1. Antigravity & Gemini CLI
- **Skill Location**: `~/.gemini/config/skills/repokeel/SKILL.md`
- **Invocation**: Type `/repokeel` or instruct the model: *"Use RepoKeel to audit/scaffold/preflight this repository."*

## 2. Claude Code
- **Skill Location**: `~/.claude/skills/repokeel/SKILL.md` or repo-local `.claude/skills/repokeel/`
- **Invocation**: The model reads `SKILL.md` automatically when repository governance, scaffolding, or audit tasks are requested.

## 3. Codex GUI & CLI
- **Skill Location**: `~/.agents/skills/repokeel/SKILL.md` or `~/.codex/skills/repokeel/SKILL.md`
- **Invocation**: Invocable via model prompt or slash command.

## 4. Cursor
- **Rule Location**: `.cursor/rules/repokeel.mdc` or `.cursorrules`
- **Behavior**: Guides Cursor's agent to run `repokeel audit` and `repokeel preflight` before marking tasks complete.

## 5. OpenCode & Windsurf
- **Skill Location**: `~/.agents/skills/repokeel/SKILL.md` or `.windsurfrules`
- **Behavior**: Uses the standard Agent Skills schema.
