// Starts the backend for the E2E tests with a fresh, seeded database (server/e2e.db).
// The real serpent.db is not touched. The AI runs in mock mode.
import { execFileSync, spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const serverDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../server');
const dbFile = path.join(serverDir, 'e2e.db');
const env = { ...process.env, DB_FILE: dbFile, PORT: '3001', AI_MODE: 'mock' };

rmSync(dbFile, { force: true });
execFileSync(process.execPath, ['src/seed.js'], { cwd: serverDir, env, stdio: 'inherit' });

const server = spawn(process.execPath, ['src/index.js'], { cwd: serverDir, env, stdio: 'inherit' });
const stop = () => server.kill();
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
server.on('exit', (code) => process.exit(code ?? 0));
