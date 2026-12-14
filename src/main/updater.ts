import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import type { UpdateDownloadProgress, UpdateInfo } from '../shared/types';

const RELEASES_LATEST_URL = 'https://api.github.com/repos/HappYDen-D/gpt-manager/releases/latest';
const MIN_EXE_BYTES = 10 * 1024 * 1024; // sanity floor: 10 MB

let activeAbortController: AbortController | null = null;
let activeTempFile: string | null = null;

export function parseSemverTuple(raw: string): [number, number, number] | null {
  const clean = raw.trim().replace(/^v/i, '').split('-')[0];
  const m = clean.match(/^(\d+)\.(\d+)\.(\d+)$/);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

/**
 * Возвращает > 0 если `a > b`, < 0 если `a < b`, 0 если равны.
 */
export function compareSemver(a: string, b: string): number {
  const pa = parseSemverTuple(a);
  const pb = parseSemverTuple(b);
  if (!pa || !pb) return 0;
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] - pb[i];
  }
  return 0;
}

export function isRunningPortable(): boolean {
  return Boolean(process.env.PORTABLE_EXECUTABLE_FILE && process.env.PORTABLE_EXECUTABLE_FILE.trim().length > 0);
}

/**
 * Извлекает аккуратную выжимку релизных заметок (до 8 коротких пунктов) для модалки обновления.
 */
export function extractReleaseNotesSummary(body: string | null | undefined): string | null {
  if (!body || typeof body !== 'string') return null;
  const lines = body
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('## ') && !l.startsWith('### Файлы') && !l.startsWith('### Обновление'));

  const bullets: string[] = [];
  for (const line of lines) {
    if (/^[-*]\s+/.test(line)) {
      const cleaned = line
        .replace(/^[-*]\s+/, '')
        .replace(/\*\*(.*?)\*\*/g, '$1')
        .replace(/`([^`]+)`/g, '$1')
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
        .trim();
      if (cleaned && !/Portable\.exe|Setup\.exe/i.test(cleaned)) {
        bullets.push(`• ${cleaned}`);
      }
      if (bullets.length >= 6) break;
    }
  }

  if (bullets.length > 0) return bullets.join('\n');
  const fallback = lines.slice(0, 3).join('\n').trim();
  return fallback || null;
}

/**
 * Тихая одноразовая проверка последнего релиза на GitHub при запуске.
 * При отсутствии сети или совпадении версий возвращает null без ошибок и спама.
 */
export async function checkForGithubUpdate(currentVersion: string): Promise<UpdateInfo | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetch(RELEASES_LATEST_URL, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': `GPT-Manager/${currentVersion}`,
      },
      signal: controller.signal,
    });

    if (!res.ok) return null;
    const data = (await res.json()) as {
      tag_name?: string;
      name?: string;
      body?: string;
      html_url?: string;
      draft?: boolean;
      prerelease?: boolean;
      published_at?: string;
      assets?: Array<{ name?: string; size?: number; browser_download_url?: string }>;
    };

    if (!data || data.draft || data.prerelease || !data.tag_name) return null;

    const latestVersion = data.tag_name.replace(/^v/i, '').trim();
    if (compareSemver(latestVersion, currentVersion) <= 0) {
      return null;
    }

    const assets = Array.isArray(data.assets) ? data.assets : [];
    const portable = assets.find((a) => typeof a.name === 'string' && /portable\.exe$/i.test(a.name));
    const setup = assets.find((a) => typeof a.name === 'string' && /setup.*\.exe$/i.test(a.name));

    return {
      currentVersion,
      latestVersion,
      releaseName: data.name || `v${latestVersion}`,
      releaseNotes: extractReleaseNotesSummary(data.body),
      releaseUrl: data.html_url || `https://github.com/HappYDen-D/gpt-manager/releases/tag/v${latestVersion}`,
      portableUrl: portable?.browser_download_url ?? null,
      portableSize: typeof portable?.size === 'number' ? portable.size : null,
      setupUrl: setup?.browser_download_url ?? null,
      setupSize: typeof setup?.size === 'number' ? setup.size : null,
      isPortable: isRunningPortable(),
      publishedAt: data.published_at ?? null,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export function cancelActiveUpdateDownload(): void {
  if (activeAbortController) {
    activeAbortController.abort();
    activeAbortController = null;
  }
  if (activeTempFile) {
    try {
      fs.unlinkSync(activeTempFile);
    } catch {
      // ignore
    }
    activeTempFile = null;
  }
}

function escapePsSingleQuoted(value: string): string {
  return value.replace(/'/g, "''");
}

function launchPortableReplacer(downloadedExePath: string, targetExePath: string, currentPid: number): void {
  const scriptPath = path.join(os.tmpdir(), `gpt-manager-update-${currentPid}-${Date.now()}.ps1`);
  const srcEsc = escapePsSingleQuoted(downloadedExePath);
  const dstEsc = escapePsSingleQuoted(targetExePath);
  const selfEsc = escapePsSingleQuoted(scriptPath);

  const psScript = `
$ErrorActionPreference = 'SilentlyContinue'
$parentPid = ${currentPid}
$src = '${srcEsc}'
$dst = '${dstEsc}'
$self = '${selfEsc}'

# 1. Ждём завершения текущего процесса GPT Manager (до 20 сек)
for ($i = 0; $i -lt 40; $i++) {
  if (-not (Get-Process -Id $parentPid -ErrorAction SilentlyContinue)) { break }
  Start-Sleep -Milliseconds 500
}
Start-Sleep -Milliseconds 900

# 2. Заменяем Portable .exe на месте (с повторами на случай короткого лока антивирусом/stub)
$moved = $false
for ($try = 0; $try -lt 16; $try++) {
  try {
    Copy-Item -LiteralPath $src -Destination $dst -Force -ErrorAction Stop
    $moved = $true
    break
  } catch {
    Start-Sleep -Milliseconds 500
  }
}

if ($moved) {
  Remove-Item -LiteralPath $src -Force -ErrorAction SilentlyContinue
  Start-Process -FilePath $dst
} else {
  # Фоллбэк: если оригинальный файл был заблокирован, запускаем скачанный напрямую
  Start-Process -FilePath $src
}

Remove-Item -LiteralPath $self -Force -ErrorAction SilentlyContinue
`;

  // UTF-8 BOM guarantees PowerShell 5.1 parses Cyrillic / Unicode paths cleanly
  fs.writeFileSync(scriptPath, `\uFEFF${psScript}`, 'utf8');

  const child = spawn(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', scriptPath],
    {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    }
  );
  child.unref();
}

/**
 * Скачивает свежую сборку с GitHub с потоковым прогрессом и запускает установку/самозамену.
 */
export async function downloadAndApplyUpdate(
  info: UpdateInfo,
  onProgress: (ev: UpdateDownloadProgress) => void,
  onQuitForUpdate: () => void
): Promise<{ ok: boolean; error?: string }> {
  if (activeAbortController) {
    return { ok: false, error: 'Загрузка обновления уже идёт' };
  }

  const portableTarget = process.env.PORTABLE_EXECUTABLE_FILE?.trim() || null;
  const usePortableFlow = Boolean(portableTarget && info.portableUrl);
  const downloadUrl = usePortableFlow ? info.portableUrl : info.setupUrl || info.portableUrl;
  const expectedSize = usePortableFlow ? info.portableSize : info.setupSize || info.portableSize;

  if (!downloadUrl) {
    return { ok: false, error: 'В релизе не найден подходящий .exe файл' };
  }

  const safeVer = info.latestVersion.replace(/[^0-9A-Za-z.-]/g, '');
  const tempFileName = usePortableFlow
    ? `GPT-Manager-${safeVer}-Portable.new.exe`
    : `GPT-Manager-${safeVer}-Setup.exe`;
  const tempPath = path.join(os.tmpdir(), tempFileName);

  const controller = new AbortController();
  activeAbortController = controller;
  activeTempFile = tempPath;

  onProgress({
    state: 'downloading',
    percent: 0,
    receivedBytes: 0,
    totalBytes: expectedSize ?? 0,
  });

  try {
    const res = await fetch(downloadUrl, {
      headers: {
        'User-Agent': `GPT-Manager/${info.currentVersion}`,
      },
      redirect: 'follow',
      signal: controller.signal,
    });

    if (!res.ok || !res.body) {
      throw new Error(`Сервер GitHub вернул статус ${res.status}`);
    }

    const headerLen = Number(res.headers.get('content-length') || 0);
    const totalBytes = headerLen > 0 ? headerLen : expectedSize ?? 0;

    const writeStream = fs.createWriteStream(tempPath);
    const reader = res.body.getReader();
    let receivedBytes = 0;
    let lastEmitAt = 0;

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          receivedBytes += value.byteLength;
          if (!writeStream.write(value)) {
            await new Promise<void>((resolve) => writeStream.once('drain', resolve));
          }
          const now = Date.now();
          if (now - lastEmitAt >= 120) {
            lastEmitAt = now;
            const percent = totalBytes > 0 ? Math.min(99, Math.round((receivedBytes / totalBytes) * 100)) : 0;
            onProgress({
              state: 'downloading',
              percent,
              receivedBytes,
              totalBytes,
            });
          }
        }
      }
    } finally {
      await new Promise<void>((resolve, reject) => {
        writeStream.end(() => resolve());
        writeStream.on('error', reject);
      });
    }

    onProgress({
      state: 'verifying',
      percent: 100,
      receivedBytes,
      totalBytes: totalBytes || receivedBytes,
    });

    const stat = fs.statSync(tempPath);
    if (stat.size < MIN_EXE_BYTES) {
      throw new Error('Скачанный файл повреждён или слишком мал');
    }
    if (headerLen > 0 && stat.size !== headerLen) {
      throw new Error('Размер скачанного файла не совпал с ожидаемым');
    }

    activeAbortController = null;
    activeTempFile = null;

    onProgress({
      state: 'applying',
      percent: 100,
      receivedBytes: stat.size,
      totalBytes: stat.size,
      message: usePortableFlow
        ? 'Подменяю Portable .exe и перезапускаю GPT Manager...'
        : 'Запускаю установщик новой версии...',
    });

    if (usePortableFlow && portableTarget) {
      launchPortableReplacer(tempPath, portableTarget, process.pid);
    } else {
      const installer = spawn(tempPath, [], {
        detached: true,
        stdio: 'ignore',
      });
      installer.unref();
    }

    // Даём рендереру 350ms показать статус «Перезапускаю...», затем выходим
    setTimeout(() => {
      onQuitForUpdate();
    }, 350);

    return { ok: true };
  } catch (err) {
    const aborted =
      (err instanceof Error && err.name === 'AbortError') || controller.signal.aborted;
    try {
      if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
    } catch {
      // ignore
    }
    activeAbortController = null;
    activeTempFile = null;

    if (aborted) {
      onProgress({ state: 'cancelled', percent: 0, receivedBytes: 0, totalBytes: 0 });
      return { ok: false, error: 'Загрузка отменена' };
    }

    const msg = err instanceof Error ? err.message : String(err);
    onProgress({ state: 'error', percent: 0, receivedBytes: 0, totalBytes: 0, message: msg });
    return { ok: false, error: msg };
  }
}
