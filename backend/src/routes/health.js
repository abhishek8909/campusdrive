const express = require('express');
const { execSync } = require('child_process');
const SYSTEM_PARAMS = require('../config/systemParams');

const router = express.Router();

function resolveCommitSha() {
  const envCommit =
    process.env.RENDER_GIT_COMMIT ||
    process.env.VERCEL_GIT_COMMIT_SHA ||
    process.env.COMMIT_SHA;
  if (envCommit && envCommit !== 'local') {
    return envCommit.slice(0, 7);
  }
  try {
    return execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim();
  } catch {
    return 'dev0000';
  }
}

const COMMIT_SHA = resolveCommitSha();

/**
 * GET /health — Mandatory hackathon health check endpoint
 * Returns: { "roll_no": "...", "problem": 3, "commit": "a1b2c3d" }
 */
router.get('/health', (req, res) => {
  res.json({
    roll_no: process.env.ROLL_NO || 'YOUR_UNIVERSITY_ROLL_NO',
    problem: SYSTEM_PARAMS.PROBLEM_NUMBER,
    commit: COMMIT_SHA,
  });
});

module.exports = router;
