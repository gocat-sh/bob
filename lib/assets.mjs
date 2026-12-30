import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { build, exportFormat } from './runtime.mjs';
import { inspect } from './inspect.mjs';

const ROOT = '.ohmygame/media/plugins/bob';
const SKIP_DIRS = new Set(['node_modules', 'vendor', 'dist', 'build', 'out', 'target', 'coverage', '__pycache__']);
const HASH = b => createHash('sha256').update(b).digest('hex');
const ID_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const REV_RE = /^\d{13}-[a-f0-9]{8}$/;

export const examples = ['lantern', 'potion', 'campfire', 'anvil', 'chest', 'turret'];
const sampleFile = (name, ext) => new URL(`../assets/samples/${name}.${ext}`, import.meta.url);

function relative(file) {
  if (
    typeof file !== 'string' ||
    !file ||
    file.split('/').some(s => !s || s.startsWith('.') || s.trim() !== s || /[\\:\0*?"<>|]/.test(s))
  ) {
    throw Error('Use a relative project path, e.g. assets/models');
  }
  return file;
}

const STAGING_ROOT = '.ohmygame/';
export function projectInput(file) {
  if (typeof file !== 'string') throw Error('Expected a project-relative file');
  const input = file.replace(/^\.\//, '');
  if (!input.startsWith(STAGING_ROOT)) return relative(input);
  const staged = relative(input.slice(STAGING_ROOT.length));
  if (/^chats\//i.test(staged)) throw Error('Use a model file outside the chats directory');
  return input;
}

function validateDir(name, revision) {
  if (!ID_RE.test(name) || !REV_RE.test(revision)) throw Error('Invalid asset or revision');
  return `${ROOT}/${name}/${revision}`;
}

async function readJSON(host, file) {
  return JSON.parse(Buffer.from(await host.read(file)).toString('utf8'));
}

async function optional(host, file) {
  try {
    return Buffer.from(await host.read(file));
  } catch (e) {
    try {
      await fs.lstat(path.join(host.project, file));
    } catch (err) {
      if (err.code === 'ENOENT') return null;
    }
    throw e;
  }
}

async function binding(host, name) {
  const raw = await optional(host, `${ROOT}/${name}/import.json`);
  if (!raw) return null;
  const link = JSON.parse(raw.toString('utf8'));
  relative(link.base);
  return link;
}

async function scanProjectFiles(host, linkedBases) {
  const pairs = new Map();
  let scannedFiles = 0;
  const maxFiles = 60;
  const maxDepth = 6;

  async function walk(folder, depth) {
    if (depth > maxDepth || scannedFiles >= maxFiles) return;
    let entries = [];
    try {
      entries = await host.list(folder);
    } catch {
      return;
    }
    if (folder !== '.' && entries.includes('omg-plugin.json')) return;
    for (const entry of entries) {
      if (scannedFiles >= maxFiles) break;
      if (entry.startsWith('.')) continue;
      if (entry.endsWith('/')) {
        const dirName = entry.slice(0, -1);
        if (SKIP_DIRS.has(dirName)) continue;
        const next = folder === '.' ? dirName : `${folder}/${dirName}`;
        await walk(next, depth + 1);
        continue;
      }
      const lower = entry.toLowerCase();
      const isGlb = lower.endsWith('.glb');
      const isPipe = lower.endsWith('.pipe');
      if (!isGlb && !isPipe) continue;
      const rel = folder === '.' ? entry : `${folder}/${entry}`;
      const base = rel.slice(0, isGlb ? -4 : -5);
      let pair = pairs.get(base);
      if (!pair) {
        pair = { base, name: path.posix.basename(base), model: null, source: null };
        pairs.set(base, pair);
        scannedFiles++;
      }
      if (isGlb) pair.model = rel;
      if (isPipe) pair.source = rel;
    }
  }

  await walk('.', 0);

  const files = [];
  for (const pair of pairs.values()) {
    if (linkedBases.has(pair.base)) continue;
    let stats = null;
    if (pair.model) {
      try {
        const bytes = await host.read(pair.model);
        stats = inspect(bytes, { lenient: true });
      } catch {
        try {
          const st = await fs.stat(path.join(host.project, pair.model));
          stats = { triangles: 0, parts: 0, meshes: 0, materials: 0, bytes: st.size, size: [0, 0, 0], base: 0, clips: [] };
        } catch {
          continue;
        }
      }
    } else if (pair.source) {
      try {
        const st = await fs.stat(path.join(host.project, pair.source));
        stats = { triangles: 0, parts: 0, meshes: 0, materials: 0, bytes: st.size, size: [0, 0, 0], base: 0, clips: [] };
      } catch {
        continue;
      }
    }
    files.push({
      id: `file:${pair.base}`,
      name: pair.name,
      base: pair.base,
      model: pair.model,
      source: pair.source,
      external: !pair.source,
      stats,
    });
  }
  return files.sort((a, b) => a.base.localeCompare(b.base));
}

export async function list(host) {
  const items = [];
  let folders = [];
  try {
    folders = await host.list(ROOT);
  } catch (e) {
    try {
      await fs.stat(path.join(host.project, ROOT));
    } catch (err) {
      if (err.code === 'ENOENT') return [];
    }
    throw e;
  }

  for (const folder of folders) {
    const name = folder.slice(0, -1);
    if (!folder.endsWith('/') || !ID_RE.test(name)) continue;
    const linked = await binding(host, name);
    let subs = [];
    try {
      subs = await host.list(`${ROOT}/${name}`);
    } catch {
      continue;
    }
    for (const sub of subs) {
      if (!sub.endsWith('/') || !REV_RE.test(sub.slice(0, -1))) continue;
      const revision = sub.slice(0, -1);
      const dir = validateDir(name, revision);
      let meta;
      try {
        meta = await readJSON(host, `${dir}/metadata.json`);
      } catch {
        continue;
      }
      const { partsReport, warnings, log, leakyParts, ...stats } = meta.stats || {};
      items.push({
        name,
        revision,
        dir,
        stats,
        leakyCount: leakyParts?.length || 0,
        warningCount: warnings?.length || 0,
        budget: meta.budget ?? null,
        linked,
      });
    }
  }
  return items.sort((a, b) => b.revision.localeCompare(a.revision));
}

export async function listAll(host) {
  const items = await list(host);
  const linkedBases = new Set(items.map(i => i.linked?.base).filter(Boolean));
  const files = await scanProjectFiles(host, linkedBases);
  return { items, files };
}

export async function generate(host, input) {
  let { code, name, file, sample, budget, merge, fast, spp, size } = input;
  if ([code, file, sample].filter(Boolean).length !== 1) {
    throw Error('Specify exactly one source: code, file, or sample');
  }
  if (file) {
    file = projectInput(file);
    if (!file.toLowerCase().endsWith('.pipe')) throw Error('Expected a .pipe script file');
    code = Buffer.from(await host.read(file)).toString('utf8');
    name ??= path.posix.basename(file, path.extname(file)).toLowerCase().replace(/[^a-z0-9_-]/g, '-');
  }
  if (sample) {
    if (!examples.includes(sample)) throw Error(`Unknown sample: ${sample}`);
    code = await fs.readFile(sampleFile(sample, 'pipe'), 'utf8');
    name ??= sample;
  }
  if (!name || !ID_RE.test(name)) {
    throw Error('Use a lowercase asset ID like harbor-lantern');
  }

  const { stats, png, glb, svg } = await build(host, code, { size, spp, fast, merge });
  const revision = `${Date.now()}-${randomUUID().slice(0, 8)}`;
  const dir = validateDir(name, revision);
  const meta = {
    stats,
    budget: budget ?? null,
    sourceHash: HASH(code),
    modelHash: HASH(glb),
  };
  if (file && !file.startsWith(STAGING_ROOT) && path.posix.basename(file, '.pipe') === name) {
    const base = file.slice(0, -5);
    const existing = await optional(host, `${base}.glb`);
    meta.exportBase = base;
    meta.previous = existing ? HASH(existing) : null;
  }

  host.progress('Saving Bob revision', 0.88);
  await host.save(`${name}/${revision}/model.pipe`, code);
  await host.save(`${name}/${revision}/model.glb`, glb);
  if (png) await host.save(`${name}/${revision}/preview.png`, png);
  if (svg) await host.save(`${name}/${revision}/drawing.svg`, svg);
  await host.save(`${name}/${revision}/metadata.json`, JSON.stringify(meta));

  return {
    name,
    revision,
    dir,
    stats,
    budget: meta.budget,
    overBudget: !!budget && stats.triangles > budget,
  };
}

export async function exportOther(host, { file, format, merge }) {
  const rel = projectInput(file);
  if (!rel.toLowerCase().endsWith('.pipe')) throw Error('Expected a .pipe script file');
  const code = Buffer.from(await host.read(rel)).toString('utf8');
  const baseName = path.posix.basename(rel, path.extname(rel)).toLowerCase().replace(/[^a-z0-9_-]/g, '-');
  const { bytes, ext, report } = await exportFormat(host, code, format, { merge });
  const saved = await host.save(`exports/${baseName}-${Date.now()}.${ext}`, bytes);
  return { file: saved, format: ext, bytes: bytes.length, warnings: report?.warnings || [] };
}

export async function getVersion(host, { name, revision }) {
  const dir = validateDir(name, revision);
  const meta = await readJSON(host, `${dir}/metadata.json`);
  const glb = Buffer.from(await host.read(`${dir}/model.glb`));
  const code = Buffer.from(await host.read(`${dir}/model.pipe`));
  if (HASH(code) !== meta.sourceHash || HASH(glb) !== meta.modelHash) {
    throw Error('Revision changed on disk. Rebuild before importing.');
  }
  const stats = inspect(glb, { lenient: true });
  return { dir, meta, glb, code, stats };
}

const importing = new Set();
export async function applyVersion(host, input) {
  const { name, revision, folder, update } = input;
  const { meta, glb, code } = await getVersion(host, { name, revision });
  const key = `${host.project}/${name}`;
  if (importing.has(key)) throw Error('An import is already in progress');
  importing.add(key);
  try {
    const link = await binding(host, name);
    const base = relative(folder ? `${relative(folder)}/${name}` : (link?.base ?? meta.exportBase ?? `assets/models/${name}`));
    if (path.posix.basename(base) !== name) throw Error('Mismatched asset name');
    const source = `${base}.pipe`;
    const model = `${base}.glb`;
    const oldCode = await optional(host, source);
    const oldModel = await optional(host, model);
    if (oldCode || oldModel) {
      if (!update) throw Error('Confirm update to replace the existing asset pair.');
      const sameExport =
        meta.exportBase === base &&
        oldCode &&
        HASH(oldCode) === meta.sourceHash &&
        (oldModel ? HASH(oldModel) : null) === meta.previous;
      const managed =
        link?.base === base &&
        oldCode &&
        oldModel &&
        HASH(oldCode) === link.sourceHash &&
        HASH(oldModel) === link.modelHash;
      if (!managed && !sameExport) {
        throw Error('Unrelated or externally changed files. Re-export the source or choose another folder.');
      }
    }
    const record = { base, revision, sourceHash: meta.sourceHash, modelHash: meta.modelHash };
    const written = [];
    try {
      for (const [target, data, old] of [
        [source, code, oldCode],
        [model, glb, oldModel],
      ]) {
        host.signal?.throwIfAborted();
        await host.write(target, data);
        written.push({ target, old, data });
      }
      await host.write(`${ROOT}/${name}/import.json`, JSON.stringify(record));
    } catch (err) {
      for (const { target, old, data } of written.reverse()) {
        if (old) await host.write(target, old);
        else if (HASH(await host.read(target)) === HASH(data)) {
          await fs.unlink(path.join(host.project, target));
        }
      }
      throw err;
    }
    return { source, model, name, revision };
  } finally {
    importing.delete(key);
  }
}
