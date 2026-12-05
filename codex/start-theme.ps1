param([int]$DebugPort = 9340)
$ErrorActionPreference = 'Stop'
# Serialize double clicks and reuse a starting/running host instead of sending a
# second-instance request while its local WindowContext is being disposed.
$mutex = New-Object Threading.Mutex($false, 'Local\NeriDesktopTheme-Launch')
$locked = $false
try {
  try { $locked = $mutex.WaitOne(60000) } catch [Threading.AbandonedMutexException] { $locked = $true }
  if (-not $locked) { throw '另一个主题启动请求仍在进行，请稍后重试。' }
  $package = Get-AppxPackage -Name OpenAI.Codex | Sort-Object Version -Descending | Select-Object -First 1
  if (-not $package) { throw '未找到 ChatGPT / Codex 桌面应用。' }
  $exe = Join-Path $package.InstallLocation 'app\ChatGPT.exe'
  function Get-NeriHost {
    @(Get-CimInstance Win32_Process -Filter "name='ChatGPT.exe'" | Where-Object {
      $_.ExecutablePath -eq $exe -and $_.CommandLine -notmatch '(?:^|\s)--type='
    })
  }
  $hosts = Get-NeriHost
  if ($hosts.Count -eq 0) {
    $profile = Join-Path $env:APPDATA 'Codex\web\Codex'
    $alias = Join-Path $env:LOCALAPPDATA 'Microsoft\WindowsApps\chatgpt-desktop.exe'
    Start-Process -FilePath $alias -ArgumentList ('--user-data-dir="{0}" --remote-debugging-address=127.0.0.1 --remote-debugging-port={1}' -f $profile, $DebugPort) -WorkingDirectory (Split-Path $exe)
  }
  $deadline = [DateTime]::UtcNow.AddSeconds(60)
  do {
    $hosts = Get-NeriHost
    $window = $hosts | ForEach-Object { Get-Process -Id $_.ProcessId -ErrorAction SilentlyContinue } | Where-Object {
      $_.MainWindowHandle -ne 0 -and $_.MainWindowTitle -notmatch 'JavaScript|Error'
    } | Select-Object -First 1
    if ($window) { break }
    Start-Sleep -Milliseconds 500
  } while ([DateTime]::UtcNow -lt $deadline)
  if (-not $window) { throw '应用尚未完成启动。为避免重复初始化，未再次启动进程。' }
  Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class NeriLaunchWindow {
  [DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr h, int cmd);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
}
'@
  [NeriLaunchWindow]::ShowWindowAsync($window.MainWindowHandle, 9) | Out-Null
  [NeriLaunchWindow]::SetForegroundWindow($window.MainWindowHandle) | Out-Null
} catch {
  Add-Type -AssemblyName System.Windows.Forms
  [System.Windows.Forms.MessageBox]::Show($_.Exception.Message, 'Neri 主题启动') | Out-Null
  exit 1
} finally {
  if ($locked) { $mutex.ReleaseMutex() }
  $mutex.Dispose()
}
