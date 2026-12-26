import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createArena } from '../server/http.mjs';

// Instrumented builds never overwrite dist. Tests use an isolated database
// and a loopback address chosen by the OS, including on concurrent CI runs.
export async function startFixture() {
  const temp = mkdtempSync(join(tmpdir(), 'fc-browser-'));
  const siteDir = join(temp, 'web');
  let server;
  async function close() {
    if (server?.listening) await new Promise((ok) => server.close(ok));
    rmSync(temp, { recursive: true, force: true });
  }
  try {
    execFileSync(process.execPath, ['build.mjs', '--qa-site'], {
      stdio: 'inherit',
      env: { ...process.env, OUT_DIR: siteDir }
    });
    server = createArena({ siteDir, dataDir: join(temp, 'state') });
    await new Promise((ok, fail) => server.once('error', fail).listen(0, '127.0.0.1', ok));
    return { url: 'http://127.0.0.1:' + server.address().port, close };
  } catch (error) {
    await close();
    throw error;
  }
}
