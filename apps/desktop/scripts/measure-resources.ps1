param([Parameter(Mandatory=$true)][int]$DesktopProcessId)
$ErrorActionPreference='Stop'
$root=Get-Process -Id $DesktopProcessId
$watch=[Diagnostics.Stopwatch]::StartNew()
do { $root.Refresh(); if($root.MainWindowHandle -ne 0){break}; Start-Sleep -Milliseconds 50 } while($watch.Elapsed.TotalSeconds -lt 30)
$windowMs=if($root.MainWindowHandle -ne 0){[math]::Round(((Get-Date)-$root.StartTime).TotalMilliseconds)}else{$null}
function Snapshot {
 $ids=[Collections.Generic.HashSet[int]]::new();[void]$ids.Add($DesktopProcessId)
 $rows=Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId
 do {$added=$false;foreach($r in $rows){if($ids.Contains([int]$r.ParentProcessId) -and $ids.Add([int]$r.ProcessId)){$added=$true}}}while($added)
 $processes=@(Get-Process -Id @($ids) -ErrorAction SilentlyContinue)
 [pscustomobject]@{Ids=@($ids);WorkingSet=($processes | Measure-Object WorkingSet64 -Sum).Sum;Private=($processes | Measure-Object PrivateMemorySize64 -Sum).Sum;Cpu=($processes | Measure-Object CPU -Sum).Sum;Count=$processes.Count}
}
$start=Snapshot;$samples=@($start);$timer=[Diagnostics.Stopwatch]::StartNew()
1..5 | ForEach-Object {Start-Sleep -Seconds 1;$samples+=Snapshot}
$last=$samples[-1];$seconds=$timer.Elapsed.TotalSeconds
$identity=(@($start.Ids | Sort-Object) -join ',');$stable=@($samples | Where-Object {(@($_.Ids | Sort-Object) -join ',') -ne $identity}).Count -eq 0
$cpuPercent=if($stable){[math]::Round([math]::Max(0,($last.Cpu-$start.Cpu))/$seconds/[Environment]::ProcessorCount*100,2)}else{$null}
$gpuAvailable=$false;$gpuPeak=$null
try {$gpu=@(Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine -ErrorAction Stop | Where-Object { $match=[regex]::Match($_.Name,'pid_(\d+)_');$match.Success -and $last.Ids.Contains([int]$match.Groups[1].Value) });if($gpu.Count){$gpuAvailable=$true;$gpuPeak=($gpu | Measure-Object UtilizationPercentage -Maximum).Maximum}}catch{}
[pscustomobject]@{WindowVisibleMs=$windowMs;SampleSeconds=[math]::Round($seconds,2);Processes=$last.Count;PeakSampledWorkingSetMiB=[math]::Round(($samples|Measure-Object WorkingSet -Maximum).Maximum/1MB,2);PeakSampledPrivateMiB=[math]::Round(($samples|Measure-Object Private -Maximum).Maximum/1MB,2);AverageMachineCpuPercent=$cpuPercent;CpuPidSetStable=$stable;GpuCounterAvailable=$gpuAvailable;MaxEngineUtilizationPercent=$gpuPeak;IncludesWebViewChildren=$true;Metric='window appearance, not DOM-ready; sampled memory, not lifetime peak'} | ConvertTo-Json -Compress
