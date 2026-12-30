---
name: bob-assets
description: Model, check, path-trace, and import watertight 3D game assets, props, buildings, mechanisms, and rigged models with local Bob CLI and Bob MCP. Use for .pipe scripts and game-ready GLB exports.
---

# Bob 3D Modeling & Path Tracing Assets

This plugin runs strictly against the user's **local** Bob CLI, **local** `bob-mcp.py` MCP server, and **local** `bob` skill—no bundled cloud service or hidden engine is used.

## 1. Check Local Installation First

- Call `bob_status` before writing scripts.
- If `installed` is `false`, **stop** and share the official installation commands from `bob_status` so the user can install Bob locally:
  - macOS / Linux: `curl -fsSL https://raw.githubusercontent.com/bndrwe/bob/main/tools/install.sh | sh`
  - Windows (PowerShell): `irm https://raw.githubusercontent.com/bndrwe/bob/main/tools/install.ps1 | iex`
  - Repository: `https://github.com/Bndrwe/bob`
  - If already installed in a custom directory, point the user to OhMyGame **Settings › Plugins › Bob**.

## 2. Prefer Local Bob Skill & MCP Reference

- When the user's local `bob` skill (`SKILL.md` / `scenes.md`) is already available in context, follow its modeling guidance directly.
- Call `bob_spec` (which routes through local `bob-mcp.py` first, falling back to `bob spec`) once for core syntax, and again only for needed topics (`materials`, `scene`, `anim`, `rig`, `sculta`, `cli`, `all`, or command names such as `gear`, `thread`, `bevel`, `revolve`).

## 3. Modeling & Review Loop

1. Call `bob_list` and inspect the active Bob panel selection (`omg panels`). For edits, read the selected `model.pipe` or project `.pipe` file first and keep the same lowercase asset ID. Preserve grouped nodes and hinges (such as `Lid`, `Head`, `BootL`, `BootR`).
2. Author compact, Z-up, meter-scale Bob-Pipe scripts grounded on `z0=0`:
   - One material per part; prefix helper solids with `_`.
   - Use `inst(...)` for repeated parts and `group("Name", [...], pivot=(x, y, z))` for moving/hinged assemblies.
   - Exported GLB is automatically Y-up.
3. Call `bob_generate` with `name`, complete `code`, and optional `budget` (or `bob_export` with a project `.pipe` file). Candidates save `.pipe`, `.glb`, path-traced `preview.png`, and 3-view `drawing.svg` under `.ohmygame/media/plugins/bob/<name>/<revision>/`.
4. Fix every error, warning, and non-watertight part (`WT=NO` / `leakyParts`) until geometry is clean, grounded (`base Y ≈ 0`), and within triangle budget. Inspect `preview.png` (use `bob_render` with `view: "iso" | "front" | "back" | "left" | "right" | "top"` or `fast: true` for extra angles/drafts).
5. Present the preview, dimensions, watertight status, volume, and triangle count to the user. **Wait for explicit approval before calling `bob_import`**, and only set `update: true` after the user explicitly confirms replacing an existing linked path.
6. For non-GLB targets (3D printing or CAD interchange), call `bob_export` with `format: "stl" | "obj" | "3mf" | "step" | "usdz" | "svg"`.
