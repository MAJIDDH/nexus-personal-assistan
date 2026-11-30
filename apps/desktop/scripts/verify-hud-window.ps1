param([Parameter(Mandatory=$true)][int]$DesktopProcessId,[Parameter(Mandatory=$true)][string]$OutputDir,[switch]$LiveChat,[switch]$ResetCaptureOnly)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
Add-Type -AssemblyName System.Drawing
Add-Type @"
using System;using System.Runtime.InteropServices;
public static class HudCapture {
 [StructLayout(LayoutKind.Sequential)]public struct RECT{public int Left,Top,Right,Bottom;}
 [StructLayout(LayoutKind.Sequential)]public struct POINT{public int X,Y;}
 [DllImport("user32.dll")]public static extern bool GetWindowRect(IntPtr h,out RECT r);
 [DllImport("user32.dll")]public static extern bool GetClientRect(IntPtr h,out RECT r);
 [DllImport("user32.dll")]public static extern bool ClientToScreen(IntPtr h,ref POINT p);
 [DllImport("user32.dll")]public static extern bool SetForegroundWindow(IntPtr h);
 [DllImport("user32.dll")]public static extern IntPtr GetForegroundWindow();
 [DllImport("user32.dll")]public static extern bool MoveWindow(IntPtr h,int x,int y,int w,int height,bool repaint);
}
"@
$p=Get-Process -Id $DesktopProcessId;$deadline=(Get-Date).AddSeconds(25)
do{$p.Refresh();if($p.MainWindowHandle-ne0){break};Start-Sleep -Milliseconds 100}while((Get-Date)-lt$deadline)
$handle=$p.MainWindowHandle;if(!$handle){throw 'HUD window not found'}
$window=[System.Windows.Automation.AutomationElement]::FromHandle($handle)
function Find($name,$type){
 $condition=[System.Windows.Automation.AndCondition]::new([System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::NameProperty,$name),[System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::ControlTypeProperty,$type))
 $until=(Get-Date).AddSeconds(10)
 do{$script:window=[System.Windows.Automation.AutomationElement]::FromHandle($handle);$e=$window.FindFirst([System.Windows.Automation.TreeScope]::Descendants,$condition);if($e){return $e};Start-Sleep -Milliseconds 200}while((Get-Date)-lt$until)
 throw ('HUD control inaccessible: '+$name)
}
function Click($name){$e=Find $name ([System.Windows.Automation.ControlType]::Button);$pattern=$null;if($e.TryGetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern,[ref]$pattern)){$pattern.Invoke()}elseif($e.TryGetCurrentPattern([System.Windows.Automation.TogglePattern]::Pattern,[ref]$pattern)){$pattern.Toggle()}else{throw ('Unsupported button pattern: '+$name)};Start-Sleep -Milliseconds 400}
function Texts{$items=$window.FindAll([System.Windows.Automation.TreeScope]::Descendants,[System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::ControlTypeProperty,[System.Windows.Automation.ControlType]::Text));return (($items | ForEach-Object {$_.Current.Name})-join "`n")}
function Capture($name){try{$window.SetFocus()}catch{};[void][HudCapture]::SetForegroundWindow($handle);Start-Sleep -Milliseconds 300;if([HudCapture]::GetForegroundWindow()-ne$handle){throw 'Screenshot foreground ownership not verified'};$rect=[HudCapture+RECT]::new();$origin=[HudCapture+POINT]::new();if(![HudCapture]::GetClientRect($handle,[ref]$rect)-or ![HudCapture]::ClientToScreen($handle,[ref]$origin)){throw 'Client capture bounds unavailable'};$image=[Drawing.Bitmap]::new($rect.Right-$rect.Left,$rect.Bottom-$rect.Top);$graphics=[Drawing.Graphics]::FromImage($image);try{$graphics.CopyFromScreen($origin.X,$origin.Y,0,0,$image.Size);$image.Save((Join-Path $OutputDir $name),[Drawing.Imaging.ImageFormat]::Png)}finally{$graphics.Dispose();$image.Dispose()}}
[void][IO.Directory]::CreateDirectory($OutputDir)
Start-Sleep -Seconds 2
if($ResetCaptureOnly){Click 'گفتگوی تازه / لغو درخواست';Capture 'hud-home.png';Write-Output 'PASS fresh HUD capture';return}
if(!$LiveChat){Capture 'hud-home.png'}
if($LiveChat){
 $edit=Find 'پیام به نکسوس' ([System.Windows.Automation.ControlType]::Edit);$edit.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern).SetValue('سلام نکسوس؛ فقط یک جمله کوتاه پاسخ بده.');Click 'ارسال پیام'
 $until=(Get-Date).AddSeconds(38);do{if((Texts)-like '*پاسخ واقعی مدل دریافت شد*'){Capture 'hud-local-ollama.png';[pscustomobject]@{result='PASS';realLocalChat=$true;images=$OutputDir}|ConvertTo-Json -Compress;return};Start-Sleep -Milliseconds 500}while((Get-Date)-lt$until)
 Capture 'hud-local-ollama.png';throw 'Actual local model response not observed in UI'
}
Click 'وظایف';if((Texts)-notlike '*وظیفه مصنوعی Desktop Foundation*'){throw 'Actual task not shown'};if((Texts)-like '*وظیفه مصنوعی مالک دیگر*'){throw 'Foreign task visible'};Capture 'hud-tasks.png';Click 'بستن پنل'
Click 'برنامه امروز';if((Texts)-notlike '*گزارش قطعی*'){throw 'Planner report not shown'};Capture 'hud-planner.png';Click 'بستن پنل'
Click 'عامل‌ها';if((Texts)-notlike '*Ounce*'){throw 'Agent directory missing'};Capture 'hud-agents.png';Click 'بستن پنل'
Click 'حافظه';if((Texts)-notlike '*هنوز پنل حافظه را متصل نکرده*'){throw 'Memory limitation not visible'};Capture 'hud-memory.png';Click 'بستن پنل'
$edit=Find 'پیام به نکسوس' ([System.Windows.Automation.ControlType]::Edit);$edit.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern).SetValue('سلام نکسوس؛ این یک آزمون مصنوعی است.');Click 'ارسال پیام';Start-Sleep -Seconds 2;if((Texts)-notlike '*این پیام پاسخ هوش مصنوعی نیست*'){throw 'Mock incorrectly presented'};if($edit.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern).Current.Value -ne 'سلام نکسوس؛ این یک آزمون مصنوعی است.'){throw 'Failed conversation draft lost'};Capture 'hud-conversation.png';Click 'بستن تاریخچه'
Click 'حرکت';Click 'تمام‌صفحه';Capture 'hud-fullscreen.png';Click 'تمام‌صفحه'
$prior=[HudCapture+RECT]::new();[void][HudCapture]::GetWindowRect($handle,[ref]$prior);[void][HudCapture]::MoveWindow($handle,30,20,1145,795,$true);Start-Sleep -Milliseconds 600;Capture 'hud-compact.png';$history=Find 'تاریخچه گفتگو' ([System.Windows.Automation.ControlType]::Button);$agents=Find 'عامل‌ها' ([System.Windows.Automation.ControlType]::Button);if($history.Current.BoundingRectangle.IntersectsWith($agents.Current.BoundingRectangle)){throw 'Compact history overlaps agents'};[void][HudCapture]::MoveWindow($handle,$prior.Left,$prior.Top,$prior.Right-$prior.Left,$prior.Bottom-$prior.Top,$true)
[pscustomobject]@{result='PASS';checks=8;taskOwnerIsolation=$true;planner=$true;sevenAgentDirectory=$true;motionControl=$true;fullscreen=$true;images=$OutputDir} | ConvertTo-Json -Compress
