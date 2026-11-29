# RepoKeel GitHub Automation & Bridge Architecture

Author: Marcos de Castro  
X/Twitter: @oMarcosdeCastro

> **License**: MIT  
> **Purpose**: Safely automate GitHub repository creation, metadata synchronization, and remote release workflows.

---

## 1. Authentication Priority & Architecture

RepoKeel uses a multi-tier authentication detector:

1. **GitHub CLI (`gh`)**:
   - Primary and safest mechanism on developer workstations.
   - Detects active session via `gh auth status`.
   - Utilizes browser-based OAuth with secure keychain token storage.
2. **Environment Tokens (`GH_TOKEN` / `GITHUB_TOKEN`)**:
   - Fallback for headless environments and CI/CD pipelines.
   - Zero credentials written to disk.
3. **Local Git Credential Helper**:
   - Used for underlying git transports (`git push`).

---

## 2. Inviolable Safety Rule

> [!IMPORTANT]
> **No Unapproved Commits or Pushes**:
> RepoKeel and its agent skills will **never** perform a `git commit` or `git push` without explicit user confirmation.

---

## 3. CLI Commands

```bash
# Check GitHub CLI and token authentication status
repokeel github status

# Install RepoKeel skill across Claude, Codex, Antigravity, and OpenCode
repokeel skill install
```
