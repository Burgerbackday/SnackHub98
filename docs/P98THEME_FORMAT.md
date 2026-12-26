# Panes98 Theme Package (`.p98theme`)

Panes98 Plus! themes are ZIP archives renamed with the `.p98theme` extension. They are downloaded into the virtual `C:\` drive and installed from **Control Panel → Display**. A package must contain `theme.json`; image paths are relative to the archive root.

```json
{
  "formatVersion": 1,
  "id": "organic-green",
  "name": "Organic Green",
  "author": "Theme author",
  "description": "Dark green desktop chrome.",
  "colors": {
    "desktop": "#0a120d",
    "surface": "#465348",
    "surfaceAlt": "#39463d",
    "field": "#101713",
    "text": "#d7dfd3",
    "mutedText": "#a6b1a8",
    "disabledText": "#778078",
    "selection": "#6e2631",
    "selectionText": "#ffffff",
    "activeTitleStart": "#1d2b22",
    "activeTitleEnd": "#506052",
    "inactiveTitleStart": "#2e3730",
    "inactiveTitleEnd": "#4a534c",
    "titleText": "#b7e3bd",
    "highlight": "#819083",
    "light": "#667368",
    "shadow": "#263029",
    "darkShadow": "#101512",
    "taskbar": "#3b493f",
    "menu": "#465348",
    "startRail": "#202b24",
    "terminalBackground": "#050806",
    "terminalText": "#aeb9ad",
    "terminalDim": "#657268",
    "terminalAccent": "#89b892",
    "terminalError": "#c96e72",
    "terminalCursor": "#d7e1d6"
  },
  "metrics": {
    "borderWidth": 2,
    "titleBarHeight": 28,
    "windowRadius": 0,
    "controlRadius": 0
  },
  "assets": {
    "wallpaper": "images/wallpaper.png",
    "windowFrame": "images/window-frame.png",
    "titlebarActive": "images/title-active.png",
    "titlebarInactive": "images/title-inactive.png",
    "taskbar": "images/taskbar.png",
    "startMenu": "images/start-menu.png"
  }
}
```

All color and metric fields are optional and inherit Windows 98 Classic values. The six `terminal*` colors control the MS-DOS background, normal/dim text, prompt and AI accent, errors, and cursor. Supported images are PNG, JPEG, and WebP. `windowFrame` should have a transparent center because it is stretched over the window perimeter. Packages are limited to 12 MB, 80 files, and 4 MB per declared image; absolute paths, parent-directory traversal, and remote asset URLs are rejected.

Plain `.json` manifests are also accepted for color/metric-only themes. Themes with images must use a packaged `.p98theme` archive.
