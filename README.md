# Snack Hub 98

A mobile Windows 98–inspired desktop environment built with **Expo (SDK 57)** and **React Native (0.86)**, combining classic 90s desktop computing with on-device vision/language models, custom iOS native Swift/Metal modules, and an Apple Watch companion.

---

## Desktop & Window Manager

Snack Hub boots into a full Windows 98–style shell:
- **Classic Desktop & Taskbar**: Teal `#008080` workspace, draggable grid icons, Start Menu, live clock, battery tray icon, volume/mute control, and bilingual **English / Spanish** switching.
- **Multi-Window Manager**: Move, resize, minimize, maximize, focus, and close independent floating windows from the taskbar or **Task Manager**.
- **System Features**: Virtual Mouse cursor overlay, iOS Keyboard Proxy accessory, animated Screen Saver, optional simulated login, and classic Windows 98 system sounds.

---

## Included Applications & Options

### AI & Developer Suite
All AI-powered apps can run **100% offline on iOS** via `llama.rn` (**Qwen3-VL 2B** standard/vision or **Qwen2.5 3B** experimental text mode) or point to an external **LAN / Ollama** endpoint configured in **Control Panel → AI Engine Wizard** or **Network Neighborhood**.
- **Decision Council (`conference`)**: Three-agent local council comparing decisions from distinct perspectives.
- **Mini GPT (`mini-gpt`)**: Conversational and vision assistant powered by Qwen3-VL, with support for sending visual references to Mini Web Studio.
- **Mini Codex C IDE (`mini-codex`)**: AI-assisted C editor paired with a built-in C interpreter (`mini-cc`) that compiles and runs programs directly inside MS-DOS.
- **Mini Web Studio (`web-studio`)**: Generates HTML, CSS, and JavaScript projects from prompts or visual references and previews them in an isolated web view.
- **OCR Data Wizard (`ocr-data`)**: Extracts structured tables, contacts, tasks, and events from images, PDFs, and documents, exporting to CSV or JSON.
- **Microsoft Visual Basic 98 (`visual-basic`) & VB Applications (`vb-runtime`)**: Visual form designer for placing controls, editing properties, exporting to Web Studio, and running sandboxed `.vbapp` packages.
- **MS-DOS Prompt (`terminal`)**: Classic command line supporting virtual `C:\` file commands (`DIR`, `CD`, `TYPE`, `MKDIR`, `COPY`, `MOVE`, `DEL`, `TREE`), `CHATGPT`, and executing compiled C programs.

### File Management & System Tools
- **My Computer (`files`, `files2`, `files3`)**: Up to three simultaneous Explorer windows over the sandboxed virtual `C:\` drive (`Documents/Win98C`), featuring Icons/List/Details views, Recycle Bin (`C:\Recycled`), ZIP archiving, file import/export, and Winamp `.wsz` skin installation.
- **Find (`find`)**: Recursive file and folder search across `C:\`.
- **ScanDisk (`scandisk`)**: Scans virtual `C:\` or user-authorized external folders for file counts, sizes, and errors.
- **Disk Defragmenter (`disk-defragmenter`)**: Classic visual cluster-map defragmentation simulation.
- **Network Neighborhood (`network`)**: Discovers Apple devices and LAN services via Bonjour (`AppleLanDiscovery`), checks Mac wrapper / Ollama / Metro health, and sets the active LAN AI endpoint.
- **Task Manager (`task-manager`)**: Switch, minimize, or terminate running windows, halt active generations, and unload local LLM models from RAM.
- **Control Panel (`settings`)**: Applets for **Accessibility**, **AI Engine Wizard**, **Date/Time** (synced with iOS EventKit Calendar), **Display**, **File Types**, **Internet**, **Keyboard**, **Multimedia**, **Mouse**, **Network**, **Passwords**, **Regional Settings (ES/EN)**, **Sounds**, and **System** (live hardware telemetry).

### Productivity & Utilities
- **Notepad (`notepad`)**: Persistent `.txt`/code editor for `C:\My Documents` with system export.
- **WordPad (`notes`)**: Rich-text `.docx` document editor and exporter.
- **Microsoft Excel (`spreadsheet`)**: Compact `A1:J20` spreadsheet with formulas and `.xlsx` read/write support.
- **PDF Reader (`pdf`)**: Pinch-to-zoom PDF viewer with book progress tracking and text extraction.
- **Internet Explorer (`browser`)**: Embedded web browser with classic navigation controls.
- **HUB Gas & Trip Wizard (`gas-wizard`)**: Dedicated vehicle management suite for tracking refuels, trips, GPS/motion telemetry, and receipt/odometer OCR.
- **Classic Utilities**: **Calculator**, **Quick Notes**, **Timer**, **Counter**, and **km-to-miles Converter**.

### Media, Camera & Games
- **Winamp Classic 2.91 (`winamp`)**: Dockable Main, 10-band Equalizer, and Playlist windows powered by a native `AVAudioEngine` + `AVAudioUnitEQ` module (`WinampAudioEngine`), `.wsz` skin support, and Apple Watch playback control.
- **Windows Media Player (`music`)**: Local audio player with Apple Music remote control (`AppleMusicRemote`) and visualizers.
- **Media Visualizers (`visualizers`)**: Classic spectrum/oscilloscope visualizer demo.
- **Sound Recorder (`sound-recorder`)**: Microphone recording and playback with live animated waveform.
- **VidCap32 (`vidcap`)**: Classic 4:3 photo/video capture with three modes: **Vintage Camera (15 FPS)**, **Dynamic VHS (Metal shader)**, and **Unfiltered**.
- **Sony Handycam (`sony-handycam`)**: Retro 4:3 camcorder viewfinder with live date/time/REC overlay and native Metal VHS tape post-processing (`VHSEffect.metal`).
- **Games**: **Solitaire** (Klondike) and **Minesweeper** (with chord clicking and difficulty levels).
- **Classic Start Menu Placeholders**: *Microsoft Paint*, *Character Map*, *Imaging for Windows*, *Address Book*, *Outlook Express*, *Dial-Up Networking*, *Microsoft Backup*, *CD Player*, *FreeCell*, and *Hearts*.

---

## Native iOS Modules & Apple Watch

Located under [`modules/`](./modules) and [`SnackHubWatch/`](./SnackHubWatch):
- `retro-camera-processor`: CoreImage & custom Metal shader (`VHSEffect.metal`) for vintage 15 FPS and VHS video/photo processing.
- `winamp-audio-engine`: Native `AVAudioEngine` + 10-band `AVAudioUnitEQ` playback engine.
- `apple-music-remote`: `MediaPlayer` integration for controlling Apple Music from Windows Media Player.
- `apple-watch-bridge`: `WatchConnectivity` bridge pairing the iPhone desktop with the **SnackHubWatch** companion app.
- `apple-lan-discovery`: Native Bonjour (`NetServiceBrowser`) and local interface IP discovery.
- `device-telemetry`: Real-time thermal state, CPU count, physical memory, uptime, and low-power mode telemetry.
- `eventkit-calendar`: Native iOS Calendar (`EventKit`) integration for Date/Time Properties.

---

## *The Burning One* — Hidden Easter Egg

> *It is not listed on the desktop. It does not appear in the Start Menu.*

Buried beneath the ordinary shell lies **`the burning one`**—a dormant presence sealed behind a single, unadvertised command.

Open **Símbolo del sistema (MS-DOS Prompt)** and type:

```text
the burning one
```

The system chimes with a harsh error tone. The teal desktop gives way to a pitch-black chamber (`#000000`) framed in dried crimson (`#5f1010`), where faint embers drift upward through the dark. No helper mascot follows you here. No menu bar offers an exit.

Inside the transcript, a single word waits for you:

> **`Speak.`**

Powered by the active AI engine (on-device Qwen or your configured LAN endpoint), **The Burning One** answers in cold, stripped-down, unyielding sentences—no warmth, no humor, no spectacle. Only silence if the connection fails.

---

## Getting Started

### Standard JS / Metro
```bash
npm install
npm start
```

### iOS Development Build (Required for Native Modules & Local LLM)
Native modules (`llama.rn`, Metal VHS processor, Winamp audio engine, EventKit, WatchConnectivity) do not run in Expo Go. Build the native iOS client instead:

```bash
npm install
npx expo prebuild --platform ios
npx expo run:ios
```

Alternatively, open `ios/SnackHub.xcworkspace` in Xcode, configure your Team under **Signing & Capabilities**, build onto your device, and run `npx expo start --dev-client`. The bundled local models (`Qwen3-VL 2B` / `Qwen2.5 3B`) add substantial on-device storage and require time on first load.
