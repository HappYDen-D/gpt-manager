import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import {
  bootstrapCliCodexHome,
  buildCodexShimScript,
  pathContainsDir,
  prependDirToPath,
  removeDirFromPath,
  sanitizeCliConfigToml,
} from '../src/main/cli-bridge';

describe('cli-bridge helpers', () => {
  it('prepends, detects, and removes shim dir from PATH preserving %VARS%', () => {
    const raw = '%LOCALAPPDATA%\\Programs\\App;C:\\Users\\Happy\\AppData\\Roaming\\npm';
    const shim = 'C:\\Users\\Happy\\AppData\\Roaming\\GPT-Manager\\bin';

    expect(pathContainsDir(raw, shim)).toBe(false);

    const added = prependDirToPath(raw, shim);
    expect(added.changed).toBe(true);
    expect(added.nextPath.startsWith(`${shim};`)).toBe(true);
    expect(added.nextPath).toContain('%LOCALAPPDATA%\\Programs\\App');
    expect(pathContainsDir(added.nextPath, shim)).toBe(true);

    // Idempotent second call
    const second = prependDirToPath(added.nextPath, `${shim}\\`);
    expect(second.changed).toBe(false);

    // Moves existing entry to front if it wasn't first
    const moved = prependDirToPath(`${raw};${shim}`, shim);
    expect(moved.changed).toBe(true);
    expect(moved.nextPath.split(';')[0].toLowerCase()).toBe(shim.toLowerCase());

    // Clean removal
    const removed = removeDirFromPath(added.nextPath, shim);
    expect(removed.changed).toBe(true);
    expect(removed.nextPath).toBe(raw);
    expect(pathContainsDir(removed.nextPath, shim)).toBe(false);
  });

  it('strips Codex Desktop computer-use notify hook from copied config.toml', () => {
    const sample = [
      'model = "gpt-6.3-astra"',
      'model_reasoning_effort = "persistent"',
      'notify = [ "C:\\\\Program Files\\\\WindowsApps\\\\OpenAI.Codex_26\\\\codex-computer-use.exe", "turn-ended" ]',
      '[desktop]',
      'toys-confetti-enabled = true',
    ].join('\n');

    const cleaned = sanitizeCliConfigToml(sample);
    expect(cleaned).toContain('model = "gpt-6.3-astra"');
    expect(cleaned).not.toContain('codex-computer-use.exe');
  });

  it('bootstraps cliCodexHome with shared skills/AGENTS.md and non-overwriting config.toml', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gpt-mgr-cli-boot-'));
    try {
      const appHome = path.join(root, 'app-codex');
      const cliHome = path.join(root, 'cli-codex');
      fs.mkdirSync(path.join(appHome, 'skills', 'demo'), { recursive: true });
      fs.writeFileSync(path.join(appHome, 'skills', 'demo', 'SKILL.md'), '# demo', 'utf8');
      fs.writeFileSync(path.join(appHome, 'AGENTS.md'), '# rules', 'utf8');
      fs.writeFileSync(
        path.join(appHome, 'config.toml'),
        'model = "gpt-6.3-astra"\nnotify = ["OpenAI.Codex/codex-computer-use.exe"]\n',
        'utf8'
      );

      bootstrapCliCodexHome(appHome, cliHome);

      expect(fs.existsSync(path.join(cliHome, 'skills', 'demo', 'SKILL.md'))).toBe(true);
      expect(fs.readFileSync(path.join(cliHome, 'AGENTS.md'), 'utf8')).toBe('# rules');
      const cliCfg = fs.readFileSync(path.join(cliHome, 'config.toml'), 'utf8');
      expect(cliCfg).toContain('model = "gpt-6.3-astra"');
      expect(cliCfg).not.toContain('codex-computer-use');

      // Custom CLI config.toml must never be overwritten on subsequent bootstrap
      fs.writeFileSync(path.join(cliHome, 'config.toml'), 'model = "gpt-6.2-sol"\n', 'utf8');
      bootstrapCliCodexHome(appHome, cliHome);
      expect(fs.readFileSync(path.join(cliHome, 'config.toml'), 'utf8')).toBe('model = "gpt-6.2-sol"\n');
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it('codex-shim routes CODEX_HOME only while the named pipe is alive', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gpt-mgr-shim-e2e-'));
    const pipeName =
      process.platform === 'win32'
        ? `\\\\.\\pipe\\gpt-mgr-test-shim-${process.pid}-${Date.now()}`
        : path.join(root, 'bridge.sock');

    let server: net.Server | null = null;
    try {
      const dataDir = path.join(root, 'data');
      const binDir = path.join(dataDir, 'bin');
      const appHome = path.join(root, 'app-home');
      const cliHome = path.join(root, 'cli-home');
      const customHome = path.join(root, 'custom-probe-home');
      fs.mkdirSync(binDir, { recursive: true });
      fs.mkdirSync(appHome, { recursive: true });
      fs.mkdirSync(cliHome, { recursive: true });
      fs.writeFileSync(path.join(cliHome, 'auth.json'), '{"tokens":{"access_token":"cli"}}', 'utf8');

      // Fake codex.js that echoes effective CODEX_HOME and forwarded args
      const fakeCodexJs = path.join(root, 'fake-codex.js');
      fs.writeFileSync(
        fakeCodexJs,
        `console.log(JSON.stringify({ home: process.env.CODEX_HOME || null, args: process.argv.slice(2) }));\n`,
        'utf8'
      );

      const shimPath = path.join(binDir, 'codex-shim.cjs');
      fs.writeFileSync(shimPath, buildCodexShimScript(), 'utf8');
      fs.writeFileSync(
        path.join(dataDir, 'cli-bridge.json'),
        JSON.stringify({
          version: 1,
          enabled: true,
          pipeName,
          cliCodexHome: cliHome,
          appCodexHome: appHome,
          realCodexJs: fakeCodexJs,
          realCodexBin: null,
        }),
        'utf8'
      );

      const runShim = (extraEnv: Record<string, string | undefined>, args: string[] = ['exec', 'hi']) => {
        const env: NodeJS.ProcessEnv = { ...process.env };
        delete env.CODEX_HOME;
        delete env.GPT_MGR_BYPASS_CLI;
        for (const [k, v] of Object.entries(extraEnv)) {
          if (v === undefined) delete env[k];
          else env[k] = v;
        }
        const out = execFileSync(process.execPath, [shimPath, ...args], {
          env,
          encoding: 'utf8',
        }).trim();
        return JSON.parse(out) as { home: string | null; args: string[] };
      };

      // 1. Pipe is DEAD (app closed or deleted) -> falls back to native CODEX_HOME (unset)
      expect(runShim({})).toEqual({ home: null, args: ['exec', 'hi'] });

      // 2. Start live pipe (simulating running GPT Manager)
      server = net.createServer((s) => s.end());
      await new Promise<void>((resolve, reject) => {
        server!.once('error', reject);
        server!.listen(pipeName, () => resolve());
      });

      // Unset CODEX_HOME -> routed to cliHome
      expect(runShim({})).toEqual({ home: cliHome, args: ['exec', 'hi'] });

      // Inherited default appHome (e.g. from Codex Desktop orchestrator shell) -> routed to cliHome
      expect(runShim({ CODEX_HOME: appHome })).toEqual({ home: cliHome, args: ['exec', 'hi'] });

      // Explicit custom CODEX_HOME (e.g. GPT Manager Temp probe) -> preserved untouched
      expect(runShim({ CODEX_HOME: customHome })).toEqual({ home: customHome, args: ['exec', 'hi'] });

      // Explicit bypass flag -> preserved untouched
      expect(runShim({ GPT_MGR_BYPASS_CLI: '1' })).toEqual({ home: null, args: ['exec', 'hi'] });

      // 3. Close pipe (simulating exit / crash / deletion) -> immediately reverts to native
      await new Promise<void>((resolve) => server!.close(() => resolve()));
      server = null;

      expect(runShim({})).toEqual({ home: null, args: ['exec', 'hi'] });
    } finally {
      if (server) {
        await new Promise<void>((resolve) => server!.close(() => resolve()));
      }
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});
