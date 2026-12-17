import { spawn, execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import crypto from 'node:crypto';
import type { QuotaSnapshot, ResetCreditOutcome } from '../shared/types';
import { parseRateLimitsRpcResult } from './quota-parser';

export interface ProbeQuotaResult {
  quota: QuotaSnapshot;
  updatedAuthJson: string | null;
}

export interface ConsumeResetCreditRpcResult {
  outcome: ResetCreditOutcome;
  updatedAuthJson: string | null;
}

function getCodexSpawnSpec(args: string[]): { command: string; args: string[] } {
  if (process.platform === 'win32') {
    return {
      command: process.env.ComSpec || 'cmd.exe',
      args: ['/d', '/s', '/c', 'codex', ...args],
    };
  }
  return { command: 'codex', args };
}

function buildInternalCodexEnv(codexHome?: string): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env, GPT_MGR_BYPASS_CLI: '1' };
  if (codexHome) {
    env.CODEX_HOME = codexHome;
  }
  return env;
}

export function getCodexVersion(): Promise<string | null> {
  return new Promise((resolve) => {
    const spec = getCodexSpawnSpec(['--version']);
    execFile(
      spec.command,
      spec.args,
      { timeout: 5000, windowsHide: true, env: buildInternalCodexEnv() },
      (err, stdout) => {
        if (err) return resolve(null);
        const line = stdout.trim().split(/\r?\n/)[0]?.trim();
        resolve(line || null);
      }
    );
  });
}

export function isCodexDaemonRunning(codexHome?: string): Promise<boolean> {
  return new Promise((resolve) => {
    const spec = getCodexSpawnSpec(['app-server', 'daemon', 'version']);
    execFile(
      spec.command,
      spec.args,
      { timeout: 4000, windowsHide: true, env: buildInternalCodexEnv(codexHome) },
      (err, stdout) => {
        if (err) return resolve(false);
        resolve(stdout.trim().startsWith('{'));
      }
    );
  });
}

export function restartCodexDaemon(codexHome?: string): Promise<boolean> {
  return new Promise((resolve) => {
    const spec = getCodexSpawnSpec(['app-server', 'daemon', 'restart']);
    execFile(
      spec.command,
      spec.args,
      { timeout: 10000, windowsHide: true, env: buildInternalCodexEnv(codexHome) },
      (err) => {
        resolve(!err);
      }
    );
  });
}

async function runIsolatedCodexRpc(
  rawAuthJson: string,
  method: string,
  params: Record<string, unknown>,
  timeoutMs = 20000
): Promise<{ result: unknown; updatedAuthJson: string | null }> {
  const tempDir = path.join(os.tmpdir(), `gpt-mgr-rpc-${crypto.randomUUID()}`);
  fs.mkdirSync(tempDir, { recursive: true });
  const tempAuthPath = path.join(tempDir, 'auth.json');
  fs.writeFileSync(tempAuthPath, rawAuthJson, 'utf8');

  try {
    const result = await new Promise<unknown>((resolve, reject) => {
      const spec = getCodexSpawnSpec(['app-server', '--stdio']);
      const child = spawn(spec.command, spec.args, {
        env: buildInternalCodexEnv(tempDir),
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe'],
      });

      let settled = false;
      let stderrBuf = '';

      const finish = (fn: () => void) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        try {
          child.kill();
        } catch {
          // ignore
        }
        fn();
      };

      const timer = setTimeout(() => {
        finish(() => reject(new Error('Таймаут запроса к Codex app-server (20с)')));
      }, timeoutMs);

      const send = (msg: Record<string, unknown>) => {
        if (child.stdin && !child.stdin.destroyed) {
          child.stdin.write(`${JSON.stringify(msg)}\n`, 'utf8');
        }
      };

      child.stderr?.on('data', (chunk: Buffer) => {
        stderrBuf += chunk.toString('utf8');
      });

      child.on('error', (err) => {
        finish(() => reject(new Error(`Не удалось запустить codex app-server: ${err.message}`)));
      });

      child.on('close', (code) => {
        if (!settled) {
          finish(() =>
            reject(
              new Error(
                stderrBuf.trim() || `codex app-server завершился преждевременно (код ${code ?? '?'})`
              )
            )
          );
        }
      });

      const rl = readline.createInterface({ input: child.stdout! });
      let initDone = false;

      rl.on('line', (line) => {
        const trimmed = line.trim();
        if (!trimmed.startsWith('{')) return;
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(trimmed);
        } catch {
          return;
        }

        if (msg.id === 1 && !initDone) {
          initDone = true;
          send({ jsonrpc: '2.0', method: 'initialized', params: {} });
          send({ jsonrpc: '2.0', id: 2, method, params });
          return;
        }

        if (msg.id === 2) {
          if (msg.error) {
            const errObj = msg.error as { message?: string; code?: number };
            finish(() => reject(new Error(errObj.message || `Ошибка RPC ${method}`)));
          } else {
            finish(() => resolve(msg.result));
          }
        }
      });

      send({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: {
          clientInfo: { name: 'gpt-manager', version: '2.1.0' },
          capabilities: { experimentalApi: true },
        },
      });
    });

    let updatedAuthJson: string | null = null;
    try {
      const afterStr = fs.readFileSync(tempAuthPath, 'utf8');
      if (afterStr && afterStr !== rawAuthJson) {
        updatedAuthJson = afterStr;
      }
    } catch {
      // ignore
    }

    return { result, updatedAuthJson };
  } finally {
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {
      // Windows file handle cleanup retry
      setTimeout(() => {
        try {
          fs.rmSync(tempDir, { recursive: true, force: true });
        } catch {
          // ignore
        }
      }, 1500);
    }
  }
}

export async function probeAccountQuota(
  rawAuthJson: string,
  timeoutMs = 20000
): Promise<ProbeQuotaResult> {
  const { result, updatedAuthJson } = await runIsolatedCodexRpc(
    rawAuthJson,
    'account/rateLimits/read',
    {},
    timeoutMs
  );
  const quota = parseRateLimitsRpcResult(result);
  return { quota, updatedAuthJson };
}

export async function consumeAccountResetCredit(
  rawAuthJson: string,
  creditId?: string | null,
  timeoutMs = 20000
): Promise<ConsumeResetCreditRpcResult> {
  const params: Record<string, unknown> = {
    idempotencyKey: crypto.randomUUID(),
  };
  if (creditId) {
    params.creditId = creditId;
  }

  const { result, updatedAuthJson } = await runIsolatedCodexRpc(
    rawAuthJson,
    'account/rateLimitResetCredit/consume',
    params,
    timeoutMs
  );

  const root = (result && typeof result === 'object' ? result : {}) as Record<string, unknown>;
  const rawOutcome = root.outcome;
  const outcome: ResetCreditOutcome =
    rawOutcome === 'reset' ||
    rawOutcome === 'nothingToReset' ||
    rawOutcome === 'noCredit' ||
    rawOutcome === 'alreadyRedeemed'
      ? rawOutcome
      : 'noCredit';

  return { outcome, updatedAuthJson };
}
