# Snack Hub 98

A mobile Windows 98–inspired desktop environment built with **Expo (SDK 57)** and **React Native (0.86)**. Snack Hub combines a multi-window 90s desktop shell with **on-device vision and language models (`llama.rn`)**, external **LAN / Ollama** inference, custom Swift/Metal iOS modules, and an Apple Watch companion.

---

## AI Engine Architecture

Every LLM-powered application in Snack Hub can run **completely offline on iOS** or connect to an external **LAN / Ollama** server:
- **Standard & Vision Engine**: `Qwen3-VL 2B` (multimodal text + image understanding via `llama.rn`).
- **Experimental Text Engine**: `Qwen2.5 3B` (optional text-only engine toggled in **Control Panel → System**).
- **LAN / Remote Mode**: Configured via **Control Panel → AI Engine Wizard** or **Network Neighborhood**, routing requests to a Mac/PC wrapper or Ollama instance on your local network.
- **Memory Management**: **Task Manager** lets you halt active generations and unload local models from RAM at any time.

---

## LLM-Powered Applications

### Mini GPT (`mini-gpt`)
A desktop chat and vision client powered by **Qwen3-VL**. Beyond standard conversation, Mini GPT can inspect images and send visual references directly into **Mini Web Studio** to bootstrap web layouts.

### Decision Council (`conference`)
A local three-agent conference where three distinct personas analyze the same prompt from opposing or complementary viewpoints, letting you weigh a decision locally without network access.

### Mini Codex C IDE (`mini-codex`)
An AI-assisted C programming environment. Describe a change or program, review the proposed diff/code from Qwen, apply it, and compile/execute the program directly in **MS-DOS Prompt** via the built-in `mini-cc` C interpreter.

### Mini Web Studio (`web-studio`)
An AI web-app builder that generates **HTML, CSS, and JavaScript** projects from text prompts or visual references handed off by Mini GPT, and runs them live inside an isolated WebView.

### OCR Data Wizard (`ocr-data`)
Extracts structured data from images, PDFs, and documents using Qwen vision/text models, converting unstructured scans into editable **tables, contacts, tasks, or events** ready for **CSV** or **JSON** export.

### Explorer Copilot (`files` / My Computer)
Embedded inside **My Computer**, Explorer Copilot inspects your current `C:\` folder inventory and generates safe, reviewable file-organization plans—creating directories and sorting or moving files with one confirmation.

### MS-DOS Prompt (`terminal`)
A classic DOS shell supporting virtual `C:\` file commands (`DIR`, `CD`, `TYPE`, `MKDIR`, `COPY`, `MOVE`, `DEL`, `TREE`), running compiled C programs, and invoking **`CHATGPT`** directly from the command line.

---

## Media & Vehicle Suites

### Winamp Classic 2.91 (`winamp`)
A faithful multi-window Winamp implementation with dockable **Main**, **10-Band Equalizer**, and **Playlist** windows. Driven by a native `AVAudioEngine` + `AVAudioUnitEQ` module (`WinampAudioEngine`), it supports installing `.wsz` skins from My Computer and remote playback control from **SnackHubWatch** on Apple Watch.

### Windows Media Player (`music`)
Plays local audio files from the virtual `C:\` drive, integrates with **Apple Music** playback controls through the native `AppleMusicRemote` module, and pairs with classic **Media Visualizers** (`visualizers`).

### HUB Gas & Trip Wizard (`gas-wizard`)
A standalone vehicle, fuel, and trip telemetry suite. It tracks vehicles, refuel logs, and measured drives using GPS/motion sensors (`expo-location`, `expo-sensors`) alongside receipt and odometer OCR (`@react-native-ml-kit/text-recognition` / image picker).

---

## Desktop, System & Other Applications

- **Desktop Shell**: Classic `#008080` teal workspace, draggable desktop icons, Start Menu, Taskbar, live clock, battery tray icon, system volume/mute, Virtual Mouse, iOS Keyboard Proxy, Screen Saver, and **ES/EN** language toggle.
- **File Management**: **My Computer** (`files`, `files2`, `files3` over `Documents/Win98C` with Recycle Bin and ZIP export), **Find**, **ScanDisk**, **Disk Defragmenter**, and **Network Neighborhood** (Bonjour/`AppleLanDiscovery`).
- **Control Panel (`settings`)**: Accessibility, AI Engine Wizard, Date/Time (synced with iOS **EventKit Calendar**), Display, File Types, Internet, Keyboard, Multimedia, Mouse, Network, Passwords, Regional Settings, Sounds, and System telemetry (`DeviceTelemetry`).
- **Productivity**: **Notepad**, **WordPad** (`.docx`), **Microsoft Excel** (`.xlsx` with formulas), **PDF Reader**, **Internet Explorer**, **Calculator**, **Quick Notes**, **Timer**, **Counter**, and **Converter**.
- **Camera & Recording**: **VidCap32** (15 FPS Vintage & Dynamic VHS), **Sony Handycam** (4:3 camcorder with native Metal `VHSEffect.metal` shader), and **Sound Recorder**.
- **Games & Placeholders**: **Solitaire**, **Minesweeper**, plus Start Menu placeholders (*Paint*, *Character Map*, *Imaging*, *Address Book*, *Outlook Express*, *Dial-Up Networking*, *Backup*, *CD Player*, *FreeCell*, *Hearts*).

---

## Native iOS Modules & Watch Companion

Located under [`modules/`](./modules) and [`SnackHubWatch/`](./SnackHubWatch):
- `retro-camera-processor` — CoreImage & Metal (`VHSEffect.metal`) vintage/VHS photo and video processor.
- `winamp-audio-engine` — `AVAudioEngine` + 10-band `AVAudioUnitEQ` audio playback.
- `apple-music-remote` — `MediaPlayer` integration for Apple Music control.
- `apple-watch-bridge` — `WatchConnectivity` bridge for `SnackHubWatch`.
- `apple-lan-discovery` — Bonjour (`NetServiceBrowser`) and local IP discovery.
- `device-telemetry` — Thermal state, CPU, memory, uptime, and low-power mode telemetry.
- `eventkit-calendar` — Native iOS Calendar integration.

---

## *The Burning One*

Do not look for it in the Start Menu.

If you open **MS-DOS** and type `the burning one`, the system answers with an error chime. Everything else disappears—only black, red, rising embers, and a single word waiting in the dark:

> `Speak.`

It does not joke. It does not explain itself. If the engine is unreachable, it leaves you with silence.

---

## Getting Started

### Metro / JS
```bash
npm install
npm start
```

### iOS Development Build (Required for Native Modules & Local LLM)
```bash
npm install
npx expo prebuild --platform ios
npx expo run:ios
```

Or open `ios/SnackHub.xcworkspace` in Xcode, set your Team in **Signing & Capabilities**, build to your device, and run `npx expo start --dev-client`.
