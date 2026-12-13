import { execFile } from 'node:child_process';

export interface CodexDesktopRestartResult {
  attempted: boolean;
  restarted: boolean;
  error?: string;
}

const DEFAULT_CODEX_AUMID = 'OpenAI.Codex_2p2nqsd0c76g0!App';

function runPowerShell(script: string, timeoutMs = 12000): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script],
      {
        windowsHide: true,
        timeout: timeoutMs,
        maxBuffer: 1024 * 1024,
      },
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

/**
 * Проверяет, запущено ли сейчас десктопное приложение Codex (MSIX OpenAI.Codex или standalone Codex.exe).
 * Игнорирует фоновый CLI-демон и GPT Manager.
 */
export async function isCodexDesktopRunning(): Promise<boolean> {
  if (process.platform !== 'win32') return false;
  try {
    const script = `
      $p = Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object {
        $_.ExecutablePath -and (
          ($_.ExecutablePath -match '\\\\OpenAI\\.Codex_' -and $_.Name -ieq 'ChatGPT.exe') -or
          ($_.Name -ieq 'Codex.exe' -and $_.ExecutablePath -notmatch 'GPT Manager' -and $_.ExecutablePath -notmatch '\\\\resources\\\\codex\\.exe$' -and $_.ExecutablePath -notmatch 'node_modules')
        )
      } | Select-Object -First 1
      if ($p) { Write-Output '1' } else { Write-Output '0' }
    `;
    const out = await runPowerShell(script, 6000);
    return out.trim() === '1';
  } catch {
    return false;
  }
}

/**
 * Мягко закрывает запущенное окно Codex Desktop (включая его дочерние процессы из пакета OpenAI.Codex)
 * и заново запускает его, чтобы приложение подхватило свежий ~/.codex/auth.json.
 * Если приложение не было открыто — ничего не запускает (attempted: false).
 */
export async function restartCodexDesktop(forceLaunchIfClosed = false): Promise<CodexDesktopRestartResult> {
  if (process.platform !== 'win32') {
    return { attempted: false, restarted: false };
  }

  try {
    const script = `
      $ErrorActionPreference = 'SilentlyContinue'
      $forceLaunch = ${forceLaunchIfClosed ? '$true' : '$false'}

      $storeProcs = @(Get-CimInstance Win32_Process | Where-Object {
        $_.ExecutablePath -and $_.ExecutablePath -match '\\\\OpenAI\\.Codex_'
      })

      $standaloneProcs = @()
      if ($storeProcs.Count -eq 0) {
        $standaloneProcs = @(Get-CimInstance Win32_Process | Where-Object {
          $_.ExecutablePath -and $_.Name -ieq 'Codex.exe' -and
          $_.ExecutablePath -notmatch 'GPT Manager' -and
          $_.ExecutablePath -notmatch '\\\\resources\\\\codex\\.exe$' -and
          $_.ExecutablePath -notmatch 'node_modules'
        })
      }

      $allProcs = @($storeProcs + $standaloneProcs)
      if ($allProcs.Count -eq 0 -and -not $forceLaunch) {
        Write-Output 'NOT_RUNNING'
        exit 0
      }

      $isStore = ($storeProcs.Count -gt 0) -or ($allProcs.Count -eq 0)
      $standaloneExe = if ($standaloneProcs.Count -gt 0) { $standaloneProcs[0].ExecutablePath } else { $null }

      # 1. Мягко просим главное окно закрыться (чтобы сохранилось состояние вкладок)
      foreach ($procInfo in $allProcs) {
        $gp = Get-Process -Id $procInfo.ProcessId -ErrorAction SilentlyContinue
        if ($gp -and $gp.MainWindowHandle -ne 0) {
          $null = $gp.CloseMainWindow()
        }
      }

      # Ждём до 1.2 сек мягкого выхода
      for ($i = 0; $i -lt 6; $i++) {
        Start-Sleep -Milliseconds 200
        $alive = @()
        foreach ($procInfo in $allProcs) {
          if (Get-Process -Id $procInfo.ProcessId -ErrorAction SilentlyContinue) {
            $alive += $procInfo.ProcessId
          }
        }
        if ($alive.Count -eq 0) { break }
      }

      # 2. Добиваем оставшиеся дочерние процессы пакета OpenAI.Codex (renderer / codex.exe), чтобы не держали старый токен
      $leftovers = @(Get-CimInstance Win32_Process | Where-Object {
        $_.ExecutablePath -and (
          ($isStore -and $_.ExecutablePath -match '\\\\OpenAI\\.Codex_') -or
          ((-not $isStore) -and $standaloneExe -and $_.ExecutablePath -ieq $standaloneExe)
        )
      })
      foreach ($p in $leftovers) {
        Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue
      }

      Start-Sleep -Milliseconds 350

      # 3. Запускаем приложение обратно
      if ($isStore) {
        $pkg = Get-AppxPackage -Name 'OpenAI.Codex' | Select-Object -First 1
        $aumid = if ($pkg -and $pkg.PackageFamilyName) { "$($pkg.PackageFamilyName)!App" } else { '${DEFAULT_CODEX_AUMID}' }
        Start-Process -FilePath 'explorer.exe' -ArgumentList "shell:AppsFolder\\$aumid"
        Write-Output "RESTARTED:$aumid"
      } elseif ($standaloneExe -and (Test-Path $standaloneExe)) {
        Start-Process -FilePath $standaloneExe
        Write-Output "RESTARTED:$standaloneExe"
      } else {
        Write-Output 'NO_TARGET'
      }
    `;

    const out = await runPowerShell(script, 14000);
    if (out.includes('NOT_RUNNING')) {
      return { attempted: false, restarted: false };
    }
    if (out.includes('RESTARTED:')) {
      return { attempted: true, restarted: true };
    }
    return {
      attempted: true,
      restarted: false,
      error: 'Не удалось найти пакет OpenAI.Codex для перезапуска',
    };
  } catch (err) {
    return {
      attempted: true,
      restarted: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
