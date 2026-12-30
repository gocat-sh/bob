import samples from './samples.js';
import { createViewer } from './viewer.js';

const zh = (document.documentElement.lang || '').toLowerCase().startsWith('zh');
const INSTALL_UNIX = 'curl -fsSL https://raw.githubusercontent.com/bndrwe/bob/main/tools/install.sh | sh';
const INSTALL_WIN = 'irm https://raw.githubusercontent.com/bndrwe/bob/main/tools/install.ps1 | iex';

const t = zh
  ? {
      solid: '材质', wire: '线框', render: '渲染', plan: '三视图',
      gridTip: '切换地面网格', homeTip: '重置视角', playTip: '播放/暂停动画',
      hintOrbit: '拖动旋转 · 滚轮缩放',
      hintRender: 'Bob 路径追踪预览图',
      hintPlan: '前视 · 右视 · 顶视正交工程图',
      hintStill: '静态预览（WebGL2 不可用）',
      hintNoGlb: '尚未构建 GLB，点击「构建候选版本」生成预览',
      checking: '检测 Bob…',
      installPill: '未安装 Bob · 点击引导',
      localCli: (v, mcp) => `${v || 'Bob'}${mcp ? ' · MCP' : ' · CLI'}`,
      installTitle: '未检测到本地 Bob CLI',
      installDesc: '当前可浏览内置示例；生成新模型前请安装官方 Bob（含 MCP 与 Skill）。',
      installGuideBtn: '安装引导',
      recheckBtn: '重新检测',
      setupHeading: '本地 Bob 环境与安装引导',
      setupDesc: '本插件优先使用本机 Bob CLI、bob-mcp.py 服务与本地 Bob Skill。',
      envCli: 'Bob CLI',
      envMcp: 'Bob MCP (bob-mcp.py)',
      envLive: 'Bob Live 实时预览',
      envSkill: '本地 Bob Skill',
      envInstalled: '已安装',
      envMissing: '未安装',
      envUnavailable: '不可用',
      envSkillNote: '由官方脚本自动安装',
      cmdUnixLabel: 'macOS / Linux 一键安装',
      cmdWinLabel: 'Windows (PowerShell) 一键安装',
      copyCmd: '复制',
      cmdCopied: '已复制安装命令',
      cmdCopyFail: '请选中命令手动复制',
      setupNote: '仓库地址：https://github.com/Bndrwe/bob 。若已安装在自定义目录，可在 OhMyGame 设置 › 插件 › Bob 中手动指定路径。',
      close: '关闭',
      sampleEyebrow: '内置示例', candidateEyebrow: '候选版本',
      importedEyebrow: '已导入项目', olderEyebrow: '历史版本',
      filePairEyebrow: '项目模型', fileGlbEyebrow: '项目 GLB', fileSourceEyebrow: 'Bob 源稿',
      tris: '三角面', parts: '部件', mats: '材质', weight: '大小',
      clean: '封闭实体', leaky: n => `${n} 个破面部件`, warnings: n => `${n} 条警告`, overBudget: '超出预算',
      editableFile: '可编辑 .pipe', externalGlb: '外部 GLB',
      chat: '发到聊天修改', applySample: '导入项目', applyImport: '导入项目',
      applyUpdate: '更新原路径', applyRestore: '恢复此版本', applyReimport: '重新导入',
      applyExport: '构建候选版本', applyRemix: '用 Bob 重建',
      library: '资产库', mine: n => `项目 (${n})`, demos: n => `示例 (${n})`,
      emptyMine: '项目暂无 3D 模型，复制这条提示词到聊天试试。',
      starterPrompts: [
        '用 Bob 建模一盏带黄铜骨架、玻璃罩和暖光烛火的港口提灯，路径追踪渲染预览并报面数。',
        '用 Bob 的 revolve() 做一个发光蓝绿色药水瓶，带木塞和红色火漆封口，给我看渲染图。',
        '用 Bob 的 gear() 做一个可旋转的黄铜发条炮塔，把炮塔头部设为 Head 分组并指定旋转轴心。',
        '用 Bob 做一个营地篝火，包含石块围圈、交叉木柴和多层火焰，确保所有部件封闭。',
        '用 Bob 做一个带铰链 Lid 分组的胡桃木宝箱，配黄铜包边和发光锁芯，先给我看 3D 预览和三视图。',
        '用 Bob 做一套低多边形木桶与酒杯道具，检查地面基准 Y=0、总体积和三角面数。',
        '用 Bob 做一座铁匠铺铁砧，下面配铁箍橡木砧墩，用路径追踪渲染出金属倒角反光。',
        '用 Bob 做一个带骨骼动画的简单机械小鸟，输出 idle 和 flap 两段动作 GLB。',
      ],
      copyPrompt: '复制提示词', shufflePrompt: '随机换一条',
      promptCopied: '已复制', promptCopyFailed: '请选中文字手动复制',
      attached: name => `已发送到聊天：${name}`,
      attachFail: '无法附加到聊天',
      importedMsg: (m, s) => `已导入 ${m} 与 ${s}`,
      exportedMsg: name => `已构建 ${name} 的新候选版本，可切换渲染/三视图检查后更新原路径。`,
      generating: '正在调用本地 Bob 构建…',
      importing: '正在写入项目文件…',
      loadError: '加载模型失败',
      latestTag: '最新', liveTag: '当前线上',
      dialogImport: '导入到游戏项目', dialogUpdate: '更新项目资产', dialogRestore: '恢复历史版本',
      dialogDescNew: '将同时写入可编辑的 .pipe 源稿与运行时 .glb 模型。',
      dialogDescReplace: '确认后将更新原路径文件，游戏中的 GLB 引用无需修改。',
      folderLabel: '目标目录（相对于项目根目录）', folderHint: '例如 assets/models 或 models',
      overwriteLabel: '确认覆盖已有路径的 .pipe 与 .glb 文件',
      cancel: '取消', commitImport: '确认导入', commitUpdate: '确认更新', commitRestore: '确认恢复',
      wtOk: '✓ 所有部件封闭流形校验通过 (WT=ok)',
      wtFail: n => `⚠ 检测到 ${n} 个非封闭部件 (WT=NO)`,
      volLine: v => `总体积：${v.toFixed(4)} m³`,
      grounding: y => `底面基准：Y = ${y.toFixed(3)} m`,
      meshSummary: (m, p) => `网格与部件：${m} 份网格 · ${p} 个实例部件`,
      clipsLine: cs => `动画片段：${cs.join(', ')}`,
      budgetLine: (cur, max) => `三角面预算：${cur.toLocaleString()} / ${max.toLocaleString()}${cur > max ? '（已超出）' : '（符合）'}`,
      runtimeLine: v => `构建引擎：本地 ${v}`,
      renderLine: r => `路径追踪：${r}`,
      linkedLine: base => `已绑定路径：${base}.glb`,
      fileModelLine: p => `模型文件：${p}`,
      fileSourceLine: p => `源稿文件：${p}`,
      filePairTip: '检测到项目中的 .pipe 源稿，点击「构建候选版本」可生成 GLB、路径追踪图、三视图并校验封闭性。',
      fileExternalTip: '这是项目现有的外部 .glb 模型（暂无 .pipe 源稿）。可发到聊天参考尺寸，或点击「用 Bob 重建」生成可编辑版本。',
      warningsHeader: '引擎警告：',
      leakyHeader: '非封闭部件：',
      sampleNote: '内置示例随插件附带，导入后会在项目中生成可编辑 .pipe 源稿与 .glb 模型。',
      dragPrompt: (name, path) => `请帮我修改 Bob 3D 资产「${name}」${path ? `（${path}）` : ''}：`,
      remixPrompt: (name, path, dims) => `请参考项目现有的 3D 模型「${name}」（${path}，尺寸约 ${dims}），用 Bob 重建一个封闭可编辑的 .pipe 版本：`,
      sampleNames: {
        lantern: '港口提灯', potion: '炼金药瓶', campfire: '营地篝火',
        anvil: '铁匠铁砧', chest: '黄铜宝箱', turret: '发条炮塔',
      },
      sampleShort: {
        lantern: '提灯', potion: '药瓶', campfire: '篝火',
        anvil: '铁砧', chest: '宝箱', turret: '炮塔',
      },
    }
  : {
      solid: '3D', wire: 'Wire', render: 'Render', plan: 'Plan',
      gridTip: 'Toggle ground grid', homeTip: 'Reset camera', playTip: 'Play/pause animation',
      hintOrbit: 'Drag to orbit · Scroll to zoom',
      hintRender: 'Bob path-traced studio render',
      hintPlan: 'Front · Right · Top orthographic blueprint',
      hintStill: 'Still preview (WebGL2 unavailable)',
      hintNoGlb: 'No GLB yet — click Build Revision to generate preview',
      checking: 'Checking Bob…',
      installPill: 'Install Bob…',
      localCli: (v, mcp) => `${v || 'Bob'}${mcp ? ' · MCP' : ' · CLI'}`,
      installTitle: 'Local Bob CLI not found',
      installDesc: 'Browse built-in samples now; install Bob locally (includes MCP & skill) to build new assets.',
      installGuideBtn: 'Setup Guide',
      recheckBtn: 'Re-check',
      setupHeading: 'Local Bob Setup & Guide',
      setupDesc: 'This plugin prefers your local Bob CLI, bob-mcp.py server, and local Bob skill.',
      envCli: 'Bob CLI',
      envMcp: 'Bob MCP (bob-mcp.py)',
      envLive: 'Bob Live preview',
      envSkill: 'Local Bob Skill',
      envInstalled: 'Installed',
      envMissing: 'Not found',
      envUnavailable: 'Unavailable',
      envSkillNote: 'Bundled by installer',
      cmdUnixLabel: 'macOS / Linux installer',
      cmdWinLabel: 'Windows (PowerShell) installer',
      copyCmd: 'Copy',
      cmdCopied: 'Copied install command',
      cmdCopyFail: 'Select the command to copy it manually',
      setupNote: 'Repository: https://github.com/Bndrwe/bob . If installed in a custom directory, set it under OhMyGame Settings › Plugins › Bob.',
      close: 'Close',
      sampleEyebrow: 'Built-in sample', candidateEyebrow: 'Candidate',
      importedEyebrow: 'Imported', olderEyebrow: 'Revision',
      filePairEyebrow: 'Project model', fileGlbEyebrow: 'Project GLB', fileSourceEyebrow: 'Bob source',
      tris: 'Triangles', parts: 'Parts', mats: 'Materials', weight: 'Size',
      clean: 'Watertight', leaky: n => `${n} leaky`, warnings: n => `${n} warnings`, overBudget: 'Over budget',
      editableFile: 'Editable .pipe', externalGlb: 'Project GLB',
      chat: 'Edit in Chat', applySample: 'Import to Game', applyImport: 'Import to Game',
      applyUpdate: 'Update Path', applyRestore: 'Restore Version', applyReimport: 'Re-import',
      applyExport: 'Build Revision', applyRemix: 'Remix in Bob',
      library: 'Assets', mine: n => `Project (${n})`, demos: n => `Samples (${n})`,
      emptyMine: 'No project models yet. Try this prompt in chat.',
      starterPrompts: [
        'Use Bob to model a watertight harbor lantern with a brass frame, glass panes, and warm candle glow. Path-trace a preview and report the triangle count.',
        'Use Bob revolve() to craft a glowing turquoise alchemist flask with a cork stopper and wax seal. Show me the rendered shot.',
        'Use Bob gear() to build a clockwork brass turret with a grouped Head pivot and twin barrels. Preview it in 3D.',
        'Use Bob to build a campfire ring with mossy instanced stones, crossed walnut logs, and layered flames. Keep every part watertight.',
        'Use Bob to model a walnut treasure chest with a hinged Lid group, brass corner straps, and glowing clasp. Show me the render and 3-view plan.',
        'Use Bob to build a low-poly barrel and mug prop set, grounded at Y=0, and report volume and triangle count.',
        'Use Bob to craft a forged steel blacksmith anvil on an iron-banded oak stump. Render it to show the metallic bevels.',
        'Use Bob to model a rigged mechanical bird with idle and flap animation clips exported in GLB.',
      ],
      copyPrompt: 'Copy prompt', shufflePrompt: 'Shuffle prompt',
      promptCopied: 'Copied', promptCopyFailed: 'Select the prompt to copy it manually',
      attached: name => `Sent ${name} to chat`,
      attachFail: 'Could not attach to chat',
      importedMsg: (m, s) => `Imported ${m} and ${s}`,
      exportedMsg: name => `Built a new candidate for ${name}. Review in Render/Plan views before updating.`,
      generating: 'Building with local Bob…',
      importing: 'Writing project files…',
      loadError: 'Could not load model',
      latestTag: 'Latest', liveTag: 'Live',
      dialogImport: 'Import into game', dialogUpdate: 'Update game asset', dialogRestore: 'Restore version',
      dialogDescNew: 'Writes both the editable .pipe source and the runtime .glb model.',
      dialogDescReplace: 'Updates the existing path in place so game references stay unchanged.',
      folderLabel: 'Target folder (project-relative)', folderHint: 'e.g. assets/models or models',
      overwriteLabel: 'Confirm replacing existing .pipe and .glb files',
      cancel: 'Cancel', commitImport: 'Import', commitUpdate: 'Update', commitRestore: 'Restore',
      wtOk: '✓ All parts passed watertight check (WT=ok)',
      wtFail: n => `⚠ ${n} non-watertight part(s) (WT=NO)`,
      volLine: v => `Total volume: ${v.toFixed(4)} m³`,
      grounding: y => `Grounding: base Y = ${y.toFixed(3)} m`,
      meshSummary: (m, p) => `Meshes & parts: ${m} meshes · ${p} scene parts`,
      clipsLine: cs => `Animation clips: ${cs.join(', ')}`,
      budgetLine: (cur, max) => `Triangle budget: ${cur.toLocaleString()} / ${max.toLocaleString()}${cur > max ? ' (over)' : ' (within)'}`,
      runtimeLine: v => `Engine: local ${v}`,
      renderLine: r => `Render: ${r}`,
      linkedLine: base => `Linked path: ${base}.glb`,
      fileModelLine: p => `Model file: ${p}`,
      fileSourceLine: p => `Source file: ${p}`,
      filePairTip: 'Editable .pipe source found. Click Build Revision to compile GLB, path-traced render, 3-view SVG plan, and watertight checks.',
      fileExternalTip: 'Existing project .glb without a .pipe source yet. Send to chat as reference or click Remix in Bob to build an editable version.',
      warningsHeader: 'Warnings:',
      leakyHeader: 'Non-watertight parts:',
      sampleNote: 'Bundled showcase sample. Importing writes editable .pipe source and .glb into your game.',
      dragPrompt: (name, path) => `Edit Bob 3D asset "${name}"${path ? ` (${path})` : ''}: `,
      remixPrompt: (name, path, dims) => `Reference existing 3D model "${name}" (${path}, size ~${dims}) and rebuild an editable watertight .pipe version with Bob: `,
      sampleNames: {
        lantern: 'Harbor Lantern', potion: 'Alchemist Flask', campfire: 'Campfire Ring',
        anvil: 'Forge Anvil', chest: 'Brass Chest', turret: 'Clockwork Turret',
      },
      sampleShort: {
        lantern: 'Lantern', potion: 'Flask', campfire: 'Campfire',
        anvil: 'Anvil', chest: 'Chest', turret: 'Turret',
      },
    };

function makePlaceholderThumb(label, accent) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
    <rect width="120" height="120" fill="#f2ece5"/>
    <path d="M60 22 92 39V75L60 92 28 75V39Z" fill="${accent}" opacity=".16"/>
    <path d="M60 22 92 39 60 56 28 39Z" fill="${accent}" opacity=".86"/>
    <path d="M28 42 58 58V90L28 74Z" fill="${accent}" opacity=".45"/>
    <path d="M62 58 92 42V74L62 90Z" fill="${accent}" opacity=".68"/>
    <rect x="34" y="96" width="52" height="16" rx="8" fill="#573a28" opacity=".14"/>
    <text x="60" y="108" text-anchor="middle" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="10" font-weight="700" fill="#573a28">${label}</text>
  </svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

const THUMB_GLB = makePlaceholderThumb('GLB', '#c2511a');
const THUMB_PIPE = makePlaceholderThumb('PIPE', '#9e3510');

const $ = id => document.getElementById(id);
const sceneEl = $('scene');
const stillEl = $('still');
const planWrapEl = $('plan-wrap');
const planEl = $('plan');
const modesEl = $('modes');
const playBtn = $('play-btn');
const playIcon = $('play-icon');
const gridBtn = $('grid');
const homeBtn = $('home');
const hintEl = $('hint');
const engineEl = $('engine');
const installBannerEl = $('install-banner');
const envChecksEl = $('env-checks');
const setupDialogEl = $('setup-dialog');
const kindEl = $('kind');
const titleEl = $('title');
const assetPathEl = $('asset-path');
const versionsEl = $('versions');
const formatEl = $('format');
const trisEl = $('tris');
const partsEl = $('parts');
const matsEl = $('mats');
const weightEl = $('weight');
const dimsEl = $('dims');
const qualityBtn = $('quality');
const detailsEl = $('details');
const chatBtn = $('chat');
const applyBtn = $('apply');
const messageEl = $('message');
const libraryEl = $('library');
const mineBtn = $('mine');
const demosBtn = $('demos');
const tilesEl = $('tiles');
const emptyShelfEl = $('empty-shelf');
const starterPromptEl = $('starter-prompt');
const copyPromptBtn = $('copy-prompt');
const shufflePromptBtn = $('shuffle-prompt');
const copyStatusEl = $('copy-status');
const dialogEl = $('confirm');
const folderEl = $('folder');
const pathsEl = $('paths');
const overwriteEl = $('overwrite');
const problemEl = $('problem');
const cancelBtn = $('cancel');
const commitBtn = $('commit');

// Static labels
for (const btn of modesEl.querySelectorAll('button')) {
  btn.textContent = t[btn.dataset.mode];
}
gridBtn.title = gridBtn.ariaLabel = t.gridTip;
homeBtn.title = homeBtn.ariaLabel = t.homeTip;
playBtn.title = playBtn.ariaLabel = t.playTip;
$('install-title').textContent = t.installTitle;
$('install-desc').textContent = t.installDesc;
$('install-guide-btn').textContent = t.installGuideBtn;
$('install-recheck-btn').textContent = t.recheckBtn;
$('cmd-unix-label').textContent = t.cmdUnixLabel;
$('cmd-win-label').textContent = t.cmdWinLabel;
$('cmd-unix').textContent = INSTALL_UNIX;
$('cmd-win').textContent = INSTALL_WIN;
$('copy-unix').textContent = t.copyCmd;
$('copy-win').textContent = t.copyCmd;
$('setup-note').textContent = t.setupNote;
$('setup-close').textContent = t.close;
$('setup-recheck').textContent = t.recheckBtn;
setupDialogEl.heading = t.setupHeading;
setupDialogEl.description = t.setupDesc;
$('triLabel').textContent = t.tris;
$('partLabel').textContent = t.parts;
$('matLabel').textContent = t.mats;
$('sizeLabel').textContent = t.weight;
chatBtn.querySelector('span').textContent = t.chat;
libraryEl.textContent = t.library;
$('empty-label').textContent = t.emptyMine;
starterPromptEl.textContent = t.starterPrompts[0];
copyPromptBtn.textContent = t.copyPrompt;
shufflePromptBtn.querySelector('span').textContent = t.shufflePrompt;
cancelBtn.textContent = t.cancel;
folderEl.label = t.folderLabel;
folderEl.placeholder = t.folderHint;
overwriteEl.textContent = t.overwriteLabel;
engineEl.textContent = t.checking;

let viewer = null;
try {
  viewer = createViewer(sceneEl);
} catch {
  viewer = null;
}

const state = {
  tab: 'mine',
  mode: 'solid', // 'solid' | 'wire' | 'render' | 'plan'
  grid: true,
  playing: true,
  clips: [],
  projectKey: 'default',
  items: [],
  files: [],
  groups: new Map(),
  current: null,
  detailsOpen: false,
  busy: false,
  defaultFolder: 'assets/models',
  pendingSampleGen: null,
  env: null,
};

const blobUrls = new Map();
const dataUrlCache = new Map();
const fileThumbCache = new Map();
const fileThumbInflight = new Map();
const fileThumbFailed = new Set();
const tileImgs = new Map();
const dragCleanups = [];
let loadSerial = 0;
let thumbPumpActive = false;
let thumbPumpNeeded = false;
const MAX_THUMB_BYTES = 30 * 1024 * 1024;

function fileThumbKey(item) {
  return `${item.id}:${item.stats?.bytes ?? 0}`;
}

function tileKeyOf(item) {
  if (item.kind === 'sample') return `sample:${item.sample}`;
  if (item.kind === 'file') return `file:${item.id}`;
  return `project:${item.name}`;
}

function displayTitle(item) {
  return item.kind === 'sample' ? (t.sampleNames[item.name] || item.name) : item.name;
}

function tileTitle(item) {
  return item.kind === 'sample' ? (t.sampleShort[item.name] || item.name) : item.name;
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes)) return '—';
  if (bytes >= 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  if (bytes >= 1024) return (bytes >= 10240 ? Math.round(bytes / 1024) : (bytes / 1024).toFixed(1)) + ' KB';
  return `${bytes} B`;
}

function formatDims(size) {
  if (!Array.isArray(size) || size.length < 3 || size.every(v => !v)) return '';
  return size.map(v => (+v).toFixed(2)).join(' × ') + ' m';
}

function formatRevTime(rev) {
  const ms = Number(rev.split('-')[0]);
  if (!Number.isFinite(ms)) return rev.slice(0, 8);
  const d = new Date(ms);
  const pad = n => String(n).padStart(2, '0');
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function dirOf(base) {
  const i = base.lastIndexOf('/');
  return i > 0 ? base.slice(0, i) : '';
}

function cleanFolder(raw) {
  return String(raw || '').trim().replace(/^\/+|\/+$/g, '').replace(/\/{2,}/g, '/');
}

function hasRenderPreview(item) {
  if (!item) return false;
  if (item.kind === 'sample') return true;
  if (item.kind === 'project') return item.stats?.hasRender !== false;
  return false;
}

function hasPlanPreview(item) {
  if (!item) return false;
  if (item.kind === 'sample') return true;
  if (item.kind === 'project') return !!item.stats?.hasDrawing;
  return false;
}

function setMessage(text, bad = false) {
  if (!text) {
    messageEl.hidden = true;
    messageEl.textContent = '';
    messageEl.classList.remove('bad');
    return;
  }
  messageEl.textContent = text;
  messageEl.classList.toggle('bad', bad);
  messageEl.hidden = false;
}

function storeKey(suffix) {
  return `bob:${state.projectKey}:${suffix}`;
}

function savePrefs() {
  if (!window.omg?.store) return;
  const sel = state.current
    ? {
        kind: state.current.kind,
        name: state.current.name,
        id: state.current.id || null,
        revision: state.current.revision || null,
      }
    : null;
  void omg.store.set(storeKey('prefs'), {
    tab: state.tab,
    mode: state.mode,
    grid: state.grid,
    selected: sel,
    folder: state.defaultFolder,
  }).catch(() => {});
}

function publishState() {
  if (!window.omg?.state || !state.current) return;
  const cur = state.current;
  const s = cur.stats || {};
  const dims = formatDims(s.size);
  let summary;
  if (cur.kind === 'sample') {
    summary = `Sample ${cur.name} (${s.triangles} tris${dims ? ', ' + dims : ''})`;
  } else if (cur.kind === 'file') {
    const fileLabel = cur.model || cur.source;
    summary = `Project file ${fileLabel}${s.triangles ? ` (${s.triangles} tris${dims ? ', ' + dims : ''})` : ''}`;
  } else {
    summary = `${cur.name} @ ${cur.revision} (${s.triangles} tris${dims ? ', ' + dims : ''}${cur.linked ? `, linked ${cur.linked.base}.glb` : ''})`;
  }
  omg.state(summary.slice(0, 500), {
    kind: cur.kind,
    name: cur.name,
    revision: cur.revision || null,
    dir: cur.dir || null,
    model: cur.kind === 'file' ? cur.model : (cur.linked ? `${cur.linked.base}.glb` : null),
    source: cur.kind === 'project' ? `${cur.dir}/model.pipe` : (cur.kind === 'file' ? cur.source : `sample:${cur.sample}`),
    linked: cur.linked || null,
    stats: s,
    mode: state.mode,
    bobInstalled: state.env?.installed ?? null,
  });
}

function bufferToDataUrl(buf, mime = 'image/png') {
  const bytes = new Uint8Array(buf);
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return `data:${mime};base64,${btoa(bin)}`;
}

async function getPreviewDataUrl(item) {
  const key = item.kind === 'sample'
    ? `sample:${item.sample}`
    : (item.kind === 'file' ? `file:${item.id}` : `proj:${item.dir}`);
  if (dataUrlCache.has(key)) return dataUrlCache.get(key);
  if (item.kind === 'file') {
    const cached = fileThumbCache.get(fileThumbKey(item));
    if (cached) return cached;
    return ensureFileThumb(item);
  }
  try {
    let url;
    if (item.kind === 'sample') {
      const res = await fetch(`../assets/samples/${item.sample}.png`);
      if (!res.ok) return null;
      url = bufferToDataUrl(await res.arrayBuffer(), 'image/png');
    } else {
      const file = await omg.file(`${item.dir}/preview.png`);
      url = bufferToDataUrl(file.bytes, file.type || 'image/png');
    }
    if (url.length <= 9_500_000) dataUrlCache.set(key, url);
    return url;
  } catch {
    return null;
  }
}

async function getProjectBlobUrl(filePath) {
  if (blobUrls.has(filePath)) return blobUrls.get(filePath);
  try {
    const url = await omg.fileUrl(filePath);
    blobUrls.set(filePath, url);
    return url;
  } catch {
    return '';
  }
}

function pruneBlobUrls(validPaths) {
  for (const [k, url] of blobUrls.entries()) {
    if (!validPaths.has(k)) {
      URL.revokeObjectURL(url);
      blobUrls.delete(k);
    }
  }
}

function storeFileThumb(item, snap) {
  if (!snap || snap.length > 9_500_000) return null;
  const fKey = fileThumbKey(item);
  fileThumbCache.set(fKey, snap);
  dataUrlCache.set(`file:${item.id}`, snap);
  const img = tileImgs.get(tileKeyOf(item));
  if (img) img.src = snap;
  return snap;
}

function ensureFileThumb(item, existingBytes = null) {
  if (!item?.model || !viewer) return Promise.resolve(null);
  const fKey = fileThumbKey(item);
  if (fileThumbCache.has(fKey)) return Promise.resolve(fileThumbCache.get(fKey));
  if (fileThumbFailed.has(fKey)) return Promise.resolve(null);
  if (fileThumbInflight.has(fKey)) return fileThumbInflight.get(fKey);
  if (!existingBytes && (item.stats?.bytes || 0) > MAX_THUMB_BYTES) {
    fileThumbFailed.add(fKey);
    return Promise.resolve(null);
  }
  const job = (async () => {
    try {
      const bytes = existingBytes || (await omg.file(item.model)).bytes;
      const snap = await viewer.renderThumb(bytes);
      if (snap) return storeFileThumb(item, snap);
    } catch {
      fileThumbFailed.add(fKey);
    } finally {
      fileThumbInflight.delete(fKey);
    }
    return null;
  })();
  fileThumbInflight.set(fKey, job);
  return job;
}

function queueFileThumbs() {
  if (!viewer || !window.omg?.file) return;
  thumbPumpNeeded = true;
  if (thumbPumpActive) return;
  thumbPumpActive = true;
  void (async () => {
    try {
      while (thumbPumpNeeded) {
        thumbPumpNeeded = false;
        const list = state.files.filter(f => f.model);
        for (const f of list) {
          const entry = { kind: 'file', ...f };
          const fKey = fileThumbKey(entry);
          if (fileThumbCache.has(fKey) || fileThumbFailed.has(fKey)) continue;
          await new Promise(r => requestAnimationFrame(r));
          if (!state.files.some(x => x.id === f.id)) continue;
          await ensureFileThumb(entry);
        }
      }
    } finally {
      thumbPumpActive = false;
    }
  })();
}

function renderEnvUI() {
  const d = state.env;
  if (!d) {
    engineEl.textContent = t.checking;
    engineEl.className = 'status-pill warn';
    installBannerEl.hidden = true;
    return;
  }
  if (!d.installed) {
    engineEl.textContent = t.installPill;
    engineEl.className = 'status-pill miss';
    installBannerEl.hidden = false;
  } else {
    const mcpOk = d.mcp?.kind === 'local';
    engineEl.textContent = t.localCli(d.version, mcpOk);
    engineEl.className = mcpOk ? 'status-pill' : 'status-pill warn';
    installBannerEl.hidden = true;
  }

  const rows = [
    [t.envCli, d.installed ? (d.version || t.envInstalled) : t.envMissing, d.installed ? 'ok' : 'miss'],
    [t.envMcp, d.mcp?.kind === 'local' ? `${t.envInstalled} (${d.mcp.tools?.length || 0} tools)` : (d.mcpPath ? t.envUnavailable : t.envMissing), d.mcp?.kind === 'local' ? 'ok' : 'warn'],
    [t.envLive, d.livePath ? t.envInstalled : t.envMissing, d.livePath ? 'ok' : 'warn'],
    [t.envSkill, t.envSkillNote, d.installed ? 'ok' : 'warn'],
  ];
  envChecksEl.replaceChildren(
    ...rows.map(([label, statusText, cls]) => {
      const row = document.createElement('div');
      row.className = 'env-row';
      const left = document.createElement('strong');
      left.textContent = label;
      const right = document.createElement('span');
      right.className = cls;
      right.textContent = statusText;
      row.append(left, right);
      return row;
    }),
  );
}

async function loadStatus() {
  if (!window.omg?.call) return;
  try {
    const res = await omg.call('bob_status', {});
    state.env = res.data || { installed: false, mcp: { kind: 'missing', tools: [] } };
  } catch {
    state.env = { installed: false, mcp: { kind: 'missing', tools: [] } };
  }
  renderEnvUI();
  publishState();
}

function updatePlayIcon() {
  playBtn.setAttribute('aria-pressed', String(state.playing));
  playIcon.setAttribute('d', state.playing ? 'M7 5h3v14H7zM14 5h3v14h-3z' : 'M8 5l11 7-11 7z');
}

function updateModesUI() {
  const cur = state.current;
  const canRender = hasRenderPreview(cur);
  const canPlan = hasPlanPreview(cur);
  const can3d = !!viewer && !(cur?.kind === 'file' && !cur.model);

  let effective = state.mode;
  if (effective === 'render' && !canRender) effective = can3d ? 'solid' : (canPlan ? 'plan' : 'solid');
  if (effective === 'plan' && !canPlan) effective = can3d ? 'solid' : (canRender ? 'render' : 'solid');
  if (!can3d && (effective === 'solid' || effective === 'wire')) effective = canRender ? 'render' : (canPlan ? 'plan' : 'solid');

  for (const btn of modesEl.querySelectorAll('button')) {
    const m = btn.dataset.mode;
    btn.classList.toggle('chosen', m === effective);
    if (m === 'render') btn.disabled = !canRender;
    else if (m === 'plan') btn.disabled = !canPlan;
    else btn.disabled = !can3d;
  }

  const isRender = effective === 'render' && canRender;
  const isPlan = effective === 'plan' && canPlan;
  sceneEl.hidden = isRender || isPlan;
  stillEl.hidden = !isRender;
  planWrapEl.hidden = !isPlan;
  gridBtn.disabled = isRender || isPlan || !can3d;
  homeBtn.disabled = isRender || isPlan || !can3d;
  playBtn.hidden = isRender || isPlan || !can3d || state.clips.length === 0;
  updatePlayIcon();

  if (cur?.kind === 'file' && !cur.model) hintEl.textContent = t.hintNoGlb;
  else if (isRender) hintEl.textContent = t.hintRender;
  else if (isPlan) hintEl.textContent = t.hintPlan;
  else if (!viewer) hintEl.textContent = t.hintStill;
  else hintEl.textContent = t.hintOrbit;

  if (viewer && can3d && !isRender && !isPlan) viewer.setWire(effective === 'wire');
}

function renderDetails() {
  const cur = state.current;
  if (!cur) {
    detailsEl.hidden = true;
    return;
  }
  const s = cur.stats || {};
  const detail = cur.detail || s;
  const lines = [];

  if (cur.kind === 'file') {
    if (cur.model) lines.push(t.fileModelLine(cur.model));
    if (cur.source) lines.push(t.fileSourceLine(cur.source));
    if (cur.model && Number.isFinite(s.base)) lines.push(t.grounding(s.base));
    if (cur.model && s.meshes != null && s.parts != null) lines.push(t.meshSummary(s.meshes, s.parts));
    if (Array.isArray(s.clips) && s.clips.length) lines.push(t.clipsLine(s.clips));
    lines.push('');
    lines.push(cur.source ? t.filePairTip : t.fileExternalTip);
  } else {
    const leaky = detail.leakyParts || [];
    if (detail.watertight === false || leaky.length > 0) lines.push(t.wtFail(leaky.length || 1));
    else lines.push(t.wtOk);
    if (Number.isFinite(detail.volume)) lines.push(t.volLine(detail.volume));
    if (Number.isFinite(s.base)) lines.push(t.grounding(s.base));
    if (s.meshes != null && s.parts != null) lines.push(t.meshSummary(s.meshes, s.parts));
    if (Array.isArray(s.clips) && s.clips.length) lines.push(t.clipsLine(s.clips));
    const budget = detail.budget ?? cur.budget;
    if (budget) lines.push(t.budgetLine(s.triangles, budget));
    if (detail.version || s.version) lines.push(t.runtimeLine(detail.version || s.version));
    if (detail.renderInfo) lines.push(t.renderLine(detail.renderInfo));
    if (cur.linked?.base) lines.push(t.linkedLine(cur.linked.base));
    if (cur.kind === 'sample') {
      lines.push(t.sampleNote);
    } else {
      if (leaky.length) {
        lines.push('');
        lines.push(t.leakyHeader);
        for (const l of leaky.slice(0, 10)) {
          lines.push(`• ${l.name} (B=${l.boundary_edges ?? 0}, NM=${l.non_manifold_edges ?? 0})`);
        }
      }
      const warns = (detail.warnings || []).filter(Boolean);
      if (warns.length) {
        lines.push('');
        lines.push(t.warningsHeader);
        for (const w of warns.slice(0, 10)) lines.push(`• ${w}`);
      }
    }
  }
  detailsEl.textContent = lines.join('\n');
  detailsEl.hidden = !state.detailsOpen;
}

function renderInspector() {
  const cur = state.current;
  if (!cur) return;
  const s = cur.stats || {};
  const group = cur.kind === 'project' ? (state.groups.get(cur.name) || []) : [];
  const isLatest = cur.kind === 'project' && group[0]?.revision === cur.revision;
  const isLive = cur.kind === 'project' && cur.linked?.revision === cur.revision;

  if (cur.kind === 'sample') {
    kindEl.textContent = t.sampleEyebrow;
    formatEl.textContent = 'PIPE';
  } else if (cur.kind === 'file') {
    if (cur.model && cur.source) {
      kindEl.textContent = t.filePairEyebrow;
      formatEl.textContent = 'PIPE';
    } else if (cur.model) {
      kindEl.textContent = t.fileGlbEyebrow;
      formatEl.textContent = 'GLB';
    } else {
      kindEl.textContent = t.fileSourceEyebrow;
      formatEl.textContent = 'PIPE';
    }
  } else if (isLive) {
    kindEl.textContent = t.importedEyebrow;
    formatEl.textContent = 'GLB';
  } else if (!isLatest) {
    kindEl.textContent = t.olderEyebrow;
    formatEl.textContent = 'GLB';
  } else {
    kindEl.textContent = t.candidateEyebrow;
    formatEl.textContent = 'GLB';
  }

  titleEl.textContent = displayTitle(cur);
  const assetPath = cur.kind === 'file' ? (cur.model || cur.source) : (isLive ? `${cur.linked.base}.glb` : '');
  assetPathEl.textContent = assetPathEl.title = assetPath;
  assetPathEl.hidden = !assetPath;

  const hasStats = !(cur.kind === 'file' && !cur.model);
  trisEl.textContent = hasStats && Number.isFinite(s.triangles) ? s.triangles.toLocaleString() : '—';
  partsEl.textContent = hasStats && s.parts != null ? s.parts : '—';
  matsEl.textContent = hasStats && s.materials != null ? s.materials : '—';
  weightEl.textContent = formatBytes(s.bytes);
  dimsEl.textContent = hasStats ? formatDims(s.size) : '';

  qualityBtn.classList.remove('warn', 'bad');
  if (cur.kind === 'file') {
    qualityBtn.textContent = cur.source ? t.editableFile : t.externalGlb;
  } else {
    const budget = cur.detail?.budget ?? cur.budget;
    const leakyCount = cur.detail?.leakyParts?.length ?? cur.leakyCount ?? 0;
    const warnCount = cur.detail?.warnings?.length ?? cur.warningCount ?? 0;
    if (leakyCount > 0 || s.watertight === false) {
      qualityBtn.textContent = t.leaky(leakyCount || 1);
      qualityBtn.classList.add('bad');
    } else if (budget && s.triangles > budget) {
      qualityBtn.textContent = t.overBudget;
      qualityBtn.classList.add('warn');
    } else if (warnCount > 0) {
      qualityBtn.textContent = t.warnings(warnCount);
      qualityBtn.classList.add('warn');
    } else {
      qualityBtn.textContent = t.clean;
    }
  }

  const applyLabel = applyBtn.querySelector('span');
  if (cur.kind === 'sample') applyLabel.textContent = t.applySample;
  else if (cur.kind === 'file') applyLabel.textContent = cur.source ? t.applyExport : t.applyRemix;
  else if (!cur.linked) applyLabel.textContent = t.applyImport;
  else if (isLive) applyLabel.textContent = t.applyReimport;
  else if (cur.revision < cur.linked.revision) applyLabel.textContent = t.applyRestore;
  else applyLabel.textContent = t.applyUpdate;

  renderDetails();
}

async function syncVersionsSelect() {
  const cur = state.current;
  if (!cur || cur.kind !== 'project') {
    versionsEl.hidden = true;
    formatEl.hidden = false;
    return;
  }
  const revs = state.groups.get(cur.name) || [];
  if (revs.length <= 1) {
    versionsEl.hidden = true;
    formatEl.hidden = false;
    return;
  }
  const opts = revs.map((item, idx) => {
    const opt = document.createElement('option');
    opt.value = item.revision;
    const verNum = `v${revs.length - idx}`;
    const tag = item.linked?.revision === item.revision
      ? t.liveTag
      : (idx === 0 ? t.latestTag : formatRevTime(item.revision));
    opt.textContent = `${verNum} · ${tag}`;
    return opt;
  });
  versionsEl.replaceChildren(...opts);
  versionsEl.hidden = false;
  formatEl.hidden = true;
  await Promise.resolve();
  versionsEl.value = cur.revision;
}

function buildChatText(item, { remix = false } = {}) {
  const s = item.stats || {};
  const dims = formatDims(s.size);
  if (item.kind === 'sample') {
    return [
      t.dragPrompt(displayTitle(item), `sample:${item.sample}`),
      `Sample: ${item.sample} · ${s.triangles} tris · ${s.parts} parts · ${s.materials} materials · ${dims}`,
    ].join('\n');
  }
  if (item.kind === 'file') {
    const primary = item.source || item.model;
    const prompt = remix
      ? t.remixPrompt(item.name, item.model || item.source, dims || 'unknown')
      : t.dragPrompt(item.name, primary);
    return [
      prompt,
      item.model ? `Model: ${item.model}` : null,
      item.source ? `Source: ${item.source}` : 'Source: none (external GLB)',
      item.model ? `Stats: ${s.triangles} tris · ${s.parts} parts · ${s.materials} materials${dims ? ' · ' + dims : ''}` : null,
    ].filter(Boolean).join('\n');
  }
  const linked = item.linked ? `\nImported path: ${item.linked.base}.glb (${item.linked.base}.pipe)` : '';
  return [
    t.dragPrompt(item.name, `${item.dir}/model.pipe`),
    `Asset: ${item.name} · Revision: ${item.revision} · Source: ${item.dir}/model.pipe`,
    `Stats: ${s.triangles} tris · ${s.parts} parts · ${s.materials} materials · ${dims}${linked}`,
  ].join('\n');
}

function clearDragHandlers() {
  while (dragCleanups.length) {
    try { dragCleanups.pop()(); } catch {}
  }
}

async function renderShelf() {
  clearDragHandlers();
  tileImgs.clear();
  const projectCount = state.groups.size + state.files.length;
  mineBtn.textContent = t.mine(projectCount);
  demosBtn.textContent = t.demos(samples.length);
  mineBtn.classList.toggle('chosen', state.tab === 'mine');
  demosBtn.classList.toggle('chosen', state.tab === 'demos');

  const list = state.tab === 'mine'
    ? [
        ...[...state.groups.values()].map(revs => ({ kind: 'project', ...revs[0], revCount: revs.length })),
        ...state.files.map(f => ({ kind: 'file', ...f })),
      ]
    : samples.map(s => ({ kind: 'sample', ...s }));

  const isEmpty = list.length === 0;
  emptyShelfEl.hidden = !isEmpty;
  tilesEl.hidden = isEmpty;
  if (isEmpty) {
    tilesEl.replaceChildren();
    return;
  }
  copyStatusEl.textContent = '';

  const curKey = state.current ? tileKeyOf(state.current) : '';
  const frag = document.createDocumentFragment();
  for (const entry of list) {
    const key = tileKeyOf(entry);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tile';
    if (key === curKey) btn.classList.add('chosen');
    if (entry.kind === 'file') btn.title = entry.model || entry.source || entry.name;
    const img = document.createElement('img');
    img.alt = displayTitle(entry);
    if (entry.kind === 'sample') {
      img.src = `../assets/samples/${entry.sample}.png`;
    } else if (entry.kind === 'file') {
      img.src = fileThumbCache.get(fileThumbKey(entry)) || (entry.source ? THUMB_PIPE : THUMB_GLB);
    } else {
      void getProjectBlobUrl(`${entry.dir}/preview.png`).then(url => { if (url) img.src = url; });
    }
    tileImgs.set(key, img);
    const label = document.createElement('span');
    label.textContent = tileTitle(entry);
    btn.append(img, label);
    btn.addEventListener('click', () => { void selectItem(entry); });
    btn.addEventListener('pointerenter', () => { void getPreviewDataUrl(entry); }, { once: true });
    if (window.omg?.drag) {
      const off = omg.drag(btn, () => {
        const cacheKey = entry.kind === 'sample'
          ? `sample:${entry.sample}`
          : (entry.kind === 'file' ? `file:${entry.id}` : `proj:${entry.dir}`);
        const imageUrl = dataUrlCache.get(cacheKey) || (entry.kind === 'file' ? fileThumbCache.get(fileThumbKey(entry)) : null);
        return {
          name: `${entry.name}.png`,
          ...(imageUrl ? { imageUrl } : {}),
          text: buildChatText(entry),
        };
      });
      dragCleanups.push(off);
    }
    frag.append(btn);
  }
  tilesEl.replaceChildren(frag);
  if (state.tab === 'mine' && state.files.some(f => f.model)) queueFileThumbs();
}

async function selectItem(item, { silent = false } = {}) {
  const token = ++loadSerial;
  if (!silent) setMessage('');
  state.current = { ...item };
  state.clips = Array.isArray(item.stats?.clips) ? item.stats.clips : [];
  renderInspector();
  await syncVersionsSelect();
  await renderShelf();
  updateModesUI();
  publishState();
  savePrefs();

  if (item.kind !== 'file') void getPreviewDataUrl(item);

  // Path-traced Render still & 3-view SVG plan
  if (item.kind === 'sample') {
    stillEl.src = `../assets/samples/${item.sample}.png`;
    stillEl.alt = displayTitle(item);
    planEl.src = `../assets/samples/${item.sample}.svg`;
    planEl.alt = `${displayTitle(item)} blueprint`;
  } else if (item.kind === 'project') {
    const rUrl = await getProjectBlobUrl(`${item.dir}/preview.png`);
    if (token === loadSerial) {
      stillEl.src = rUrl;
      stillEl.alt = displayTitle(item);
    }
    if (item.stats?.hasDrawing) {
      const pUrl = await getProjectBlobUrl(`${item.dir}/drawing.svg`);
      if (token === loadSerial) {
        planEl.src = pUrl;
        planEl.alt = `${displayTitle(item)} blueprint`;
      }
    } else {
      planEl.removeAttribute('src');
    }
  } else {
    stillEl.removeAttribute('src');
    planEl.removeAttribute('src');
  }

  // Load GLB into WebGL2 viewer
  if (viewer) {
    if (item.kind === 'file' && !item.model) {
      viewer.clear();
      state.clips = [];
      updateModesUI();
    } else {
      try {
        let bytes;
        if (item.kind === 'sample') {
          const res = await fetch(`../assets/samples/${item.sample}.glb`);
          if (!res.ok) throw Error(`HTTP ${res.status}`);
          bytes = await res.arrayBuffer();
        } else if (item.kind === 'file') {
          bytes = (await omg.file(item.model)).bytes;
        } else {
          bytes = (await omg.file(`${item.dir}/model.glb`)).bytes;
        }
        if (token !== loadSerial) return;
        const info = await viewer.show(bytes);
        if (token !== loadSerial) return;
        state.clips = info.clips || [];
        state.playing = true;
        updateModesUI();
        if (item.kind === 'file' && !fileThumbCache.has(fileThumbKey(item))) {
          const snap = await ensureFileThumb(item, bytes);
          if (!snap) {
            try { storeFileThumb(item, viewer.snapshot()); } catch {}
          }
        }
      } catch (err) {
        if (token === loadSerial) setMessage(`${t.loadError}: ${err.message || err}`, true);
      }
    }
  }

  // Fetch detailed inspection report for saved project candidates
  if (item.kind === 'project' && window.omg?.call) {
    try {
      const res = await omg.call('bob_inspect', { name: item.name, revision: item.revision });
      if (token === loadSerial && state.current?.revision === item.revision) {
        state.current.detail = res.data || null;
        renderInspector();
        publishState();
      }
    } catch {}
  }
}

async function refreshList({ preferSelect = null, preserveSelection = true } = {}) {
  if (!window.omg?.call) return;
  try {
    const res = await omg.call('bob_list', {});
    const items = res.data?.items || [];
    const files = res.data?.files || [];
    if (res.data?.project) state.projectKey = res.data.project;
    state.items = items;
    state.files = files;
    const groups = new Map();
    for (const item of items) {
      if (!groups.has(item.name)) groups.set(item.name, []);
      groups.get(item.name).push(item);
    }
    state.groups = groups;

    const valid = new Set();
    for (const i of items) {
      valid.add(`${i.dir}/preview.png`);
      valid.add(`${i.dir}/drawing.svg`);
    }
    pruneBlobUrls(valid);

    if (files.some(f => f.model)) queueFileThumbs();

    if (preferSelect) {
      const target = items.find(i => i.name === preferSelect.name && (!preferSelect.revision || i.revision === preferSelect.revision));
      if (target) {
        state.tab = 'mine';
        await selectItem({ kind: 'project', ...target }, { silent: true });
        return;
      }
    }

    if (preserveSelection && state.current?.kind === 'project') {
      const exact = items.find(i => i.name === state.current.name && i.revision === state.current.revision);
      const match = exact || groups.get(state.current.name)?.[0];
      if (match) {
        await selectItem({ kind: 'project', ...match }, { silent: true });
        return;
      }
    } else if (preserveSelection && state.current?.kind === 'file') {
      const match = files.find(f => f.id === state.current.id);
      if (match) {
        await selectItem({ kind: 'file', ...match }, { silent: true });
        return;
      }
    }

    await renderShelf();
  } catch {
    await renderShelf();
  }
}

function getSuggestedFolder(cur) {
  if (cur.linked?.base) return dirOf(cur.linked.base) || state.defaultFolder;
  if (cur.detail?.exportBase) return dirOf(cur.detail.exportBase) || state.defaultFolder;
  return state.defaultFolder || 'assets/models';
}

function updateDialogPreview() {
  const cur = state.current;
  if (!cur) return;
  const folder = cleanFolder(folderEl.value) || 'assets/models';
  const base = `${folder}/${cur.name}`;
  pathsEl.textContent = `${base}.glb\n${base}.pipe`;
  const needsReplace = cur.linked?.base === base || cur.detail?.exportBase === base;
  if (needsReplace) overwriteEl.hidden = false;
  commitBtn.disabled = state.busy || (!overwriteEl.hidden && !overwriteEl.checked);
}

function openImportDialog() {
  const cur = state.current;
  if (!cur || state.busy) return;
  if (cur.kind === 'sample' && state.env && !state.env.installed) {
    setupDialogEl.open = true;
    return;
  }
  state.pendingSampleGen = null;
  problemEl.textContent = '';
  const folder = getSuggestedFolder(cur);
  folderEl.value = folder;
  const base = `${cleanFolder(folder) || 'assets/models'}/${cur.name}`;
  const isReplace = cur.linked?.base === base || cur.detail?.exportBase === base;
  const isRestore = cur.linked?.base === base && cur.revision && cur.linked.revision && cur.revision < cur.linked.revision;

  dialogEl.heading = isRestore ? t.dialogRestore : (isReplace ? t.dialogUpdate : t.dialogImport);
  dialogEl.description = isReplace ? t.dialogDescReplace : t.dialogDescNew;
  commitBtn.textContent = isRestore ? t.commitRestore : (isReplace ? t.commitUpdate : t.commitImport);
  overwriteEl.hidden = !isReplace;
  overwriteEl.checked = false;
  updateDialogPreview();
  dialogEl.open = true;
}

async function exportProjectSource(cur) {
  if (!cur?.source || state.busy) return;
  if (state.env && !state.env.installed) {
    setupDialogEl.open = true;
    return;
  }
  state.busy = true;
  applyBtn.disabled = true;
  setMessage(t.generating);
  try {
    const res = await omg.call('bob_export', { file: cur.source });
    setMessage(t.exportedMsg(res.data.name));
    await refreshList({ preferSelect: { name: res.data.name, revision: res.data.revision } });
  } catch (err) {
    setMessage(String(err?.message || err || 'Export failed'), true);
  } finally {
    state.busy = false;
    applyBtn.disabled = false;
  }
}

async function sendToChat(cur, { remix = false } = {}) {
  if (!cur || !window.omg?.attach) return;
  chatBtn.disabled = true;
  if (remix) applyBtn.disabled = true;
  try {
    const imageUrl = await getPreviewDataUrl(cur);
    await omg.attach({
      name: `${cur.name}.png`,
      ...(imageUrl ? { imageUrl } : {}),
      text: buildChatText(cur, { remix }),
    });
    setMessage(t.attached(displayTitle(cur)));
  } catch (err) {
    setMessage(`${t.attachFail}: ${err?.message || err}`, true);
  } finally {
    chatBtn.disabled = false;
    if (remix) applyBtn.disabled = false;
  }
}

async function runCommit() {
  const cur = state.current;
  if (!cur || state.busy) return;
  const folder = cleanFolder(folderEl.value) || 'assets/models';
  problemEl.textContent = '';
  state.busy = true;
  commitBtn.busy = true;
  commitBtn.disabled = true;
  cancelBtn.disabled = true;
  try {
    let targetName = cur.name;
    let targetRev = cur.revision;
    if (cur.kind === 'sample') {
      if (state.pendingSampleGen?.sample === cur.sample) {
        targetName = state.pendingSampleGen.name;
        targetRev = state.pendingSampleGen.revision;
      } else {
        setMessage(t.generating);
        const gen = await omg.call('bob_generate', { sample: cur.sample, name: cur.name });
        targetName = gen.data.name;
        targetRev = gen.data.revision;
        state.pendingSampleGen = { sample: cur.sample, name: targetName, revision: targetRev };
      }
    }
    setMessage(t.importing);
    const update = !overwriteEl.hidden && overwriteEl.checked;
    const res = await omg.call('bob_import', { name: targetName, revision: targetRev, folder, update });
    state.pendingSampleGen = null;
    state.defaultFolder = folder;
    savePrefs();
    dialogEl.open = false;
    setMessage(t.importedMsg(res.data.model, res.data.source));
    await refreshList({ preferSelect: { name: targetName, revision: targetRev } });
  } catch (err) {
    const msg = String(err?.message || err || 'Import failed');
    problemEl.textContent = msg;
    if (/confirm update/i.test(msg)) {
      overwriteEl.hidden = false;
      overwriteEl.checked = false;
      commitBtn.textContent = t.commitUpdate;
      dialogEl.heading = t.dialogUpdate;
      dialogEl.description = t.dialogDescReplace;
    }
    setMessage('');
  } finally {
    state.busy = false;
    commitBtn.busy = false;
    cancelBtn.disabled = false;
    updateDialogPreview();
  }
}

async function copyInstall(cmd) {
  const statusEl = $('setup-copy-status');
  try {
    await omg.copy(cmd);
    statusEl.textContent = t.cmdCopied;
  } catch {
    statusEl.textContent = t.cmdCopyFail;
  }
}

// Event wiring
engineEl.addEventListener('click', () => {
  $('setup-copy-status').textContent = '';
  renderEnvUI();
  setupDialogEl.open = true;
});
$('install-guide-btn').addEventListener('click', () => {
  $('setup-copy-status').textContent = '';
  renderEnvUI();
  setupDialogEl.open = true;
});
$('install-recheck-btn').addEventListener('click', () => { void loadStatus(); });
$('setup-recheck').addEventListener('click', () => { void loadStatus(); });
$('setup-close').addEventListener('click', () => { setupDialogEl.open = false; });
setupDialogEl.addEventListener('omg-close', () => { setupDialogEl.open = false; });
$('copy-unix').addEventListener('click', () => { void copyInstall(INSTALL_UNIX); });
$('copy-win').addEventListener('click', () => { void copyInstall(INSTALL_WIN); });

shufflePromptBtn.addEventListener('click', () => {
  const choices = t.starterPrompts.filter(p => p !== starterPromptEl.textContent);
  starterPromptEl.textContent = choices[Math.floor(Math.random() * choices.length)];
  copyStatusEl.textContent = '';
});
copyPromptBtn.addEventListener('click', async () => {
  const prompt = starterPromptEl.textContent;
  copyStatusEl.textContent = '';
  try {
    await omg.copy(prompt);
    copyStatusEl.textContent = t.promptCopied;
  } catch {
    copyStatusEl.textContent = t.promptCopyFailed;
  }
});

modesEl.addEventListener('click', e => {
  const btn = e.target.closest('button[data-mode]');
  if (!btn || btn.disabled) return;
  state.mode = btn.dataset.mode;
  updateModesUI();
  publishState();
  savePrefs();
});
playBtn.addEventListener('click', () => {
  if (!viewer) return;
  state.playing = viewer.setPlaying(!state.playing);
  updatePlayIcon();
});
gridBtn.addEventListener('click', () => {
  if (!viewer || gridBtn.disabled) return;
  state.grid = viewer.toggleGrid();
  gridBtn.setAttribute('aria-pressed', String(state.grid));
  savePrefs();
});
homeBtn.addEventListener('click', () => {
  if (viewer && !homeBtn.disabled) viewer.reset();
});
qualityBtn.addEventListener('click', () => {
  state.detailsOpen = !state.detailsOpen;
  renderDetails();
});
versionsEl.addEventListener('change', () => {
  if (!state.current || state.current.kind !== 'project') return;
  const chosen = (state.groups.get(state.current.name) || []).find(r => r.revision === versionsEl.value);
  if (chosen) void selectItem({ kind: 'project', ...chosen });
});
chatBtn.addEventListener('click', () => { void sendToChat(state.current, { remix: false }); });
applyBtn.addEventListener('click', () => {
  const cur = state.current;
  if (!cur || state.busy) return;
  if (cur.kind === 'file') {
    if (cur.source) void exportProjectSource(cur);
    else void sendToChat(cur, { remix: true });
    return;
  }
  openImportDialog();
});
mineBtn.addEventListener('click', () => {
  state.tab = 'mine';
  void renderShelf();
  savePrefs();
});
demosBtn.addEventListener('click', () => {
  state.tab = 'demos';
  void renderShelf();
  savePrefs();
});
folderEl.addEventListener('input', () => {
  problemEl.textContent = '';
  updateDialogPreview();
});
overwriteEl.addEventListener('change', updateDialogPreview);
cancelBtn.addEventListener('click', () => { state.pendingSampleGen = null; dialogEl.open = false; });
dialogEl.addEventListener('omg-close', () => { state.pendingSampleGen = null; dialogEl.open = false; });
commitBtn.addEventListener('click', () => { void runCommit(); });

if (window.omg?.subscribe) {
  omg.subscribe(['job.finished', 'chat.finished'], ({ type, data }) => {
    if (type === 'job.finished' && !String(data?.entry || '').startsWith('bob_')) return;
    const prevLatest = state.items[0]?.revision;
    void refreshList({ preserveSelection: true }).then(() => {
      const nextLatest = state.items[0];
      if (nextLatest && nextLatest.revision !== prevLatest) {
        state.tab = 'mine';
        void selectItem({ kind: 'project', ...nextLatest }, { silent: true });
      }
    });
  });
}

async function boot() {
  void loadStatus();
  await refreshList({ preserveSelection: false });

  let saved = null;
  try {
    saved = await omg.store?.get(storeKey('prefs'));
  } catch {}

  if (saved && typeof saved === 'object') {
    if (['solid', 'wire', 'render', 'plan'].includes(saved.mode)) state.mode = saved.mode;
    if (typeof saved.grid === 'boolean' && viewer && saved.grid !== state.grid) {
      state.grid = viewer.toggleGrid();
      gridBtn.setAttribute('aria-pressed', String(state.grid));
    }
    if (typeof saved.folder === 'string' && saved.folder.trim()) state.defaultFolder = cleanFolder(saved.folder);
    if (saved.tab === 'mine' || saved.tab === 'demos') state.tab = saved.tab;
  }

  let initial = null;
  if (saved?.selected?.kind === 'project') {
    const found = state.items.find(i => i.name === saved.selected.name && i.revision === saved.selected.revision)
      || state.groups.get(saved.selected.name)?.[0];
    if (found) initial = { kind: 'project', ...found };
  } else if (saved?.selected?.kind === 'file') {
    const found = state.files.find(f => f.id === saved.selected.id || f.name === saved.selected.name);
    if (found) initial = { kind: 'file', ...found };
  } else if (saved?.selected?.kind === 'sample') {
    const found = samples.find(s => s.name === saved.selected.name);
    if (found) initial = { kind: 'sample', ...found };
  }

  if (!initial) {
    if (state.tab === 'mine' && state.items.length > 0) initial = { kind: 'project', ...state.items[0] };
    else if (state.tab === 'mine' && state.files.length > 0) initial = { kind: 'file', ...state.files[0] };
    else initial = { kind: 'sample', ...samples[0] };
  }

  await selectItem(initial, { silent: true });
}

void boot();
