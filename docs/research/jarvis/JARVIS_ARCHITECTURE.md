# JARVIS architecture and data flow

Static review, 2026-11-29. Revision `35d78687622ac1083e60fccebfc4ddc567f121db`. No runtime behavior is certified.

```mermaid
flowchart TD
  Entry[run.py / pywebview] --> HUD[Loopback WebSocket Hud]
  Mic[Sounddevice microphone] --> Ears[Wake / clap / Whisper]
  HUD --> Assistant[Assistant foreground turn lock]
  Ears --> Assistant
  Assistant --> Skills[Ordered deterministic Skills]
  Assistant --> Brain[Streaming Brain]
  Brain --> Providers[Anthropic / Claude CLI / Groq / Ollama]
  Brain -->|DELEGATE: unsafe trust boundary| Missions[RAM background missions]
  Skills --> Missions
  Missions --> Desktop[Subprocess / files / browser / screen]
  Assistant --> Mouth[Sentence TTS pipeline]
  Mouth --> Edge[Online edge-tts]
  Mouth --> SAPI[Offline SAPI]
  Assistant --> HUD
  HUD --> Canvas[Canvas HUD / transcripts / activity]
```

`run.py:30–153` creates the frameless pywebview window, tray/window callbacks, Hud and Assistant, then runs the assistant alongside the GUI. `core/hud.py` owns an asyncio thread; other threads schedule JSON broadcasts. Incoming JSON becomes Assistant callbacks. There is no owner-scoped domain HTTP API, PostgreSQL or MCP registry.

`assistant.py:202–300` serializes foreground turns, emits thinking, splits explicit sequencers (at most six), optionally asks the model for a JSON command list, then tries ordered Skills before general chat. This is English grammar and model-assisted segmentation, not a general planner. `355–438` creates daemon missions and promotes DELEGATE output. Missions store steps/status in RAM, auto-complete on return and disappear; no restart checkpoint exists. A semaphore serializes heavy Claude workers, not all mission threads/queues.

`brain.py:127–291` implements a persistent Claude stream-json process, restart/kill and turn serialization. API streams parse Anthropic/Groq SSE and Ollama NDJSON. History retains 60 entries and replays 30, without owner isolation or token accounting. Backend failure before first output tries another provider; partial output commits to one backend. Native vision can use remote services. The persona demands short English spoken responses and asserts computer capabilities; this is not authorization.

`voice.py`: local 16 kHz microphone, 80 ms blocks, wake model/clap transient, RMS endpointing, partial transcription and a decode lock. Whisper VAD and gain normalization mitigate noise; line 230 explicitly forces English. Wake failures fall back to manual trigger. Switching Whisper sizes can download weights. Persian accuracy and wake-word behavior were not measured.

`speech.py`: streamed sentence chunking, optional bounded prefetch producer/consumer, online edge-tts → MP3 → ffmpeg PCM → sounddevice, with SAPI fallback. Interruption stops playback and closes a source iterator; it does not prove full-duplex barge-in/echo cancellation. Offline Persian voice availability is unverified.

`ui/jarvis.html`: self-contained Canvas/CSS/JS; six visual state palettes, smoothed level/spectrum, rings/reactor/radar/grid/particles/lightning, subtitles, settings, four mission cards, compact mode and reconnect. DPR caps at 2, but full-screen RAF/additive glows remain active. Protocol events: state, level, spectrum, user/user_partial, jarvis/jarvis_stream, telemetry, brain, status, mission, compact, config, pulse, boot_done. Controls: text_command, push_to_talk, stop, get_config, set_config, win, demo, quit. No authenticated handshake/versioned schemas are visible.

Persistence is config JSON, notes text and reminder JSON; history/missions live in RAM or a Claude subprocess. Reminders use naive local datetime/Timer threads and discard missed elapsed reminders on restore. This is not NEXUS's Tehran-aware planner or consented long-term memory. All tracked-file roles are listed in the feature inventory.
