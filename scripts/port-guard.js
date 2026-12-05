#!/usr/bin/env node
// Port guard: prevents launching a duplicate Next.js dev server on port 3009.
// Exits with code 1 if port 3009 is already in use, otherwise starts `next dev`.
const { execSync } = require('child_process');
const { spawn } = require('child_process');

const PORT = 3009;

function isPortInUse() {
  try {
    const output = execSync(`netstat -ano | findstr ":${PORT} " | findstr "LISTENING"`, { encoding: 'utf8', windowsHide: true });
    return output.trim().length > 0;
  } catch {
    return false;
  }
}

if (isPortInUse()) {
  console.error(`[port-guard] Port ${PORT} is already in use.`);
  console.error('[port-guard] Another Next.js dev server may be running. Stop it before starting a new one.');
  process.exit(1);
}

const dev = spawn('npx', ['next', 'dev', '-p', String(PORT)], {
  stdio: 'inherit',
  shell: true,
});

dev.on('close', (code) => {
  process.exit(code || 0);
});

dev.on('error', (err) => {
  console.error('[port-guard] Failed to start dev server:', err.message);
  process.exit(1);
});
