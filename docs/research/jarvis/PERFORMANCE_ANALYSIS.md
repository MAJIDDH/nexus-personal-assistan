# Hardware and performance

Observed 2026-11-29: Windows 10 Pro; 8,166,312 KiB visible RAM (~7.79 GiB); Intel UHD Graphics 620. A snapshot after tests showed 1,011,928 KiB free (~0.97 GiB), not an idle baseline or peak. Installed qwen3:1.7b is 1.4 GB on disk; this is not resident inference RAM. JARVIS was not run.

| Capability | Estimated pressure, not a benchmark | Internet/local | Suggested bound |
|---|---|---|---|
| Existing robot | Low–moderate GPU; current JS 385.37 kB / gzip 116.99 kB | Local | Preserve; avoid a second renderer |
| Full Canvas HUD | Moderate GPU/CPU, full redraw/glows | Local | 30 FPS target, DPR 1–1.5, pause hidden/reduced-motion, bounded particles |
| Wake detection | Continuous low–moderate CPU/RAM, unmeasured | Local after download | Opt-in; one engine; visible mic state |
| Whisper tiny/base int8 | Moderate–high CPU; reserve several hundred MB to ~1 GB experimentally | Local after weights | One decode; test Persian; avoid medium initially |
| qwen3:1.7b | High relative to observed free RAM | Local | One inference, bounded context; quality not approved for autonomy |
| Edge TTS | Low local model RAM, network latency/privacy | Online | Separate explicit transfer consent |
| SAPI | Relatively low overhead | Local | Persian voice availability/quality unverified |
| Browser worker | Potentially hundreds MB or more, workload-dependent | Usually online | One isolated context, one/two tabs, no personal profile |
| Screen recording | High CPU/IO, unmeasured | Local storage | Disabled first; explicit duration/size/permission |
| Parallel missions | Multiplies model/browser/audio pressure | Mixed | One heavy worker, bounded persisted queue |

These are planning estimates, not measured requirements. Do not infer RAM from weight disk size. With ~1 GiB currently free, simultaneous browser + STT + LLM is not proven safe. No package/model was downloaded.

Fresh software timings: API Jest 37.743 s; HTTP/e2e 12.854 s; web tests ~2.053 s; Vite production phase 7.12 s. None measures LLM/voice latency, frame rate, GPU load or peak RAM. JARVIS README latency claims were not independently verified.

[Current Playwright requirements](https://playwright.dev/docs/intro) list Windows 11+/Server 2019+/WSL, not Windows 10. Existing QA might work experimentally; do not promise official Windows 10 support. JARVIS's Windows 11/Python 3.11 reference stack does not prove Win10 compatibility.

Future acceptance measurements: idle/active CPU, peak working set/GPU, dropped frames, Persian STT WER, TTS first audio and cancellation latency. Use synthetic inputs and a disposable non-admin environment; no such dynamic JARVIS measurement was performed here.
