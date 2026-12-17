import { execFile } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import type { CliBridgeStatus } from '../shared/types';

export const CLI_BRIDGE_PIPE_NAME = '\\\\.\\pipe\\gpt-manager-cli-split';

export interface CliBridgeConfigFile {
  version: number;
  enabled: boolean;
  pipeName: string;
  cliCodexHome: string;
  appCodexHome: string;
  realCodexJs: string | null;
  realCodexBin: string | null;
}

export function normalizeWinPath(p: string): string {
  return path.resolve(p).replace(/[\\/]+$/, '').toLowerCase();
}

export function pathContainsDir(pathEnv: string, targetDir: string): boolean {
  const normTarget = normalizeWinPath(targetDir);
  return pathEnv
    .split(';')
    .map((part) => part.trim())
    .filter(Boolean)
    .some((part) => {
      try {
        return normalizeWinPath(part) === normTarget;
      } catch {
        return part.replace(/[\\/]+$/, '').toLowerCase() === normTarget;
      }
    });
}

export function prependDirToPath(
  pathEnv: string,
  targetDir: string
): { nextPath: string; changed: boolean } {
  const cleanTarget = targetDir.trim().replace(/[\\/]+$/, '');
  const normTarget = normalizeWinPath(cleanTarget);
  const parts = pathEnv
    .split(';')
    .map((p) => p.trim())
    .filter(Boolean);

  if (parts.length > 0) {
    try {
      if (normalizeWinPath(parts[0]) === normTarget) {
        return { nextPath: parts.join(';'), changed: false };
      }
    } catch {
      // fall through
    }
  }

  const filtered = parts.filter((part) => {
    try {
      return normalizeWinPath(part) !== normTarget;
    } catch {
      return part.replace(/[\\/]+$/, '').toLowerCase() !== normTarget;
    }
  });

  return {
    nextPath: [cleanTarget, ...filtered].join(';'),
    changed: true,
  };
}

export function removeDirFromPath(
  pathEnv: string,
  targetDir: string
): { nextPath: string; changed: boolean } {
  const normTarget = normalizeWinPath(targetDir);
  const parts = pathEnv
    .split(';')
    .map((p) => p.trim())
    .filter(Boolean);

  const filtered = parts.filter((part) => {
    try {
      return normalizeWinPath(part) !== normTarget;
    } catch {
      return part.replace(/[\\/]+$/, '').toLowerCase() !== normTarget;
    }
  });

  return {
    nextPath: filtered.join(';'),
    changed: filtered.length !== parts.length,
  };
}

/**
 * Убирает из копируемого для CLI config.toml десктопный notify-хук OpenAI.Codex,
 * чтобы фоновые CLI-исполнители не дёргали desktop computer-use уведомления.
 */
export function sanitizeCliConfigToml(rawToml: string): string {
  const lines = rawToml.split(/\r?\n/);
  const filtered = lines.filter((line) => {
    const trimmed = line.trim();
    if (/^notify\s*=/.test(trimmed) && /codex-computer-use|OpenAI\.Codex/i.test(trimmed)) {
      return false;
    }
    return true;
  });
  return filtered.join('\n');
}

/**
 * Инициализирует отдельную папку CLI CODEX_HOME (по умолчанию ~/.codex-cli):
 * - связывает общие ресурсы (skills, rules, plugins, vendor_imports) через junction без прав админа;
 * - связывает AGENTS.md через hardlink (или копию);
 * - при первом запуске создаёт независимый config.toml из основного (без desktop notify).
 * auth.json и БД состояния (state_5.sqlite, app-server-daemon) остаются полностью изолированными.
 */
export function bootstrapCliCodexHome(appCodexHome: string, cliCodexHome: string): void {
  fs.mkdirSync(cliCodexHome, { recursive: true });
  if (!fs.existsSync(appCodexHome)) return;

  if (normalizeWinPath(appCodexHome) === normalizeWinPath(cliCodexHome)) {
    return;
  }

  const sharedDirs = ['skills', 'rules', 'plugins', 'vendor_imports'];
  for (const name of sharedDirs) {
    const src = path.join(appCodexHome, name);
    const dst = path.join(cliCodexHome, name);
    if (!fs.existsSync(src) || fs.existsSync(dst)) continue;
    try {
      if (fs.statSync(src).isDirectory()) {
        fs.symlinkSync(src, dst, process.platform === 'win32' ? 'junction' : 'dir');
      }
    } catch {
      // Non-fatal: user may have custom perms or non-NTFS volume
    }
  }

  const agentsSrc = path.join(appCodexHome, 'AGENTS.md');
  const agentsDst = path.join(cliCodexHome, 'AGENTS.md');
  if (fs.existsSync(agentsSrc) && !fs.existsSync(agentsDst)) {
    try {
      fs.linkSync(agentsSrc, agentsDst);
    } catch {
      try {
        fs.copyFileSync(agentsSrc, agentsDst);
      } catch {
        // Non-fatal
      }
    }
  }

  const cfgSrc = path.join(appCodexHome, 'config.toml');
  const cfgDst = path.join(cliCodexHome, 'config.toml');
  if (fs.existsSync(cfgSrc) && !fs.existsSync(cfgDst)) {
    try {
      const raw = fs.readFileSync(cfgSrc, 'utf8');
      fs.writeFileSync(cfgDst, sanitizeCliConfigToml(raw), 'utf8');
    } catch {
      // Non-fatal
    }
  }
}

/**
 * Находит реальный codex (npm codex.js и/или бинарник в PATH), гарантированно игнорируя нашу shim-папку.
 */
export function discoverRealCodexTarget(shimBinDir: string): {
  realCodexJs: string | null;
  realCodexBin: string | null;
} {
  const normShim = normalizeWinPath(shimBinDir);

  // 1. Самый частый случай на Windows: глобальный npm (%APPDATA%\npm\node_modules\@openai\codex\bin\codex.js)
  const npmPrefixCandidates = [
    process.env.APPDATA ? path.join(process.env.APPDATA, 'npm') : '',
  ].filter(Boolean);

  const pathEntries = (process.env.PATH || process.env.Path || '')
    .split(path.delimiter)
    .map((p) => p.trim())
    .filter(Boolean);

  const dirsToScan = [...new Set([...pathEntries, ...npmPrefixCandidates])];

  let foundBin: string | null = null;

  for (const dir of dirsToScan) {
    try {
      if (normalizeWinPath(dir) === normShim) continue;
    } catch {
      continue;
    }

    const npmJs = path.join(dir, 'node_modules', '@openai', 'codex', 'bin', 'codex.js');
    if (fs.existsSync(npmJs)) {
      const binCandidate = path.join(dir, process.platform === 'win32' ? 'codex.cmd' : 'codex');
      return {
        realCodexJs: npmJs,
        realCodexBin: fs.existsSync(binCandidate) ? binCandidate : null,
      };
    }

    if (!foundBin) {
      const candidates =
        process.platform === 'win32'
          ? ['codex.exe', 'codex.cmd', 'codex.bat']
          : ['codex'];
      for (const file of candidates) {
        const full = path.join(dir, file);
        if (fs.existsSync(full)) {
          foundBin = full;
          break;
        }
      }
    }
  }

  return {
    realCodexJs: null,
    realCodexBin: foundBin,
  };
}

/**
 * Генерирует компактный self-disabling Node-shim.
 * Если GPT Manager закрыт, убит или удалён — kernel Named Pipe исчезает мгновенно,
 * и shim без задержки запускает нативный codex с дефолтным ~/.codex.
 */
export function buildCodexShimScript(): string {
  return `'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const SHIM_DIR = __dirname;
const CONFIG_PATH = path.join(SHIM_DIR, '..', 'cli-bridge.json');

function normPath(p) {
  try {
    return path.resolve(p).replace(/[\\\\/]+$/, '').toLowerCase();
  } catch {
    return String(p || '').replace(/[\\\\/]+$/, '').toLowerCase();
  }
}

function readConfig() {
  try {
    if (!fs.existsSync(CONFIG_PATH)) return null;
    return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
  } catch {
    return null;
  }
}

function isPipeAlive(pipeName) {
  if (!pipeName) return false;
  try {
    fs.statSync(pipeName);
    return true;
  } catch {
    return false;
  }
}

function findRealCodex(cfg) {
  const normShim = normPath(SHIM_DIR);

  if (cfg && cfg.realCodexJs && fs.existsSync(cfg.realCodexJs)) {
    return { kind: 'node', target: cfg.realCodexJs };
  }

  const dirs = [];
  if (process.env.APPDATA) {
    dirs.push(path.join(process.env.APPDATA, 'npm'));
  }
  const envPath = process.env.PATH || process.env.Path || '';
  for (const entry of envPath.split(path.delimiter)) {
    const trimmed = entry.trim();
    if (trimmed) dirs.push(trimmed);
  }

  let fallbackBin = null;
  if (cfg && cfg.realCodexBin && fs.existsSync(cfg.realCodexBin) && normPath(path.dirname(cfg.realCodexBin)) !== normShim) {
    fallbackBin = cfg.realCodexBin;
  }

  for (const dir of dirs) {
    if (normPath(dir) === normShim) continue;
    const npmJs = path.join(dir, 'node_modules', '@openai', 'codex', 'bin', 'codex.js');
    if (fs.existsSync(npmJs)) {
      return { kind: 'node', target: npmJs };
    }
    if (!fallbackBin) {
      const names = process.platform === 'win32' ? ['codex.exe', 'codex.cmd', 'codex.bat'] : ['codex'];
      for (const name of names) {
        const candidate = path.join(dir, name);
        if (fs.existsSync(candidate)) {
          fallbackBin = candidate;
          break;
        }
      }
    }
  }

  if (fallbackBin) {
    return { kind: 'bin', target: fallbackBin };
  }
  return null;
}

function buildTargetEnv(cfg) {
  const env = { ...process.env };
  if (!cfg || !cfg.enabled) return env;
  if (env.GPT_MGR_BYPASS_CLI === '1') return env;
  if (!isPipeAlive(cfg.pipeName)) return env;
  if (!cfg.cliCodexHome) return env;

  const cliAuth = path.join(cfg.cliCodexHome, 'auth.json');
  if (!fs.existsSync(cliAuth)) return env;

  const currentHome = (env.CODEX_HOME || '').trim();
  const isUnset = !currentHome;
  const isDefaultAppHome =
    Boolean(currentHome) &&
    Boolean(cfg.appCodexHome) &&
    normPath(currentHome) === normPath(cfg.appCodexHome);

  if (isUnset || isDefaultAppHome) {
    env.CODEX_HOME = cfg.cliCodexHome;
  }

  return env;
}

const cfg = readConfig();
const resolved = findRealCodex(cfg);
if (!resolved) {
  process.stderr.write('[GPT Manager CLI Bridge] Не найден реальный Codex CLI (npm i -g @openai/codex)\\n');
  process.exit(127);
}

const env = buildTargetEnv(cfg);
const args = process.argv.slice(2);

let child;
if (resolved.kind === 'node') {
  child = spawn(process.execPath, [resolved.target, ...args], {
    stdio: 'inherit',
    env,
  });
} else if (process.platform === 'win32' && /\\.(cmd|bat)$/i.test(resolved.target)) {
  child = spawn(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', resolved.target, ...args], {
    stdio: 'inherit',
    env,
  });
} else {
  child = spawn(resolved.target, args, {
    stdio: 'inherit',
    env,
  });
}

process.on('SIGINT', () => {
  // Let child handle interactive Ctrl+C cleanly
});

child.on('error', (err) => {
  process.stderr.write('[GPT Manager CLI Bridge] Ошибка запуска codex: ' + err.message + '\\n');
  process.exit(1);
});

child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code == null ? 0 : code);
});
`;
}

function runPowerShell(script: string, timeoutMs = 10000): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script],
      { windowsHide: true, timeout: timeoutMs, maxBuffer: 1024 * 1024 },
      (err, stdout, stderr) => {
        if (err) {
          reject(new Error(stderr?.trim() || err.message));
          return;
        }
        resolve(stdout.trim());
      }
    );
  });
}

async function readWindowsUserPathRaw(): Promise<string> {
  if (process.platform !== 'win32') return '';
  const script = `
    $key = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey('Environment', $false)
    if ($key) {
      $val = $key.GetValue('Path', '', [Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames)
      $key.Close()
      if ($val) { [Console]::Out.Write($val) }
    }
  `;
  return runPowerShell(script);
}

async function writeWindowsUserPathRaw(nextPath: string): Promise<void> {
  if (process.platform !== 'win32') return;
  const b64 = Buffer.from(nextPath, 'utf8').toString('base64');
  const script = `
    $nextPath = [System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String('${b64}'))
    $key = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey('Environment', $true)
    if (-not $key) {
      $key = [Microsoft.Win32.Registry]::CurrentUser.CreateSubKey('Environment')
    }
    $key.SetValue('Path', $nextPath, [Microsoft.Win32.RegistryValueKind]::ExpandString)
    $key.Close()
    $sig = '[DllImport("user32.dll", SetLastError=true, CharSet=CharSet.Auto)] public static extern IntPtr SendMessageTimeout(IntPtr hWnd, uint Msg, UIntPtr wParam, string lParam, uint fuFlags, uint uTimeout, out UIntPtr lpdwResult);'
    $t = Add-Type -MemberDefinition $sig -Name 'EnvBroadcast' -Namespace 'GptMgrWin32' -PassThru
    $res = [UIntPtr]::Zero
    $null = $t::SendMessageTimeout([IntPtr]0xffff, 0x001A, [UIntPtr]::Zero, 'Environment', 2, 3000, [ref]$res)
  `;
  await runPowerShell(script);
}

export class CliBridgeController {
  private readonly dataDir: string;
  private readonly binDir: string;
  private readonly configPath: string;
  private pipeServer: net.Server | null = null;
  private pipeActive = false;
  private inUserPathCache = false;
  private realCodexFoundCache = false;
  private lastError: string | null = null;
  private enabled = false;
  private cliCodexHome = '';
  private appCodexHome = '';

  constructor(dataDir: string) {
    this.dataDir = dataDir;
    this.binDir = path.join(dataDir, 'bin');
    this.configPath = path.join(dataDir, 'cli-bridge.json');
  }

  getBinDir(): string {
    return this.binDir;
  }

  getStatus(): CliBridgeStatus {
    const shimJs = path.join(this.binDir, 'codex-shim.cjs');
    const shimCmd = path.join(this.binDir, 'codex.cmd');
    const shimInstalled =
      fs.existsSync(shimJs) && (process.platform !== 'win32' || fs.existsSync(shimCmd));

    return {
      enabled: this.enabled,
      pipeActive: this.pipeActive,
      shimInstalled,
      inUserPath: this.inUserPathCache,
      cliCodexHome: this.cliCodexHome,
      shimBinDir: this.binDir,
      realCodexFound: this.realCodexFoundCache,
      lastError: this.lastError,
    };
  }

  private async startPipe(): Promise<void> {
    if (this.pipeServer && this.pipeActive) return;
    await this.stopPipe();

    await new Promise<void>((resolve, reject) => {
      const srv = net.createServer((socket) => {
        socket.end();
      });

      const onError = (err: Error) => {
        this.pipeServer = null;
        this.pipeActive = false;
        reject(err);
      };

      srv.once('error', onError);
      srv.listen(CLI_BRIDGE_PIPE_NAME, () => {
        srv.removeListener('error', onError);
        srv.on('error', () => {
          // ignore runtime socket errors
        });
        this.pipeServer = srv;
        this.pipeActive = true;
        resolve();
      });
    });
  }

  async stopPipe(): Promise<void> {
    const srv = this.pipeServer;
    this.pipeServer = null;
    this.pipeActive = false;
    if (!srv) return;
    await new Promise<void>((resolve) => {
      try {
        srv.close(() => resolve());
      } catch {
        resolve();
      }
    });
  }

  private writeShimFiles(appCodexHome: string, cliCodexHome: string, enabled: boolean): void {
    fs.mkdirSync(this.binDir, { recursive: true });
    const discovered = discoverRealCodexTarget(this.binDir);
    this.realCodexFoundCache = Boolean(discovered.realCodexJs || discovered.realCodexBin);

    const cfg: CliBridgeConfigFile = {
      version: 1,
      enabled,
      pipeName: CLI_BRIDGE_PIPE_NAME,
      cliCodexHome,
      appCodexHome,
      realCodexJs: discovered.realCodexJs,
      realCodexBin: discovered.realCodexBin,
    };

    const tmpCfg = `${this.configPath}.tmp`;
    fs.writeFileSync(tmpCfg, JSON.stringify(cfg, null, 2), 'utf8');
    fs.renameSync(tmpCfg, this.configPath);

    fs.writeFileSync(path.join(this.binDir, 'codex-shim.cjs'), buildCodexShimScript(), 'utf8');

    const cmdContent = `@ECHO off\r\nSETLOCAL\r\nnode "%~dp0codex-shim.cjs" %*\r\nEXIT /B %ERRORLEVEL%\r\n`;
    fs.writeFileSync(path.join(this.binDir, 'codex.cmd'), cmdContent, 'utf8');

    const ps1Content = `#!/usr/bin/env pwsh\r\n& node (Join-Path $PSScriptRoot "codex-shim.cjs") @args\r\nexit $LASTEXITCODE\r\n`;
    fs.writeFileSync(path.join(this.binDir, 'codex.ps1'), ps1Content, 'utf8');

    const shContent = `#!/bin/sh\nbasedir=$(dirname "$0")\nexec node "$basedir/codex-shim.cjs" "$@"\n`;
    fs.writeFileSync(path.join(this.binDir, 'codex'), shContent, 'utf8');
  }

  private cleanupShimFiles(): void {
    try {
      fs.rmSync(this.binDir, { recursive: true, force: true });
    } catch {
      // ignore locked file
    }
    try {
      if (fs.existsSync(this.configPath)) {
        fs.unlinkSync(this.configPath);
      }
    } catch {
      // ignore
    }
  }

  async syncState(opts: {
    enabled: boolean;
    appCodexHome: string;
    cliCodexHome: string;
  }): Promise<CliBridgeStatus> {
    this.enabled = opts.enabled;
    this.appCodexHome = opts.appCodexHome;
    this.cliCodexHome = opts.cliCodexHome;
    this.lastError = null;

    if (!opts.enabled) {
      await this.stopPipe();
      this.cleanupShimFiles();
      if (process.platform === 'win32') {
        try {
          const curPath = await readWindowsUserPathRaw();
          const { nextPath, changed } = removeDirFromPath(curPath, this.binDir);
          if (changed) {
            await writeWindowsUserPathRaw(nextPath);
          }
          this.inUserPathCache = false;
        } catch (err) {
          this.lastError = err instanceof Error ? err.message : String(err);
        }
      }
      return this.getStatus();
    }

    try {
      bootstrapCliCodexHome(opts.appCodexHome, opts.cliCodexHome);
      this.writeShimFiles(opts.appCodexHome, opts.cliCodexHome, true);
      await this.startPipe();

      if (process.platform === 'win32') {
        const curPath = await readWindowsUserPathRaw();
        const { nextPath, changed } = prependDirToPath(curPath, this.binDir);
        if (changed) {
          await writeWindowsUserPathRaw(nextPath);
        }
        this.inUserPathCache = pathContainsDir(nextPath, this.binDir);
      }
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : String(err);
    }

    return this.getStatus();
  }

  async shutdown(): Promise<void> {
    await this.stopPipe();
  }
}
