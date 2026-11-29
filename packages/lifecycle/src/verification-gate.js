/**
 * Verification Gate & Pre-Push Comprehension Invariant
 * Adapted from the author's verification-gate hook (MIT, 2026-11-05)
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 */

import path from 'node:path';

export const CODE_EXTENSIONS = Object.freeze([
  '.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx',
  '.py', '.go', '.rs', '.java', '.kt', '.swift',
  '.rb', '.php', '.c', '.h', '.cc', '.cpp', '.hpp',
  '.cs', '.scala', '.lua', '.sh', '.zsh', '.bash',
  '.vue', '.svelte', '.astro', '.sql', '.dart', '.ex', '.exs'
]);

export const EDIT_TOOL_NAMES = Object.freeze([
  'Edit',
  'Write',
  'MultiEdit',
  'NotebookEdit',
  'edit_file',
  'write_file'
]);

export const COMMAND_TOOL_NAMES = Object.freeze([
  'Bash',
  'run_command',
  'exec_command',
  'terminal'
]);

export const ZERO_SHA = '0'.repeat(40);

/**
 * Checks if a file path is a code file based on extension.
 * @param {string} filePath 
 * @returns {boolean}
 */
export function isCodeFile(filePath) {
  if (!filePath || typeof filePath !== 'string') return false;
  const ext = path.extname(filePath).toLowerCase();
  return CODE_EXTENSIONS.includes(ext);
}

/**
 * Evaluates whether an agent stop/turn termination should be blocked.
 * If code was edited after the last command was executed in the current turn,
 * the hook blocks the stop once to enforce running tests or explicitly stating why.
 * A second stop with stopHookActive=true always passes to prevent loops.
 * 
 * @param {object} options
 * @param {Array<{ type: string, name?: string, input?: any }>} options.transcriptEntries
 * @param {boolean} [options.stopHookActive=false]
 * @returns {{ decision: 'block' | 'allow', reason?: string, editedFile?: string }}
 */
export function evaluateStopVerificationGate({ transcriptEntries = [], stopHookActive = false }) {
  if (stopHookActive) {
    return { decision: 'allow' };
  }

  let lastEditedCodeFile = null;
  let commandRanAfterEdit = false;

  for (const entry of transcriptEntries) {
    if (!entry || typeof entry !== 'object') continue;

    const toolName = entry.name || '';
    if (EDIT_TOOL_NAMES.includes(toolName)) {
      const targetPath = entry.input?.file_path || entry.input?.Path || entry.input?.path || entry.input?.notebook_path || '';
      if (isCodeFile(targetPath)) {
        lastEditedCodeFile = targetPath;
        commandRanAfterEdit = false;
      }
    } else if (COMMAND_TOOL_NAMES.includes(toolName)) {
      commandRanAfterEdit = true;
    }
  }

  if (lastEditedCodeFile && !commandRanAfterEdit) {
    return {
      decision: 'block',
      editedFile: lastEditedCodeFile,
      reason: `verification-gate: you edited ${lastEditedCodeFile} after your last command run. Run the applicable check for the change, or say in your reply that it was not run and why. A green check proves one property: say which. (This fires once per stop.)`
    };
  }

  return { decision: 'allow' };
}

/**
 * Evaluates whether a git push is permitted under the comprehension gate.
 * 
 * @param {object} options
 * @param {boolean} options.gateEnabled Whether verify.comprehensionGate is enabled
 * @param {string} options.headSha Current HEAD commit SHA
 * @param {string} [options.passedSha=''] The SHA recorded in comprehension-gate-passed
 * @param {(sha: string, ancestor: string) => boolean} [options.isAncestorFn] Optional ancestor checking function
 * @returns {{ allowed: boolean, refusal?: string }}
 */
export function evaluatePushComprehensionGate({
  gateEnabled,
  headSha,
  passedSha = '',
  isAncestorFn = () => false
}) {
  if (!gateEnabled) {
    return { allowed: true };
  }

  if (!headSha || headSha === ZERO_SHA) {
    return { allowed: true };
  }

  const cleanHead = headSha.trim();
  const cleanPassed = (passedSha || '').trim();

  if (cleanPassed && (cleanHead === cleanPassed || isAncestorFn(cleanHead, cleanPassed))) {
    return { allowed: true };
  }

  return {
    allowed: false,
    refusal: `verification-gate: repository requires a comprehension quiz before push, and commit ${cleanHead.slice(0, 12)} has no recorded pass. Have an agent quiz the maintainer on the change (answers hidden). After passing, run 'repokeel gate pass' from an interactive terminal.`
  };
}

/**
 * Generates the POSIX shell pre-push hook script with local hook chaining.
 * 
 * @param {object} [options={}]
 * @param {string} [options.scriptCommand='node packages/cli/bin/repokeel.js gate check']
 * @returns {string} Executable pre-push hook script
 */
export function generatePrePushScript({ scriptCommand = 'repokeel gate check' } = {}) {
  return `#!/bin/sh
# RepoKeel Pre-Push Verification Gate Dispatcher
# 1. Enforces comprehension gate on push
# 2. Chains repository local pre-push hook

input=$(cat)

if command -v node >/dev/null 2>&1; then
  printf '%s\\n' "$input" | ${scriptCommand} || exit $?
fi

common_dir=$(git rev-parse --git-common-dir 2>/dev/null) || exit 0
local_hook="$common_dir/hooks/pre-push"

if [ -x "$local_hook" ] && ! [ "$local_hook" -ef "$0" ]; then
  printf '%s\\n' "$input" | "$local_hook" "$@"
  exit $?
fi

exit 0
`;
}
