!macro customUnInstall
  ; Remove CLI Split shim files and PATH entry on uninstall so native `codex` is untouched
  RMDir /r "$APPDATA\GPT-Manager\bin"
  Delete "$APPDATA\GPT-Manager\cli-bridge.json"
  nsExec::ExecToLog "powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -Command $\"$$n=(Join-Path $$env:APPDATA 'GPT-Manager\bin').TrimEnd('\').ToLower();$$k=[Microsoft.Win32.Registry]::CurrentUser.OpenSubKey('Environment',$$true);if($$k){$$c=$$k.GetValue('Path','',[Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames);if($$c){$$p=$$c -split ';'|?{$$_.Trim() -and $$_.Trim().TrimEnd('\').ToLower() -ne $$n};$$k.SetValue('Path',($$p -join ';'),[Microsoft.Win32.RegistryValueKind]::ExpandString)};$$k.Close()}$\""
  SendMessage ${HWND_BROADCAST} ${WM_WININICHANGE} 0 "STR:Environment" /TIMEOUT=3000
!macroend
