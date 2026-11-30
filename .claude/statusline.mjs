/**
 * Cross-platform Claude Code statusLine script (Node.js).
 * Reads Claude Code's stdin JSON payload and prints a compact status bar:
 * [Model] project (branch) | ctx% | $cost | duration | 5h-limit% (when present)
 */
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

let raw = '';
try {
  raw = fs.readFileSync(0, 'utf8');
} catch {
  raw = '';
}

let data = {};
try {
  data = raw ? JSON.parse(raw) : {};
} catch {
  data = {};
}

const model = data?.model?.display_name || data?.model?.id || 'Claude';
const cwd = data?.workspace?.current_dir || process.cwd();
const project = path.basename(cwd) || 'project';

let branch = '';
try {
  const b = execSync('git branch --show-current', {
    cwd,
    stdio: ['ignore', 'pipe', 'ignore'],
    timeout: 800,
  })
    .toString('utf8')
    .trim();
  if (b) branch = ` (${b})`;
} catch {
  branch = '';
}

const parts = [`[${model}] ${project}${branch}`];

const ctxPct = data?.context_window?.used_percentage;
if (typeof ctxPct === 'number') {
  parts.push(`ctx ${Math.round(ctxPct)}%`);
}

const costUsd = data?.cost?.total_cost_usd;
if (typeof costUsd === 'number') {
  parts.push(`$${costUsd.toFixed(2)}`);
}

const durationMs = data?.cost?.total_duration_ms;
if (typeof durationMs === 'number') {
  const mins = Math.floor(durationMs / 60000);
  const secs = Math.floor((durationMs % 60000) / 1000);
  parts.push(`${mins}m${secs}s`);
}

const fiveHourPct = data?.rate_limits?.five_hour?.used_percentage;
if (typeof fiveHourPct === 'number') {
  parts.push(`5h ${Math.round(fiveHourPct)}%`);
}

const sevenDayPct = data?.rate_limits?.seven_day?.used_percentage;
if (typeof sevenDayPct === 'number') {
  parts.push(`7d ${Math.round(sevenDayPct)}%`);
}

process.stdout.write(parts.join(' | ') + '\n');
