# JARVIS feature inventory

Reviewed statically 2026-11-29, revision `35d78687622ac1083e60fccebfc4ddc567f121db`. “Implemented” below means code observed, not runtime-tested.

| Capability | Files / symbols | Dependencies and mechanism | Strength / limitation / risk |
|---|---|---|---|
| Cinematic HUD/core | ui/jarvis.html:458–952 | Canvas2D, CSS, RAF, spectrum | Coherent states/smoothing; continuous redraw, English UI |
| Idle/listening/thinking/speaking/error | html:468–509; hud.py:80–90 | JSON events → palette | State projection is useful, not execution evidence |
| Agent activity | assistant.py:28–94,355–389; html:1090–1139 | RAM missions, four cards | Live progress, no durable audit/replay |
| Window/tray | run.py; tray.py; appicon.py | pywebview, pystray, Pillow | Desktop presence; platform coupling |
| Wake/clap | voice.py:18–141 | openwakeword, ONNX, sounddevice | Local after download; English wake model; false activation unmeasured |
| STT/VAD/noise | voice.py:144–236 | faster-whisper CPU int8, RMS/VAD | Partial subtitles/gain normalization; hardcoded English |
| TTS/stream/interrupt | speech.py:43–310 | edge-tts, ffmpeg, sounddevice, pyttsx3 | Prefetch and fallback; online transfer and no proven Persian offline voice |
| Models/streaming | brain.py:402–759 | requests + persistent/one-shot CLI | Token streaming; implicit remote fallback/cost |
| Context/persona | brain.py:49–85,529–557 | rolling history/provider session | 60 retained entries / 30 replayed; no owner isolation, token budget or time-based retention policy |
| Research | skills.py:421–775 | DDG/Bing scraping, URL opening, PDF downloads | Real retrieval code; explanation is not proven document-grounded synthesis |
| Apps/browser/media | skills.py:778–947,1542–1581 | startfile, subprocess, webbrowser, pyautogui | Shortcuts, not a DOM browser agent; no approval |
| Vision/record | skills.py:950–1257 | PIL, ffmpeg, remote API/CLI | Screen capture; private-data and process risks |
| Clipboard/typing/window | skills.py:1286–1325 | pyperclip, pyautogui | No resource-scoped consent |
| Notes/reminders | skills.py:1328–1499 | text/JSON, Timer | Persistence; naive local time, ownerless |
| System/weather/news | skills.py:381–389,1260–1283,1502–1519,1659–1697 | psutil + network | Telemetry; queries/IP can leave host |
| Math/conversion | skills.py:162–199,1584–1656 | Bounded AST evaluator | Safer than eval; CPU guards present |
| Agent delegation | assistant.py:397–438; skills.py:1745–1827 | Claude CLI, acceptEdits/bypass | Real subprocess; weak sandbox and false-success risk |
| Power/deletion | skills.py:1522–1539,1733–1742 | OS utilities | Consequential effects, no confirmation |
| Demo/showcase | demo_hud.py; assistant.py:303–352 | Canned spectrum/states/script | Demo only, never functional evidence |
| Tests | tests/test_offline.py, smoke.py, hud_smoke.mjs | Stubs/imports/real brain smoke | Static inspection only; no passing test claim |

## Every tracked file

All 25 tracked files were inventoried; textual files read/parsed or statically searched. AST extraction does not manually verify every branch. The icon was inventoried only. Ignored config, virtualenv, downloaded weights and Git internals are outside source coverage. No source was copied into NEXUS.

The complete file list and symbol locations are generated below.

| File | Bytes | Lines | Function locations (static) |
|---|---|---|---|
| `.gitignore` | 352 | 22 | config, launcher, HTML/JS, documentation or asset |
| `README.md` | 11965 | 202 | config, launcher, HTML/JS, documentation or asset |
| `assets/jarvis.ico` | 94774 | binary | config, launcher, HTML/JS, documentation or asset |
| `config.example.json` | 953 | 35 | config, launcher, HTML/JS, documentation or asset |
| `core/appicon.py` | 3103 | 75 | render:17, ensure_icon:58 |
| `core/assistant.py` | 29827 | 637 | __init__:38, _push:49, step:56, note:64, speak:70, finish:76, error:86, __init__:98, _on_hud:133, _on_win:158, _enter_compact:175, _exit_compact:184, _process:202, _split_commands:242, _resolve_commands:256, _plan:274, _demo_script:303, run_demo:325, run_mission:355, active_missions:391, _handle_brain:397, _delegate:434, _forget_conversation:441, _describe_screen:445, _say:454, _say_stream:461, _send_config:480, _apply_config:495, _telemetry_loop:567, run:580, _voice_loop:614, shutdown:630, _go:331, go:371, chained:427, on_text:466, _reload:553 |
| `core/brain.py` | 36089 | 759 | __init__:100, arm:106, rearm:112, disarm:120, __init__:136, alive:147, start:151, ask_stream:175, _drain_to_result:247, _kill:264, close:275, __init__:295, _claude_model:315, _session:318, warmup:330, close:351, set_title:360, _now_context:367, _chain:374, _anthropic_key:389, _groq_key:392, has_vision:395, ask_stream:402, ask:445, ask_image:449, _ask_image_groq:460, _ask_image_anthropic:484, _fallback_message:516, _remember:529, forget:537, _context:543, _messages:552, _stream_anthropic:560, _stream_claude:617, _stream_claude_oneshot:634, _stream_groq:700, _stream_ollama:735 |
| `core/config.py` | 6100 | 109 | load:94, save:90 |
| `core/hud.py` | 3992 | 90 | __init__:18, start:28, _run:33, _serve:39, _handler:43, send:59, _broadcast:69, state:80, level:81, spectrum:82, user:83, user_partial:84, jarvis:85, jarvis_stream:86, telemetry:87, brain:88, status:89, mission:90 |
| `core/skills.py` | 94073 | 1835 | _guard_pow:162, _safe_math:172, ev:175, __init__:206, step:210, note:211, speak:213, finish:219, error:220, __init__:224, handle:247, _exit:273, _help:279, _identity:291, _repeat:297, _reset:308, _time:322, _date:328, _datecalc:334, _resolve_date:358, _ipaddr:381, _research_topic:421, _clean_topic:491, _research:525, _mission_status:551, _research_worker:563, _open_window:625, _safe_name:635, _ddg_decode:640, _ddg_links:653, _find_pdf_urls:692, _download_pdf:705, _pdf_filename:751, _brain_explain:762, _open:778, _launch:812, _search:821, _youtube:835, _play_on_youtube:864, _volume:887, _vol_iface:911, _brightness:929, _vision:950, _screen_read_worker:985, _instagram:1022, _vision_worker:1070, _record:1107, _pick_record_monitor:1169, _monitors:1203, _foreground_monitor:1229, _screenshot:1249, _system:1260, _battery:1273, _window:1286, _type_text:1301, _clipboard:1314, _note:1328, _schedule:1345, _persist:1371, _load_persisted:1381, _pending:1406, _cancel_scheduled:1416, _timer:1434, _reminder:1448, _parse_clock:1481, _weather:1502, _power:1522, _media:1542, _close_app:1563, _math:1584, _fmt_num:1617, _convert:1628, _convert_temp:1647, _temp_name:1655, _define:1659, _news:1682, _fun:1700, _spell:1721, _recycle:1733, _agentic:1745, run_agentic:1771, _agentic_worker:1774, _pleasantries:1830, add:659, worker:1051, fire:1353, _cb:1214 |
| `core/speech.py` | 13809 | 335 | _spectrum:321, __init__:34, interrupt:43, speak:47, speak_stream:57, _close_source:74, _stream_sequential:82, _stream_pipelined:113, _take_sentence:178, _speak_one:203, _render:208, _emit:220, _edge_render:231, _edge_bytes:244, _decode:266, _play:276, _speak_sapi:291, _pulse:312, producer:122 |
| `core/tray.py` | 2614 | 76 | __init__:18, start:24, notify:63, stop:70, do:41, run:53 |
| `core/voice.py` | 12106 | 267 | __init__:25, _is_clap:32, feed:38, __init__:64, load:76, reload_whisper:84, _load_wake:95, open_stream:103, close:110, _read:117, wait_for_wake:122, capture_command:144, _emit_partial:201, transcribe:221, _normalize_gain:240, _spectrum:254, work:208 |
| `demo_hud.py` | 3718 | 105 | serve_ui:23, fake_spectrum:29, main:47, on_msg:50 |
| `requirements.txt` | 973 | 36 | config, launcher, HTML/JS, documentation or asset |
| `run-tests.bat` | 1076 | 30 | config, launcher, HTML/JS, documentation or asset |
| `run.py` | 4879 | 161 | main:30, _safe:54, do_minimize:60, do_show:63, do_hide:68, do_toggle_max:71, _screen_size:81, do_compact:90, do_restore_win:97, do_quit:106, start_assistant:147 |
| `setup.bat` | 1076 | 32 | config, launcher, HTML/JS, documentation or asset |
| `setup_models.py` | 1089 | 34 | main:13 |
| `start-debug.bat` | 211 | 7 | config, launcher, HTML/JS, documentation or asset |
| `start.bat` | 282 | 9 | config, launcher, HTML/JS, documentation or asset |
| `tests/hud_smoke.mjs` | 9429 | 200 | config, launcher, HTML/JS, documentation or asset |
| `tests/smoke.py` | 4602 | 113 | test_skills:28, test_brain:93, __getattr__:24, GetMasterVolumeLevelScalar:59, SetMasterVolumeLevelScalar:60, SetMute:61 |
| `tests/test_offline.py` | 68568 | 1396 | check:56, section:66, test_config:76, _cfg:105, test_brain_anthropic_parser:112, test_brain_chain_and_fallback:174, test_groq_ollama_parsers:226, test_apply_config:282, test_vision:318, test_now_context:429, _mock_render_emit:446, test_speech_chunker:453, test_tts_pipeline:498, _cfg_speech:534, test_decimal_stream_split:540, test_stream_json_parser:571, test_math_safety:610, _math_skills:624, _math_none:631, _math_eq:635, test_regex_antishadow:640, test_datecalc_and_ip:691, test_reminder_persistence:728, test_reminder_fire:753, test_skills:769, test_research:922, test_missions:1016, test_clap:1115, test_recording:1152, test_delegation:1211, test_instagram:1249, test_chained_commands:1288, test_mic_gain:1348, main:1370, __getattr__:71, fake_post:136, boom:197, good:198, partial:218, fake_post:328, fake_post_g:351, describe:379, spy_grab:409, toks:457, interrupting:490, play_then_stop:525, __init__:557, write:558, flush:559, close:560, __init__:564, poll:565, kill:566, terminate:567, wait:568, gen:598, t:651, clap_block:1127, iter_lines:132, json:160, iter_lines:242, iter_lines:272, json:327, json:347, thumbnail:387, convert:388, save:389, raise_for_status:720, raise_for_status:784, json:785, GetMasterVolumeLevelScalar:794, SetMasterVolumeLevelScalar:795, SetMute:796, mission:1023, worker:1054, sync_run:1085, __init__:1159, poll:1160, write:1161, flush:1162, wait:1163, terminate:1164, where:1179, __init__:888, poll:889, write:890, flush:891, wait:892, terminate:893, mission:1083, __getattr__:1084 |
| `ui/jarvis.html` | 66859 | 1317 | config, launcher, HTML/JS, documentation or asset |
