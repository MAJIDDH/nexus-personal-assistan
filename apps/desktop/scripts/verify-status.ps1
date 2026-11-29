param([Parameter(Mandatory=$true)][int]$DesktopProcessId,[ValidateSet('connected','offline')][string]$Expected='connected')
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
$refresh=Button 'بررسی دوباره اتصال';$refresh.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
$deadline=(Get-Date).AddSeconds(15)
$match=if($Expected -eq 'connected'){'*Backend ایزوله متصل است*'}else{'*ارتباط آزمایشی قطع است*'}
do {
 $texts=$window.FindAll([System.Windows.Automation.TreeScope]::Descendants,[System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::ControlTypeProperty,[System.Windows.Automation.ControlType]::Text))
 $verified=@($texts | Where-Object {$_.Current.Name -like $match}).Count -gt 0
 if($verified){break};Start-Sleep -Milliseconds 200
}while((Get-Date)-lt $deadline)
if(!$verified){throw 'real UI connection transition not verified'}
[pscustomobject]@{result='PASS';realUiState=$Expected} | ConvertTo-Json -Compress
