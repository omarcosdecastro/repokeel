#!/usr/bin/env node
/**
 * Author: Marcos de Castro
 * X/Twitter: @oMarcosdeCastro
 * License: MIT
 */
import { runSecurityReview } from '../packages/cli/src/commands-security-review.js';
import { reviewCommits } from '../packages/lifecycle/src/security-review.js';

process.exitCode = runSecurityReview(process.argv.slice(2), reviewCommits);
