import fs from 'node:fs/promises';
import path from 'node:path';
import { inspect } from './inspect.mjs';

export const INSTALL_GUIDE = {
  repo: 'https://github.com/Bndrwe/bob',
  releases: 'https://github.com/Bndrwe/bob/releases/latest',
  unix: 'curl -fsSL https://raw.githubusercontent.com/Bndrwe/bob/main/tools/install.sh | sh',
  windows: 'irm https://raw.githubusercontent.com/Bndrwe/bob/main/tools/install.ps1 | iex',
  note: {
    en: 'The official installer sets up bob CLI, bob-mcp.py, bob-live, and the local bob agent skill.',
    'zh-CN': '官方安装脚本会一并安装 bob CLI、bob-mcp.py、bob-live 以及本地 bob Agent Skill。',
  },
};

const LOG_LIMIT = 2000;

export function missingBobError() {
  return Error(
    [
      'Local Bob CLI is not installed (or not found in PATH).',
      `macOS / Linux: ${INSTALL_GUIDE.unix}`,
      `Windows (PowerShell): ${INSTALL_GUIDE.windows}`,
      `Releases & docs: ${INSTALL_GUIDE.releases}`,
      'If already installed in a custom path, set it under OhMyGame Settings › Plugins › Bob.',
    ].join('\n'),
  );
}

function parseJsonReport(raw) {
  const text = String(raw || '').trim();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    const lines = text.split(/\r?\n/).reverse();
    for (const line of lines) {
      const s = line.trim();
      if (s.startsWith('{') && s.endsWith('}')) {
        try {
          return JSON.parse(s);
        } catch {}
      }
    }
    return null;
  }
}

async function safeWhich(host, name) {
  try {
    return (await host.which(name)) || null;
  } catch {
    host.signal?.throwIfAborted();
    return null;
  }
}

async function invoke(host, program, args, { cwd, env, timeoutMs = 120000 } = {}) {
  const res = await host.run(program, args, {
    timeoutMs,
    progress: false,
    ...(cwd ? { cwd } : {}),
    ...(env ? { env } : {}),
  });
  host.signal?.throwIfAborted();
  return res;
}

export async function detectRuntime(host) {
  const [bobPath, mcpPath, livePath, pythonPath] = await Promise.all([
    safeWhich(host, 'bob'),
    safeWhich(host, 'bob-mcp'),
    safeWhich(host, 'bob-live'),
    safeWhich(host, 'python3'),
  ]);

  let version = null;
  let devices = null;
  let runError = null;
  if (bobPath) {
    try {
      const v = await invoke(host, 'bob', ['version'], { timeoutMs: 15000 });
      if (v.exitCode === 0) {
        version = (v.stdout || v.output || '').trim().split(/\r?\n/)[0] || null;
      } else {
        runError = (v.stderr || v.stdout || '').trim().slice(-400) || `exit ${v.exitCode}`;
      }
    } catch (e) {
      host.signal?.throwIfAborted();
      runError = String(e?.message || e).slice(0, 400);
    }
    if (!runError) {
      try {
        const d = await invoke(host, 'bob', ['devices'], { timeoutMs: 15000 });
        if (d.exitCode === 0) {
          devices = (d.stdout || '').trim().split(/\r?\n/).filter(Boolean);
        }
      } catch {
        host.signal?.throwIfAborted();
      }
    }
  }

  return {
    installed: !!bobPath && !runError,
    bobPath,
    version,
    devices,
    mcpPath,
    livePath,
    pythonPath,
    runError,
    install: INSTALL_GUIDE,
  };
}

export function mcpServerConfig(rt, workDir, timeoutMs = 120000) {
  if (!rt?.bobPath || !rt?.mcpPath) return null;
  const env = { BOB: rt.bobPath, ...(workDir ? { BOB_MCP_DIR: workDir } : {}) };
  if (rt.mcpPath.toLowerCase().endsWith('.py')) {
    if (!rt.pythonPath) return null;
    return { program: 'python3', args: [rt.mcpPath], env, timeoutMs };
  }
  return { program: 'bob-mcp', args: [], env, timeoutMs };
}

export async function probeMcp(host, rt) {
  const workDir = host.project || host.data;
  const cfg = mcpServerConfig(rt, workDir, 12000);
  if (!cfg) {
    return {
      kind: 'missing',
      path: rt?.mcpPath || null,
      tools: [],
      ...(rt?.mcpPath?.toLowerCase().endsWith('.py') && !rt?.pythonPath ? { error: 'python3 not found' } : {}),
    };
  }
  try {
    const list = await host.mcp(cfg, 'tools/list');
    return {
      kind: 'local',
      path: rt.mcpPath,
      tools: (list?.tools || []).map(t => t.name),
    };
  } catch (e) {
    host.signal?.throwIfAborted();
    return {
      kind: 'unavailable',
      path: rt.mcpPath,
      tools: [],
      error: String(e?.message || e).slice(0, 400),
    };
  }
}

export async function spec(host, topic) {
  const rt = await detectRuntime(host);
  if (!rt.installed) throw missingBobError();
  const cleanTopic = topic ? String(topic).trim() : '';
  const cfg = mcpServerConfig(rt, host.project || host.data, 30000);
  if (cfg) {
    try {
      const r = await host.mcp(cfg, 'tools/call', {
        name: 'spec',
        arguments: cleanTopic ? { topic: cleanTopic } : {},
      });
      const text = r?.content?.find(c => c.type === 'text')?.text;
      if (!r?.isError && text) return text;
    } catch {
      host.signal?.throwIfAborted();
    }
  }
  const args = ['spec', ...(cleanTopic ? cleanTopic.split(/\s+/).filter(Boolean) : [])];
  const res = await invoke(host, 'bob', args, { timeoutMs: 30000 });
  if (res.exitCode !== 0) {
    throw Error((res.stderr || res.stdout || res.output || 'bob spec failed').trim().slice(-LOG_LIMIT));
  }
  return (res.stdout || '').trim();
}

function summarizeBobReport(report) {
  const partsObj = report?.parts || {};
  const entries = Object.entries(partsObj);
  const leakyParts = [];
  let volume = 0;
  let allWatertight = true;
  const partsReport = {};
  for (const [partName, p] of entries) {
    if (Number.isFinite(p?.volume)) volume += p.volume;
    if (p?.watertight === false) {
      allWatertight = false;
      leakyParts.push({
        name: partName,
        boundary_edges: p.boundary_edges ?? 0,
        non_manifold_edges: p.non_manifold_edges ?? 0,
        open_at: p.open_at ?? null,
      });
    }
  }
  for (const [partName, p] of entries.slice(0, 60)) {
    partsReport[partName] = {
      faces: p.faces ?? null,
      tris: p.tris ?? null,
      watertight: p.watertight !== false,
      components: p.components ?? 1,
      genus: p.genus ?? 0,
      volume: Number.isFinite(p.volume) ? +p.volume.toFixed(5) : null,
      material: p.material || null,
      ...(p.watertight === false
        ? {
            boundary_edges: p.boundary_edges ?? 0,
            non_manifold_edges: p.non_manifold_edges ?? 0,
            open_at: p.open_at ?? null,
          }
        : {}),
    };
  }
  return {
    watertight: allWatertight,
    leakyParts,
    volume: +volume.toFixed(5),
    warnings: Array.isArray(report?.warnings) ? report.warnings.slice(0, 40) : [],
    log: Array.isArray(report?.log) ? report.log.slice(0, 30) : [],
    renderInfo: report?.render || null,
    elapsedMs: Number.isFinite(report?.elapsed_ms) ? Math.round(report.elapsed_ms) : null,
    reportedParts: entries.length,
    partsReport,
  };
}

function isAnimatedScript(code) {
  return /\b(frames\s*=\s*(?!1\b)\d+|clips\s*\()/.test(code);
}

function validateSize(size) {
  const s = String(size || '640x480').trim();
  if (!/^\d{2,4}x\d{2,4}$/.test(s)) throw Error('size must look like 640x480');
  return s;
}

export async function build(
  host,
  code,
  { size = '640x480', spp = 16, fast = false, merge = false, strict = true } = {},
) {
  if (!code || !code.trim() || Buffer.byteLength(code, 'utf8') > 500000) {
    throw Error('Expected 1–500000 bytes of Bob-Pipe script');
  }
  const rt = await detectRuntime(host);
  if (!rt.installed) throw missingBobError();
  const safeSize = validateSize(size);
  const safeSpp = Math.max(1, Math.min(256, Number.isInteger(spp) ? spp : 16));
  const dir = await fs.mkdtemp(path.join(host.data, 'build-'));
  const file = name => path.join(dir, name);
  const cwd = host.project || dir;

  try {
    await fs.writeFile(file('model.pipe'), code, 'utf8');
    const animated = isAnimatedScript(code);
    const common = [
      'eval',
      '--json',
      '--full',
      merge ? '--merge' : '--scene',
      ...(strict ? [] : ['--no-strict']),
    ];

    host.progress(`Bob · ${rt.version || 'local'} · Building GLB + 3-view`, 0.25);
    let evalArgs = [
      ...common,
      '--out',
      file('model.glb'),
      '--draw',
      file('drawing.svg'),
    ];
    if (!animated) {
      evalArgs.push(
        '--render',
        file('preview.png'),
        '--size',
        safeSize,
        '--spp',
        String(safeSpp),
        ...(fast ? ['--fast'] : []),
      );
    }
    evalArgs.push(file('model.pipe'));

    const res = await invoke(host, 'bob', evalArgs, { cwd, timeoutMs: 300000 });
    const report = parseJsonReport(res.stdout);
    if (res.exitCode !== 0 || report?.ok === false) {
      const msg = report?.error || (res.stderr || res.stdout || res.output || 'Bob build failed').trim();
      throw Error(msg.slice(-LOG_LIMIT));
    }

    let renderReport = report;
    if (animated) {
      host.progress('Bob · Rendering preview frame', 0.65);
      const r2 = await invoke(
        host,
        'bob',
        [
          'eval',
          '--json',
          '--scene',
          '--render',
          file('preview.png'),
          '--frames',
          '1',
          '--size',
          safeSize,
          '--spp',
          String(safeSpp),
          ...(fast ? ['--fast'] : []),
          file('model.pipe'),
        ],
        { cwd, timeoutMs: 300000 },
      );
      const parsed2 = parseJsonReport(r2.stdout);
      if (r2.exitCode === 0 && parsed2?.ok !== false) renderReport = parsed2;
    }

    const glb = await fs.readFile(file('model.glb'));
    let png = null;
    try {
      png = await fs.readFile(file('preview.png'));
    } catch {}
    let svg = null;
    try {
      svg = await fs.readFile(file('drawing.svg'));
    } catch {}

    const glbStats = inspect(glb, { lenient: !strict });
    const summary = summarizeBobReport(report);
    if (animated && renderReport?.render) summary.renderInfo = renderReport.render;

    const stats = {
      ...glbStats,
      ...summary,
      runtime: 'local',
      version: rt.version || 'bob',
      hasDrawing: !!svg,
      hasRender: !!png,
      merged: !!merge,
    };
    return { glb, png, svg, stats };
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

export async function renderScript(
  host,
  code,
  { view = 'auto', size, spp, preview = false, fast = false, frames, fps, format = 'png' } = {},
) {
  const rt = await detectRuntime(host);
  if (!rt.installed) throw missingBobError();
  const ext = format === 'gif' ? 'gif' : 'png';
  const dir = await fs.mkdtemp(path.join(host.data, 'render-'));
  const scriptFile = path.join(dir, 'scene.pipe');
  const outFile = path.join(dir, `render.${ext}`);
  const cwd = host.project || dir;

  try {
    let source = code;
    if (view && view !== 'auto') {
      if (!['iso', 'front', 'back', 'left', 'right', 'top'].includes(view)) {
        throw Error('Invalid view preset');
      }
      source = `${code}\nrender(view="${view}")\n`;
    }
    await fs.writeFile(scriptFile, source, 'utf8');

    const args = ['eval', '--json', '--scene', '--render', outFile];
    if (preview) args.push('--preview');
    if (fast) args.push('--fast');
    if (size) args.push('--size', validateSize(size));
    if (spp != null) args.push('--spp', String(Math.max(1, Math.min(256, Math.round(spp)))));
    if (frames != null) args.push('--frames', String(Math.max(1, Math.min(240, Math.round(frames)))));
    if (fps != null) args.push('--fps', String(Math.max(1, Math.min(120, Number(fps)))));
    args.push(scriptFile);

    host.progress(`Bob · Rendering ${ext.toUpperCase()}${view !== 'auto' ? ' (' + view + ')' : ''}`, 0.3);
    const res = await invoke(host, 'bob', args, { cwd, timeoutMs: 600000 });
    const report = parseJsonReport(res.stdout);
    if (res.exitCode !== 0 || report?.ok === false) {
      const msg = report?.error || (res.stderr || res.stdout || res.output || 'Bob render failed').trim();
      throw Error(msg.slice(-LOG_LIMIT));
    }

    let finalPath = outFile;
    if (ext === 'png' && Array.isArray(report?.written)) {
      const firstPng = report.written.find(w => String(w).toLowerCase().endsWith('.png'));
      if (firstPng) finalPath = path.isAbsolute(firstPng) ? firstPng : path.resolve(cwd, firstPng);
    }
    const bytes = await fs.readFile(finalPath);
    return { bytes, ext, report };
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

export async function exportFormat(host, code, format, { merge = false } = {}) {
  const allowed = ['stl', 'obj', '3mf', 'step', 'usdz', 'svg'];
  const fmt = String(format || '').toLowerCase();
  if (!allowed.includes(fmt)) throw Error(`Unsupported format: ${format}. Use ${allowed.join(', ')}`);
  const rt = await detectRuntime(host);
  if (!rt.installed) throw missingBobError();
  const dir = await fs.mkdtemp(path.join(host.data, 'export-'));
  const scriptFile = path.join(dir, 'model.pipe');
  const outFile = path.join(dir, `model.${fmt}`);
  const cwd = host.project || dir;

  try {
    await fs.writeFile(scriptFile, code, 'utf8');
    const args = ['eval', '--json', merge ? '--merge' : '--scene'];
    if (fmt === 'svg') args.push('--draw', outFile);
    else args.push('--out', outFile);
    args.push(scriptFile);
    host.progress(`Bob · Exporting ${fmt.toUpperCase()}`, 0.3);
    const res = await invoke(host, 'bob', args, { cwd, timeoutMs: 300000 });
    const report = parseJsonReport(res.stdout);
    if (res.exitCode !== 0 || report?.ok === false) {
      const msg = report?.error || (res.stderr || res.stdout || res.output || `Bob ${fmt} export failed`).trim();
      throw Error(msg.slice(-LOG_LIMIT));
    }
    const bytes = await fs.readFile(outFile);
    return { bytes, ext: fmt, report };
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

export async function inspectMeshFile(host, absPath, relPath, rawBytes) {
  const lower = relPath.toLowerCase();
  const isGlb = lower.endsWith('.glb');
  let baseStats = null;
  if (isGlb) {
    baseStats = inspect(rawBytes, { lenient: true });
  }

  const rt = await detectRuntime(host);
  if (!rt.installed) {
    if (isGlb) {
      return { ...baseStats, runtime: 'glb-parser', bobInstalled: false };
    }
    throw missingBobError();
  }

  const cfg = mcpServerConfig(rt, host.project || host.data, 30000);
  if (cfg && !isGlb) {
    try {
      const r = await host.mcp(cfg, 'tools/call', {
        name: 'inspect',
        arguments: { path: relPath, cwd: host.project || host.data },
      });
      const text = r?.content?.find(c => c.type === 'text')?.text;
      if (!r?.isError && text) {
        const parsed = parseJsonReport(text);
        if (parsed) return { ...parsed, runtime: 'local-mcp', version: rt.version };
        return { text, runtime: 'local-mcp', version: rt.version };
      }
    } catch {
      host.signal?.throwIfAborted();
    }
  }

  try {
    const res = await invoke(host, 'bob', ['inspect', '--json', absPath], {
      cwd: host.project || host.data,
      timeoutMs: 30000,
    });
    const parsed = parseJsonReport(res.stdout);
    if (res.exitCode === 0 && parsed?.ok !== false) {
      const summary = summarizeBobReport(parsed);
      return {
        ...(baseStats || {}),
        ...summary,
        runtime: 'local',
        version: rt.version,
      };
    }
  } catch {
    host.signal?.throwIfAborted();
  }

  if (baseStats) return { ...baseStats, runtime: 'glb-parser', version: rt.version };
  throw Error(`Could not inspect ${relPath}`);
}
