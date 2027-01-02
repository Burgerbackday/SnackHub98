# Panes Studio · The Panes Family

> Structure as ritual. Memory as an interface.

Panes98 is the flagship project of [Panes Studio](https://github.com/PanesStudio), an independent software studio led by [Root (BurgerBackday)](https://github.com/Burgerbackday), its founder, creative director and official representative, alongside our contributors.

Our work treats computing history as a living design language: familiar interfaces, thoughtful tools, and a place for both modern and older devices. Explore the [studio's artistic and technical vision](https://github.com/PanesStudio) for the complete family.

## The family in development

- **Panes98 Plus!** — our modern, extensible mobile desktop, with native media tools and local/remote AI capabilities.
- **PanesXP Professional** — a dedicated XP-inspired desktop mode within Plus!, with theme-driven Luna interfaces and reworked applications.
- **Panes98 FS (First Edition)** — a native Swift/UIKit edition for older iPhones, designed around iOS 12 and constrained device memory.
- **PanesXP Starter Edition** — the faithful port of the Professional desktop and theme architecture to FS, under active development.
- **Panes CE** — the Apple Watch companion, inspired by classic handheld computing.
- **PanesNT Terminal Server** — the native macOS inference host for the Panes ecosystem, designed to lend computing power to other editions.
- **PanesVista Ultimate** — a future Aero-inspired design direction, not yet released.

Development includes authenticated LAN and peer-to-peer connectivity; Bluetooth fallback remains experimental and requires device validation. The source and technical reference below describe the published snapshot; newer work may not yet be available in this repository.

## What's New?

> **Development Preview · January 2027**  
> The following notes describe our ongoing development work. They do not represent a new public release; the repository still contains its previously published source snapshot.

### Panes CE · A new handheld experience
- A new Pocket PC-inspired mode, **Panes CE Mobile 2003**, draws on Windows Mobile 2003 Second Edition with a dedicated Today screen, top-aligned Start menu, and navigation designed for Apple Watch and the Digital Crown.
- Notes, local Outlook tasks, Calculator, and Timer have been adapted to the mobile shell while preserving shared data and the original Classic mode.
- Classic CE 1.0 now brings its monochrome LCD aesthetic to icons, windows, menus, and graphics rather than only its palette.
- A development build has been signed and installed directly on a physical Apple Watch. Companion installation preflight checks and a new Panes CE diagnostics panel for Plus! and Professional are intended to make development installation and connectivity troubleshooting more reliable.
- A Media Player experience inspired by Windows Media Player 10 Mobile is in development; Classic retains Pocket Winamp.

### Panes98 Plus! and PanesXP Professional
- Continued refinement of the Classic and Luna desktops, including Explorer, Control Panel, desktop shortcuts and folders, appearance settings, typography, media, productivity tools, and mode-specific application design.
- Native photo import alongside the existing iOS Files workflow, and improved assistance and project orchestration through HUB Helper and I Remain.
- Handycam's analog VHS pipeline has been reworked to better reflect composite signal behavior and reduce unnecessary rendering overhead. Device-level visual and recording tests remain part of validation.

### Panes Notification Service
- A shared notification system is now on our development roadmap, with two distinct historical presentations: system-tray status and classic alerts for Plus!, and XP-style notification balloons for Professional.
- The architecture will prioritize useful events from Panes applications, theme compatibility, and optional native iOS reminders without recreating a modern notification center or claiming access to other apps' alerts.

### Panes98 FS and PanesXP Starter Edition
- The faithful native port of the Professional desktop and theme structure continues for iOS 12-era devices.
- Starter's shell, Explorer, Control Panel, file selection, text and PDF tools, browser foundations, and multimedia have been developed in successive stages, with memory-conscious adaptations for older hardware. Remaining applications and device validation are still in progress.

### PanesNT and connectivity
- Continued development of authenticated LAN and Wi-Fi peer-to-peer connectivity across the family, including explicit endpoint trust and controlled remote requests.
- Bluetooth fallback remains experimental: authenticated transport has been exercised in simulated tests, not yet validated as a production connection on physical devices.

Our contributors continue to work alongside Root toward interfaces that feel historically recognizable and remain useful today. No new source update or downloadable release is being published with this development preview.

---

# Panes98 Plus!

> Full modern edition of the Panes98 family.

**Panes98 Plus!** is a mobile Windows 98–inspired desktop environment built with **Expo (SDK 57)** and **React Native (0.86)**. It combines a multi-window 90s desktop shell with **on-device vision and language models (`llama.rn`)**, LAN/Ollama inference, native Swift/Metal modules, media and vehicle suites, and an Apple Watch companion.

Its companion legacy edition, **Panes98 FS**, is a native Swift/UIKit backport for iOS 12 and devices such as the iPhone 5s. Plus! can advertise and lend its local LLM engine over the local network, allowing FS to use AI features without loading a model into its limited memory.

---

## Copyright, Trademarks & Credits

**Panes98 is an independent, unofficial retro-computing tribute project.** It recreates aspects of classic desktop and handheld interfaces in native and cross-platform applications. It is not a Microsoft Windows operating system, an official Microsoft product, or a distribution of Microsoft Windows. The project is not affiliated with, sponsored by, or endorsed by Microsoft or the other rights holders mentioned below.

### Origins of the Panes family

- **Panes98 Plus!** draws inspiration from Microsoft Windows 98 and Microsoft Plus! 98, including the classic desktop, customization features, and late-1990s Windows aesthetic.
- **Panes98 FS (First Edition)** is a lightweight edition inspired by the original Windows 98 release, adapted for older iOS hardware.
- **PanesXP Professional** is inspired by Microsoft Windows XP Professional and its Luna visual style, reimagined as an alternative desktop mode of Panes98 Plus!.
- **Panes CE** pays tribute to Microsoft Windows CE, including its early handheld desktop interfaces and the Pocket PC 2002 experience, adapted for Apple Watch.
- **PanesNT Terminal Server** draws inspiration from Microsoft Windows NT Server 4.0, Terminal Server Edition, reinterpreting its workstation and server-management aesthetic as a native macOS front end for local AI services.

The project also references classic Microsoft applications and technologies such as MS-DOS, Windows Media Player, Internet Explorer, Microsoft Excel, WordPad, Notepad, Outlook Express, Pocket Outlook, ActiveSync, Visual Basic, and familiar Windows accessories and games. Additional inspirations and technology references include Winamp (originally developed by Nullsoft), Sony Handycam, Apple's iOS, macOS, watchOS, Apple Watch and Apple Music, OpenAI's ChatGPT and Codex, Qwen, and Ollama.

All third-party names, trademarks, logos, illustrations, icons, fonts, sounds, wallpapers, skins, and other copyrighted material remain the property of their respective rights holders. Panes98 does not claim ownership of these materials. Original project code and artwork are distinct from third-party material; any third-party components remain subject to their own applicable licenses and permissions.

This acknowledgment does not grant or imply permission to use or redistribute third-party material, constitute a license, or provide an exemption from copyright or trademark law. For information about Microsoft's intellectual property, see its [Trademark and Brand Guidelines](https://www.microsoft.com/en-us/legal/intellectualproperty/trademarks) and [Copyright Permissions](https://www.microsoft.com/en-us/legal/intellectualproperty/copyright/permissions).

---

## Introducing PanesNT Terminal Server

**PanesNT Terminal Server** brings the Panes desktop experience to the Mac as a native **SwiftUI application for macOS 13 and later**. It is designed to turn a Mac running Ollama into a local AI server for Panes98 Plus! and Panes98 FS, with inference and model memory remaining on the host Mac rather than on the mobile clients.

- **Classic NT-inspired desktop**: Multi-window workspace, Start Menu, taskbar, Control Panel, and retro system icons.
- **LLM Server Setup Wizard**: Check Ollama, select an installed model, and start the Panes bridge.
- **Network Neighborhood**: Inspect local and remote services, with Bonjour discovery for compatible Panes clients.
- **Response Service Manager**: Monitor inference requests, selected models, response status, and generated output.
- **Local AI bridge**: Routes chat, text generation, and Decision Council requests to Ollama over the LAN.

PanesNT is a development preview intended for trusted local networks, not a public internet-facing service. It is the next step toward a connected Panes ecosystem spanning modern iPhones, legacy iOS devices, Apple Watch, and macOS.

---

## Latest Theme Engine & Desktop Modes

- **Enhanced Central Theme Engine**: A shared, persisted theme controls window chrome, application controls, title bars, menus, Start Menu, Taskbar, desktop wallpaper, and MS-DOS colors. Mode-specific palettes, metrics, image assets, and wider application coverage extend the existing customization system. Alongside custom .p98theme packages and JSON manifests, original Windows 98/XP .theme files can be imported, including supported colors and wallpaper references. Raw .msstyles binaries are not executed or loaded.
- **PanesXP Professional**: A built-in alternative desktop mode within Panes98 Plus!, inspired by Windows XP's Luna blue interface. It introduces rounder window frames, XP-style controls, a redesigned Start Menu and Taskbar, and a distinct wallpaper while retaining the Plus! applications and underlying desktop environment. Users can switch back to the classic Panes98 mode.
- **Panes CE themes**: Ten selectable palettes for Apple Watch: Classic CE 1.0, Standard Windows CE, Pocket PC 2002, Matrix Green, Terminal Amber, High Contrast, Plum, Brick, Rose, and Teal. Browse with the Digital Crown, preview color swatches, and apply the theme through Control Panel → Display.

> **Development preview:** These latest features are under active development and may be ahead of the source currently published in this repository. A new downloadable release has not yet been announced.

---

## AI Engine Architecture

Every LLM-powered application in Panes98 Plus! can run **completely offline on iOS** or connect to an external **LAN / Ollama** server:
- **Standard & Vision Engine**: `Qwen3-VL 2B` (multimodal text + image understanding via `llama.rn`).
- **Experimental Text Engine**: `Qwen2.5 3B` (optional text-only engine toggled in **Control Panel → System**).
- **PanesNT Terminal Server (Primary LLM Server)**: The dedicated macOS server for the Panes family, designed to run larger and more capable models through Ollama when mobile hardware cannot accommodate them. Inference and model memory stay on the host Mac, while Panes98 Plus! and Panes98 FS send requests over the local network. Available model sizes depend on the host hardware and installed models.
- **LAN / Remote Mode**: Configured via **Control Panel → AI Engine Wizard** or **Network Neighborhood**. Connect to [PanesNT Terminal Server](#introducing-panesnt-terminal-server) as the primary remote inference host, or use a compatible Mac/PC wrapper or Ollama instance on your local network.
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
A faithful multi-window Winamp implementation with dockable **Main**, **10-Band Equalizer**, and **Playlist** windows. Driven by a native `AVAudioEngine` + `AVAudioUnitEQ` module (`WinampAudioEngine`), it supports installing `.wsz` skins from My Computer and remote playback control from the **Panes CE** target on Apple Watch.

### Windows Media Player (`music`)
Plays local audio files from the virtual `C:\` drive, integrates with **Apple Music** playback controls through the native `AppleMusicRemote` module, and pairs with classic **Media Visualizers** (`visualizers`).

### HUB Gas & Trip Wizard (`gas-wizard`)
A standalone vehicle, fuel, and trip telemetry suite. It tracks vehicles, refuel logs, and measured drives using GPS/motion sensors (`expo-location`, `expo-sensors`) alongside receipt and odometer OCR (`@react-native-ml-kit/text-recognition` / image picker).

---

## Desktop, System & Other Applications

- **Desktop Shell**: Classic `#008080` teal workspace, draggable desktop icons, Start Menu, Taskbar, live clock, battery tray icon, system volume/mute, Virtual Mouse, iOS Keyboard Proxy, Screen Saver, and **ES/EN** language toggle.
- **File Management**: **My Computer** (`files`, `files2`, `files3` over `Documents/Win98C` with Recycle Bin and ZIP export), **Find**, **ScanDisk**, **Disk Defragmenter**, and **Network Neighborhood** (Bonjour/`AppleLanDiscovery`).
- **Control Panel (`settings`)**: Accessibility, AI Engine Wizard, Date/Time (synced with iOS **EventKit Calendar**), Display, File Types, Internet, Keyboard, Multimedia, Mouse, Network, Passwords, Regional Settings, Sounds, and System telemetry (`DeviceTelemetry`).
- **Central Theme Engine**: Window chrome, title bars, menus, bevels, Start Menu, Taskbar, desktop color/wallpaper, and the internal file picker consume one persisted theme. Internet Explorer can download a `.p98theme` package to `C:\Downloads`; install it from **Control Panel → Display → Install from C:\…** without invoking the native iOS file picker. The built-in Windows 98 Classic theme remains the safe fallback.
- **Productivity**: **Notepad**, **WordPad** (`.docx`), **Microsoft Excel** (`.xlsx` with formulas), **PDF Reader**, **Internet Explorer**, **Calculator**, **Quick Notes**, **Timer**, **Counter**, and **Converter**.
- **Camera & Recording**: **VidCap32** (15 FPS Vintage & Dynamic VHS), **Sony Handycam** (4:3 camcorder with native Metal `VHSEffect.metal` shader), and **Sound Recorder**.
- **Games & Placeholders**: **Solitaire**, **Minesweeper**, plus Start Menu placeholders (*Paint*, *Character Map*, *Imaging*, *Address Book*, *Outlook Express*, *Dial-Up Networking*, *Backup*, *CD Player*, *FreeCell*, *Hearts*).

---

## Native iOS Modules & Watch Companion

Located under [`modules/`](./modules) and [`SnackHubWatch/`](./SnackHubWatch):
- `retro-camera-processor` — CoreImage & Metal (`VHSEffect.metal`) vintage/VHS photo and video processor.
- `winamp-audio-engine` — `AVAudioEngine` + 10-band `AVAudioUnitEQ` audio playback.
- `apple-music-remote` — `MediaPlayer` integration for Apple Music control.
- `apple-watch-bridge` — `WatchConnectivity` bridge between Panes98 Plus! and the **Panes CE** watch app.
- `apple-lan-discovery` — Bonjour (`NetServiceBrowser`) and local IP discovery.
- `device-telemetry` — Thermal state, CPU, memory, uptime, and low-power mode telemetry.
- `eventkit-calendar` — Native iOS Calendar integration.

### Panes CE — Apple Watch Companion

**Panes CE** is the watchOS companion included in [`SnackHubWatch/`](./SnackHubWatch). It presents a compact Windows CE/98-style desktop rather than a conventional list-based watch interface: desktop pages, draggable and resizable windows, Start Menu, taskbar, clock, classic bevels, pixel-art icons, and selectable CE themes all run directly on Apple Watch.

Its pocket applications currently include **Pocket Today**, **CE Explorer**, **Pocket Outlook**, **Voice Recorder**, **Calculator**, **World Clock**, **Notes**, **Find Files**, **TASKMAN.EXE**, **CMD.EXE**, **Pocket Games**, **System Properties**, and **Control Panel**. **Pocket Winamp** reproduces the classic Winamp surface with real sprite assets and sends play, pause, stop, previous, and next commands to Panes98 Plus! while receiving the current track and playback state.

The companion communicates through the native `apple-watch-bridge` and `WatchConnectivity`, presented in the interface as an **ActiveSync**-style partnership. Panes CE can run independently for its local mini-apps; actions that affect the phone are queued or delivered when the companion session is reachable. The Expo config plugin [`plugins/with-panes-ce-watch.js`](./plugins/with-panes-ce-watch.js) attaches and embeds the Watch target without requiring Panes CE to be rebuilt as a React Native screen.

---

## Panes98 FS — iOS 12 Backport

Alongside Panes98 Plus!, **Panes98 FS** is a lightweight native **Swift + UIKit** backport targeting **iOS 12.0 (`arm64`)** for legacy devices such as the **iPhone 5s** (1 GB RAM, 4" landscape display).

- **Shared Core Experience**: It preserves the Windows 98 desktop shell, multi-window/tab manager, Start Menu, Taskbar, Notepad, and the sandboxed virtual `C:\` filesystem (`Documents/Win98C` with Recycle Bin) without modern React Native or iOS 15+/16.4+ dependencies.
- **Lending the LLM Engine to Older Hardware**: Because 1 GB RAM devices cannot run `llama.rn` locally, **Panes98 Plus!** advertises its engine through Bonjour and completes a lightweight handshake with FS. The backport sends text prompts over the LAN while inference and model memory remain on the Plus! device.

---

## *The Burning One*

Something funny happens if you bother Mini GPT about **The Burning One**.

And maybe do not look too closely at the terminal.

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

Or open the unchanged internal workspace `ios/SnackHub.xcworkspace` in Xcode, set your Team in **Signing & Capabilities**, build to your device, and run `npx expo start --dev-client`.
