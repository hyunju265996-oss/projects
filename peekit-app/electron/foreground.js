// 지금 맨 앞에 있는 앱을 감시해서 "바탕화면"인지 "다른 앱(웹 등)을 쓰는 중"인지 알려준다.
// 네이티브 모듈 없이 OS 기본 도구만 쓴다.
//  - Windows: PowerShell 한 개를 계속 띄워 두고 user32의 GetForegroundWindow 결과를 읽는다.
//             창 클래스가 Progman / WorkerW 이면 바탕화면.
//  - macOS:   lsappinfo(권한 필요 없음)로 맨 앞 앱 이름과 pid를 읽는다. Finder가 맨 앞이면 바탕화면으로 본다.
const { spawn, execFile } = require('child_process');

const BROWSERS = /^(chrome|google chrome|msedge|microsoft edge|firefox|whale|naver whale|brave|brave browser|opera|vivaldi|safari|arc|iexplore|chromium|zen|orion)$/i;

const VIDEO_PLAYERS = /^(vlc|mpv(?:net)?|mpc-(?:hc|be)(?:64)?|PotPlayer(?:Mini)?(?:64)?|GOM(?:64)?|wmplayer|Microsoft\.Media\.Player|Video\.UI)$/i;

function isGameWindow(name, windowClass, executable, exclusive) {
  if (BROWSERS.test(name) || VIDEO_PLAYERS.test(name)) return false;
  return exclusive || /^(UnityWndClass|UnrealWindow|Valve001|SDL_app_Game)$/i.test(windowClass)
    || /[\\/](?:steamapps[\\/]common|XboxGames)[\\/]/i.test(executable)
    || /^(?:League of Legends|VALORANT-Win64-Shipping|Overwatch|RobloxPlayerBeta|FortniteClient-Win64-Shipping|cs2)$/i.test(name);
}

const PS_SCRIPT = `
$ErrorActionPreference='SilentlyContinue'
[Console]::OutputEncoding=[System.Text.Encoding]::UTF8
Add-Type @"
using System; using System.Runtime.InteropServices; using System.Text;
public static class MkFg {
  [DllImport("user32.dll")] static extern short GetAsyncKeyState(int key);
  public static bool MouseDown() {
    return GetAsyncKeyState(1)<0 || GetAsyncKeyState(2)<0 || GetAsyncKeyState(4)<0 ||
           GetAsyncKeyState(5)<0 || GetAsyncKeyState(6)<0;
  }
  [StructLayout(LayoutKind.Sequential)] struct Rect { public int left, top, right, bottom; }
  [StructLayout(LayoutKind.Sequential)] struct MonitorInfo { public int size; public Rect bounds, work; public int flags; }
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr hwnd, out Rect rect);
  [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr hwnd, uint flags);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern bool GetMonitorInfo(IntPtr monitor, ref MonitorInfo info);
  public static bool Fullscreen(IntPtr hwnd) {
    Rect r; var m = new MonitorInfo(); m.size = Marshal.SizeOf(typeof(MonitorInfo));
    if (hwnd == IntPtr.Zero || !GetWindowRect(hwnd, out r) || !GetMonitorInfo(MonitorFromWindow(hwnd, 2), ref m)) return false;
    return Math.Abs(r.left-m.bounds.left)<=1 && Math.Abs(r.top-m.bounds.top)<=1 &&
           Math.Abs(r.right-m.bounds.right)<=1 && Math.Abs(r.bottom-m.bounds.bottom)<=1;
  }
  [DllImport("shell32.dll")] static extern int SHQueryUserNotificationState(out int state);
  public static bool ExclusiveGame() { int state; return SHQueryUserNotificationState(out state) == 0 && state == 3; }
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetClassName(IntPtr h, StringBuilder s, int n);
}
"@
$last=''
$lastButton=$null
$clock=[Diagnostics.Stopwatch]::StartNew()
$nextForeground=0
while($true){
  $down=[MkFg]::MouseDown()
  if($down -ne $lastButton){ [Console]::Out.WriteLine("mouse|"+[int]$down); [Console]::Out.Flush(); $lastButton=$down }
  if($clock.ElapsedMilliseconds -lt $nextForeground){ Start-Sleep -Milliseconds 30; continue }
  $nextForeground=$clock.ElapsedMilliseconds+500
  $h=[MkFg]::GetForegroundWindow(); $p=[uint32]0; [void][MkFg]::GetWindowThreadProcessId($h,[ref]$p)
  $sb=New-Object System.Text.StringBuilder 256; [void][MkFg]::GetClassName($h,$sb,256)
  $n=''; $exe=''; try{ $proc=Get-Process -Id $p; $n=$proc.ProcessName; $exe=$proc.Path }catch{}
  $line="$p|$n|$($sb.ToString())|$exe|$([int][MkFg]::ExclusiveGame())|$([int][MkFg]::Fullscreen($h))"
  if($line -ne $last){ [Console]::Out.WriteLine($line); [Console]::Out.Flush(); $last=$line }
  Start-Sleep -Milliseconds 30
}`;

// 데이터 폴더에 감시 스크립트를 쓴다. 내용이 같으면 다시 쓰지 않는다.
function writeScript(folder = require('electron').app.getPath('userData')) {
  const fs = require('fs');
  const file = require('path').join(folder, 'foreground-watch.ps1');
  const body = '﻿' + PS_SCRIPT.trim().replace(/\r?\n/g, '\r\n') + '\r\n';   // BOM: Windows PowerShell 5.1이 UTF-8로 읽게 한다
  let current = null;
  try { current = fs.readFileSync(file, 'utf8'); } catch {}
  if (current !== body) {
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(file + '.tmp', body, 'utf8');
    fs.renameSync(file + '.tmp', file);
  }
  return file;
}

/**
 * @param {(info:{kind:'desktop'|'app'|'self'|'unknown', name:string, browser:boolean})=>void} onChange
 * @param {()=>number[]} ownPids  이 앱 자신의 pid 목록 (내 창이 앞에 있으면 'self')
 */
function watchForeground(onChange, ownPids, onMouseDown) {
  let last = '', stopped = false, child = null, timer = null;
  const emit = (info) => {
    const sig = info.kind + '|' + info.name + '|' + !!info.game + '|' + !!info.fullscreen;
    if (sig !== last) { last = sig; onChange(info); }
  };

  if (process.platform === 'win32') {
    // 스크립트를 인코딩해 명령줄에 숨기거나(-EncodedCommand) 실행 정책을 끄면(Bypass) 백신이 악성 행위로 오인하기 쉽다.
    // 그래서 누구나 열어 볼 수 있는 .ps1 파일로 데이터 폴더에 써 두고, 내 컴퓨터에서 만든 스크립트만 허용하는
    // RemoteSigned 정책으로 실행한다. (회사 PC처럼 정책이 막혀 있으면 감지만 꺼지고 앱은 계속 동작한다.)
    let scriptPath;
    try { scriptPath = writeScript(); }
    catch { emit({ kind: 'unknown', name: '', browser: false }); return () => { stopped = true; }; }
    let failures = 0;
    const start = () => {
      if (stopped) return;
      child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'RemoteSigned', '-File', scriptPath], { windowsHide: true });
      child.stdout.once('data', () => { failures = 0; });
      let buf = '';
      child.stdout.on('data', (d) => {
        buf += d.toString('utf8');
        let i;
        while ((i = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
          if (line.startsWith('mouse|')) { onMouseDown?.(line === 'mouse|1'); continue; }
          const [pid, name = '', cls = '', exe = '', exclusive = '0', fullscreen = '0'] = line.split('|');
          if (ownPids().includes(+pid)) emit({ kind: 'self', name, browser: false });
          else if (/^(Progman|WorkerW)$/.test(cls)) emit({ kind: 'desktop', name: 'Desktop', browser: false });
          else if (/^(Shell_TrayWnd|Shell_SecondaryTrayWnd|NotifyIconOverflowWindow|TopLevelWindowForOverflowXamlIsland|Windows\.UI\.Core\.CoreWindow)$/.test(cls)) { /* 작업표시줄·시작메뉴: 상태 유지 */ }
          else if (!+pid) emit({ kind: 'desktop', name: 'Desktop', browser: false });
          else emit({ kind: 'app', name, browser: BROWSERS.test(name), game: isGameWindow(name, cls, exe, exclusive === '1'), fullscreen: fullscreen === '1', videoPlayer: VIDEO_PLAYERS.test(name) });
        }
      });
      // 정책 때문에 바로 끝나는 경우 끝없이 다시 띄우지 않도록 실패할수록 간격을 늘린다.
      child.on('exit', () => {
        child = null;
        if (stopped) return;
        failures++;
        if (failures >= 3) emit({ kind: 'unknown', name: '', browser: false });
        timer = setTimeout(start, Math.min(3000 * 2 ** Math.max(0, failures - 1), 5 * 60 * 1000));
      });
      child.on('error', () => { child = null; emit({ kind: 'unknown', name: '', browser: false }); });
    };
    start();
  } else if (process.platform === 'darwin') {
    const poll = () => {
      execFile('/bin/sh', ['-c', 'a=$(lsappinfo front); lsappinfo info -only name "$a"; lsappinfo info -only pid "$a"'], { timeout: 2000 }, (err, out) => {
        if (stopped) return;
        if (!err) {
          const name = (out.match(/"LSDisplayName"="([^"]*)"/) || [])[1] || '';
          const pid = +((out.match(/"pid"=(\d+)/) || [])[1] || 0);
          if (ownPids().includes(pid)) emit({ kind: 'self', name, browser: false });
          else if (name === 'Finder' || !name) emit({ kind: 'desktop', name: 'Finder', browser: false });
          else emit({ kind: 'app', name, browser: BROWSERS.test(name) });
        } else emit({ kind: 'unknown', name: '', browser: false });
        timer = setTimeout(poll, 600);
      });
    };
    poll();
  } else {
    // 리눅스 등 개발용: 감지하지 않는다 (트레이 메뉴에서 모드를 직접 고를 수 있다).
    emit({ kind: 'unknown', name: '', browser: false });
  }

  return () => { stopped = true; if (child) child.kill(); clearTimeout(timer); };
}

module.exports = { isGameWindow, watchForeground, writeScript, PS_SCRIPT };
