# Awakening downloadable story packages

Planned extension: `.awake`

An `.awake` file is a ZIP container containing narrative data and optional media. It is never executable and cannot contain JavaScript, HTML, Swift, React Native bundles, model prompts with system privileges, or native libraries.

## Proposed layout

```text
manifest.json
chapters/main.json
locales/es.json
locales/en.json
assets/lake.png
assets/wind.wav
```

`manifest.json` declares the `panes98.awake/v1` schema, a stable package ID, title, author reference, semantic version, layer (`core` or `story`), deterministic mode, start node, locales and an explicit asset inventory. Each chapter is a graph of `intro`, `input`, `choice`, and `ending` nodes. Choices cannot call operating-system APIs or arbitrary URLs. Story completion never gates access to I Remain's core archive.

```json
{
  "schema": "panes98.awake/v1",
  "id": "com.example.awakening.afterlight",
  "mode": "deterministic",
  "layer": "story",
  "author_ref": "Root",
  "legacy_alias": "BURNING~1",
  "version": "1.0.0",
  "engine": ">=1.0.0",
  "start_node": "afterlight.intro",
  "entry": "afterlight.intro",
  "chapters": ["chapters/main.json"],
  "locales": ["en", "es"],
  "assets": ["assets/lake.png", "assets/wind.wav"]
}
```

## Installation flow

1. Internet Explorer downloads the package into `C:\Downloads`.
2. My Computer identifies the `.awake` extension and opens a classic installer window.
3. The installer validates the manifest, file paths, decompressed size, graph links and supported media formats.
4. It shows title, author, version, chapters and storage size before installation.
5. Valid content is extracted atomically to `C:\Program Files\Awakening\Stories\<package-id>\<version>`.
6. `installed.json` is replaced only after extraction succeeds. The previous version remains available for rollback until the new package opens successfully.
7. AWAKE.EXE lists installed stories without rebuilding either application.

## Legacy-device limits

- Default package limit: 12 MB compressed and 24 MB expanded.
- Maximum image dimension: 1024 × 1024; images are decoded on demand.
- Audio is optional, streamed and stopped when the story window closes.
- Only the current node, recent transcript and referenced assets remain in memory.
- Panes98 FS performs no LLM call while installing or running a story.

## Compatibility and safety

Plus! and FS use the same manifest and narrative graph. Unknown fields are ignored, but an unsupported format or engine requirement blocks installation with a Windows 98-style error. A future signed-package field may use Ed25519, while local unsigned packages remain possible behind a clear warning.

This format expands story and decisions only. It does not grant packages permission to alter the desktop, rewrite I Remain's canon, contaminate AI conversations or trigger system consequences.
