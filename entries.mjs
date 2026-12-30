import path from 'node:path';
import { createHash } from 'node:crypto';
import { detectRuntime, probeMcp, spec, renderScript, inspectMeshFile, INSTALL_GUIDE } from './lib/runtime.mjs';
import { applyVersion, generate, exportOther, listAll, examples, projectInput, getVersion } from './lib/assets.mjs';

const str = { type: 'string', minLength: 1 };
const assetName = { ...str, pattern: '^[a-z0-9][a-z0-9_-]{0,63}$', description: 'Lowercase asset ID, e.g. harbor-lantern' };
const revProp = { ...str, description: 'Revision ID returned by bob_list or bob_generate' };
const budgetProp = { type: 'integer', minimum: 1, description: 'Optional triangle count budget' };
const fileProp = { ...str, description: 'Project-relative file path' };
const schema = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
const entry = (name, summary, inputSchema, run, opts = {}) => ({
  name,
  summary,
  input: inputSchema,
  run,
  scope: 'project',
  risk: 'read',
  ...opts,
});
const result = (data, text) => ({ data, text });

async function createCandidate(input, host) {
  const item = await generate(host, input);
  const wt = item.stats.watertight ? 'WT=ok' : `WT=NO (${item.stats.leakyParts?.length || 0} leaky)`;
  const warn = item.stats.warnings?.length ? ` · ${item.stats.warnings.length} warnings` : '';
  const budgetNote = item.overBudget ? ' · OVER BUDGET' : '';
  return result(
    item,
    `${item.dir}/preview.png · ${item.stats.triangles} tris · ${wt}${warn}${budgetNote}. Review before importing.`,
  );
}

export default [
  entry(
    'status',
    'Check local Bob CLI, bob-mcp server, bob-live, and render devices. Returns official install commands when missing.',
    schema({}),
    async (_, host) => {
      const rt = await detectRuntime(host);
      const mcp = rt.installed ? await probeMcp(host, rt) : { kind: 'missing', tools: [] };
      const data = { ...rt, mcp, install: INSTALL_GUIDE };
      if (!rt.installed) {
        const text = [
          'Bob CLI not installed.',
          `Install (macOS / Linux): ${INSTALL_GUIDE.unix}`,
          `Install (Windows): ${INSTALL_GUIDE.windows}`,
          `Repo: ${INSTALL_GUIDE.repo}`,
        ].join('\n');
        return result(data, text);
      }
      const devLine = rt.devices?.length ? ` · ${rt.devices[0].split(/\s+/)[0]}` : '';
      return result(data, `${rt.version || 'bob'}${devLine} · MCP ${mcp.kind}${rt.livePath ? ' · live' : ''}`);
    },
    { scope: 'global', examples: [{ input: {} }] },
  ),
  entry(
    'spec',
    'Read Bob-Pipe language reference or topic via local bob-mcp (preferred) or bob spec.',
    schema({
      topic: {
        type: 'string',
        description: 'Optional topic or command name(s): materials, scene, anim, rig, sculta, cli, all, gear, thread, bevel, ...',
      },
    }),
    async ({ topic }, host) => ({ text: await spec(host, topic) }),
    { scope: 'global' },
  ),
  entry(
    'generate',
    'Build an editable Bob candidate (.pipe, .glb, path-traced preview.png, 3-view drawing.svg) from script code or a built-in sample.',
    schema({
      name: assetName,
      code: { ...str, description: 'Complete self-contained Bob-Pipe script. Required unless using sample.' },
      sample: { type: 'string', enum: examples, description: 'Optional built-in sample script name' },
      budget: budgetProp,
      merge: { type: 'boolean', description: 'Merge all parts into one single-material GLB mesh' },
      fast: { type: 'boolean', description: 'Use fast raster preview instead of path tracing' },
      spp: { type: 'integer', minimum: 1, maximum: 256, description: 'Samples per pixel for preview render (default 16)' },
      size: { type: 'string', description: 'Preview size WxH (default 640x480)' },
    }),
    createCandidate,
    {
      risk: 'write',
      examples: [{ input: { name: 'brass-cube', code: 'cube = box(0.6,0.6,0.6,z0=0) | bevel(all,0.03,segs=2) | mat("brass")', budget: 500 } }],
    },
  ),
  entry(
    'export',
    'Rebuild a project .pipe as a reviewable candidate revision, or export stl/obj/3mf/step/usdz/svg directly.',
    schema(
      {
        file: fileProp,
        name: assetName,
        budget: budgetProp,
        format: { type: 'string', enum: ['glb', 'stl', 'obj', '3mf', 'step', 'usdz', 'svg'], description: 'Default glb creates a workbench candidate revision' },
        merge: { type: 'boolean' },
        fast: { type: 'boolean' },
        spp: { type: 'integer', minimum: 1, maximum: 256 },
        size: { type: 'string' },
      },
      ['file'],
    ),
    async (input, host) => {
      if (input.format && input.format !== 'glb') {
        const exported = await exportOther(host, input);
        return result(exported, `Exported ${exported.file} (${exported.bytes} bytes)`);
      }
      return createCandidate(input, host);
    },
    { risk: 'write', positional: ['file'], examples: [{ input: { file: 'models/lantern.pipe' } }] },
  ),
  entry(
    'render',
    'Path-trace or fast-render a project .pipe file or saved candidate revision to PNG or animated GIF.',
    schema({
      file: fileProp,
      name: assetName,
      revision: revProp,
      view: { type: 'string', enum: ['auto', 'iso', 'front', 'back', 'left', 'right', 'top'], default: 'auto' },
      size: { type: 'string', description: 'Render size WxH, e.g. 800x600' },
      spp: { type: 'integer', minimum: 1, maximum: 256 },
      preview: { type: 'boolean', description: 'Quick 400px 8spp preview' },
      fast: { type: 'boolean', description: 'Raster draft without ray tracing' },
      frames: { type: 'integer', minimum: 1, maximum: 240 },
      fps: { type: 'number', minimum: 1, maximum: 120 },
      format: { type: 'string', enum: ['png', 'gif'], default: 'png' },
    }),
    async (input, host) => {
      let code;
      let label;
      if (input.file) {
        const rel = projectInput(input.file);
        if (!rel.toLowerCase().endsWith('.pipe')) throw Error('Expected a .pipe script file');
        code = Buffer.from(await host.read(rel)).toString('utf8');
        label = path.posix.basename(rel, '.pipe');
      } else if (input.name && input.revision) {
        const ver = await getVersion(host, { name: input.name, revision: input.revision });
        code = ver.code.toString('utf8');
        label = input.name;
      } else {
        throw Error('Provide either file (.pipe) or name + revision');
      }
      const out = await renderScript(host, code, input);
      const saved = await host.save(`renders/${label}-${Date.now()}-${input.view || 'auto'}.${out.ext}`, out.bytes);
      return result(
        { file: saved, render: out.report?.render || null, warnings: out.report?.warnings || [] },
        `${saved}${out.report?.render ? ' · ' + out.report.render : ''}`,
      );
    },
    { risk: 'write', positional: ['file'] },
  ),
  entry(
    'inspect',
    'Inspect a project .glb/.stl/.obj/.3mf/.ply/.off file or a saved Bob candidate revision.',
    schema({ file: fileProp, name: assetName, revision: revProp }),
    async (input, host) => {
      if (input.file) {
        const rel = projectInput(input.file);
        const abs = path.join(host.project, rel);
        const raw = await host.read(rel);
        const stats = await inspectMeshFile(host, abs, rel, raw);
        return result(stats, JSON.stringify(stats));
      }
      if (!input.name || !input.revision) throw Error('Provide either file or name + revision');
      const { stats, meta } = await getVersion(host, { name: input.name, revision: input.revision });
      const merged = { ...meta.stats, ...stats, budget: meta.budget, exportBase: meta.exportBase ?? null };
      return result(merged, JSON.stringify(merged));
    },
  ),
  entry(
    'list',
    'List generated Bob candidates, revisions, and existing project .glb / .pipe models.',
    schema({}),
    async (_, host) => {
      const { items, files } = await listAll(host);
      const project = createHash('sha256').update(host.project).digest('hex').slice(0, 16);
      const lines = [];
      for (const i of items) {
        const wt = i.stats.watertight === false ? ` · ${i.leakyCount} leaky` : '';
        lines.push(`${i.name} ${i.revision} ${i.dir}${wt}`);
      }
      for (const f of files) {
        const tag = f.model && f.source ? ` (+${f.source})` : '';
        const tris = f.stats?.triangles ? ` · ${f.stats.triangles} tris` : '';
        lines.push(`${f.model || f.source}${tag}${tris}`);
      }
      return result({ items, files, project }, lines.join('\n') || 'No 3D models found in this project yet.');
    },
    { examples: [{ input: {} }] },
  ),
  entry(
    'import',
    'Import an approved Bob revision as paired .pipe and .glb into the game project. Set update only after user approval.',
    schema(
      {
        name: assetName,
        revision: revProp,
        folder: { ...str, description: 'Optional project-relative folder, default assets/models' },
        update: { type: 'boolean', default: false },
      },
      ['name', 'revision'],
    ),
    async (input, host) => {
      const pair = await applyVersion(host, input);
      return result(pair, `Imported ${pair.model} and ${pair.source}`);
    },
    { risk: 'write', examples: [{ input: { name: 'harbor-lantern', revision: '1767080000000-abcd1234' } }] },
  ),
];
