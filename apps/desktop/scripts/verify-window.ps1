param([Parameter(Mandatory=$true)][int]$DesktopProcessId)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
Add-Type @"
using System;using System.Runtime.InteropServices;
public static class DesktopWindowQA {
 [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
 [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
 [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h,int command);
}
"@
$process=Get-Process -Id $DesktopProcessId
$deadline=(Get-Date).AddSeconds(30)
do {$process.Refresh();if($process.MainWindowHandle -ne 0){break};Start-Sleep -Milliseconds 100}while((Get-Date)-lt $deadline)
$handle=$process.MainWindowHandle
if($handle -eq 0){throw 'desktop window unavailable'}
$window=[System.Windows.Automation.AutomationElement]::FromHandle($handle)
function Button($name){
 $condition=[System.Windows.Automation.AndCondition]::new([System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::ControlTypeProperty,[System.Windows.Automation.ControlType]::Button),[System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::NameProperty,$name))
 $element=$window.FindFirst([System.Windows.Automation.TreeScope]::Descendants,$condition)
 if(!$element){throw 'desktop button inaccessible'}
 return $element
}
$deadline=(Get-Date).AddSeconds(20)
do {
 $texts=$window.FindAll([System.Windows.Automation.TreeScope]::Descendants,[System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::ControlTypeProperty,[System.Windows.Automation.ControlType]::Text))
 $connected=@($texts | Where-Object {$_.Current.Name -like '*Backend ایزوله متصل است*'}).Count -gt 0
 if($connected){break};Start-Sleep -Milliseconds 200
}while((Get-Date)-lt $deadline)
if(!$connected){throw 'real renderer connection status not verified'}
$connectedReadyMs=[math]::Round(((Get-Date)-$process.StartTime).TotalMilliseconds)
$refresh=Button 'بررسی دوباره اتصال';$refresh.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
Start-Sleep -Seconds 1
$minimize=Button 'کوچک‌کردن پنجره';$minimize.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
Start-Sleep -Milliseconds 300
if(![DesktopWindowQA]::IsIconic($handle)){throw 'minimize failed'}
[void][DesktopWindowQA]::ShowWindow($handle,9)
Start-Sleep -Milliseconds 300
$hide=Button 'پنهان‌کردن در Tray';$hide.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
Start-Sleep -Milliseconds 300
if([DesktopWindowQA]::IsWindowVisible($handle)){throw 'hide failed'}
[void][DesktopWindowQA]::ShowWindow($handle,5)
[pscustomobject]@{result='PASS';checks=4;ConnectionObservedMs=$connectedReadyMs;realWebViewStatus=$connected;refresh=$true;minimize=$true;hide=$true;trayMenuInteractionTested=$false} | ConvertTo-Json -Compress
