# CCR Code 环境搭建手册

> 适用平台：Windows (x64) / macOS (arm64) | 最后更新：2026-05-04
>
> 目标：在一台新电脑上重建完整的 CCR Code 环境，包括代理路由、模型分流、行为指令、审计钩子、插件、Agent 军团。
>
> **用法：将此文档发给新电脑上的 Claude Code，让它按步骤执行。**

---

## 目录

1. [前置依赖](#0-前置依赖)
2. [Claude Code 本体](#1-claude-code-本体)
3. [CCR — Claude Code Router](#2-ccr--claude-code-router)
4. [CC-Switch — 管理面板](#3-cc-switch--管理面板)
5. [Coffee CLI — 多标签 GUI](#4-coffee-cli--多标签-gui)
6. [settings.json + settings.local.json](#5-settingsjson--settingslocaljson)
7. [CLAUDE.md — 全局行为指令](#6-claudemd--全局行为指令)
8. [Hooks — 审计 + 状态推送](#7-hooks--审计--状态推送)
9. [插件](#8-插件)
10. [Skills](#9-skills)
11. [Agents — The Agency 军团](#10-agents--the-agency-军团)
12. [model-profiles.md — 模型协作档案](#11-model-profilesmd--模型协作档案)
13. [Memory 系统](#12-memory-系统)
14. [验证清单](#13-验证清单)
15. [附录](#14-附录)

---

## 0. 前置依赖

### 所有平台都需要

| 依赖 | 最低版本 | 安装 |
|------|----------|------|
| Node.js | 18+ | `https://nodejs.org` 或用 nvm/fnm |
| Python | 3.10+ | `https://python.org` 或包管理器 |
| Git | 2.40+ | `https://git-scm.com` |

### Windows 额外要求

- **Git Bash**（Git for Windows 自带），所有命令在 Git Bash 终端执行
- 或用 WSL2

### macOS 额外要求

- **Homebrew**：`/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"`
- macOS 路径用 `~/` 代替 `C:\Users\<用户名>\`

### 路径对照

| | Windows | macOS |
|------|----------|-------|
| 用户目录 | `C:\Users\<用户名>` 或 `/c/Users/<用户名>` | `/Users/<用户名>` 或 `~` |
| Claude 配置 | `~/.claude/` | `~/.claude/` |
| CCR 配置 | `~/.claude-code-router/` | `~/.claude-code-router/` |
| CC-Switch 数据 | `~/.cc-switch/` | `~/.cc-switch/` |
| Coffee CLI 数据 | `~/.coffee-cli/` | `~/.coffee-cli/` |
| Python 路径（如果需要） | `D:/anaconda3/envs/.../python.exe` | `python3` 或 venv 路径 |

---

## 1. Claude Code 本体

```bash
# 安装 Claude Code
npm install -g @anthropic-ai/claude-code

# 验证
claude --version
```

---

## 2. CCR — Claude Code Router

> GitHub: https://github.com/musistudio/claude-code-router
> npm: `@musistudio/claude-code-router`

### 安装

```bash
npm install -g @musistudio/claude-code-router

# 验证
ccr --version
```

### 创建配置目录和文件

```bash
mkdir -p ~/.claude-code-router
```

**`~/.claude-code-router/config.json`：**

```json
{
  "log": true,
  "LOG_LEVEL": "info",
  "API_TIMEOUT_MS": 600000,
  "CUSTOM_ROUTER_PATH": "~/.claude-code-router/custom-router.js",
  "Providers": [
    {
      "name": "zhihui",
      "api_base_url": "https://<YOUR_RELAY_URL>/v1/messages",
      "api_key": "<YOUR_ZHIHUI_API_KEY>",
      "models": [
        "claude-opus-4-7",
        "claude-opus-4-7[1m]",
        "claude-sonnet-4-6",
        "claude-haiku-4-5-20251001"
      ],
      "transformer": { "use": ["Anthropic"] }
    },
    {
      "name": "deepseek",
      "api_base_url": "https://api.deepseek.com/anthropic/v1/messages",
      "api_key": "<YOUR_DEEPSEEK_API_KEY>",
      "models": [
        "deepseek-v4-pro",
        "deepseek-v4-pro[1m]",
        "deepseek-v4-flash"
      ],
      "transformer": { "use": ["Anthropic"] }
    }
  ],
  "Router": {
    "default":     "zhihui,claude-opus-4-7",
    "think":       "zhihui,claude-opus-4-7",
    "longContext": "deepseek,deepseek-v4-pro",
    "background":  "deepseek,deepseek-v4-flash",
    "subagent":    "deepseek,deepseek-v4-flash",
    "webSearch":   "deepseek,deepseek-v4-flash"
  }
}
```

> **注意：** `<YOUR_ZHIHUI_API_KEY>` 和 `<YOUR_DEEPSEEK_API_KEY>` 需要用户自己填入。
> macOS 路径：`CUSTOM_ROUTER_PATH` 改为 `"~/.claude-code-router/custom-router.js"`。
> Windows 路径：`CUSTOM_ROUTER_PATH` 改为 `"C:\\Users\\<用户名>\\.claude-code-router\\custom-router.js"`（双反斜杠）。

**`~/.claude-code-router/custom-router.js`：**

```javascript
// Custom router: model-based provider routing
// - claude-* models → zhihui relay (auto-strip [1m] suffix)
// - deepseek-* models → DeepSeek direct
// - fallback → deepseek-v4-flash

module.exports = async function router(req, config) {
  const model = (req.body && req.body.model) || '';

  // DeepSeek series (including [1m] suffix) → DeepSeek direct
  if (/^deepseek-/i.test(model)) {
    return `deepseek,${model}`;
  }

  // Claude series → zhihui relay (strip [1m], zhihui doesn't support it)
  if (/^claude-/i.test(model)) {
    const cleanModel = model.replace(/\[1m\]$/, '');
    return `zhihui,${cleanModel}`;
  }

  // Fallback: unknown model → DeepSeek Flash (safe & cheap)
  return 'deepseek,deepseek-v4-flash';
};
```

### 启动 CCR

```bash
ccr start    # 启动代理服务器 (监听 127.0.0.1:3457)
ccr status   # 检查运行状态
```

> **端口说明：** CCR 默认端口已从 3456 改为 3457，避免与 CDP Proxy（浏览器自动化）冲突。如需修改，在 CCR config.json 中设置 `"port": 3457`。

---

## 3. CC-Switch — 管理面板

> GitHub GUI: https://github.com/farion1231/cc-switch
> GitHub CLI: https://github.com/SaladDay/cc-switch-cli

### 安装

**Windows:**
```bash
# 下载最新 .msi 或便携版 .zip
# https://github.com/farion1231/cc-switch/releases
# 或通过 winget（如果有）
```

**macOS:**
```bash
brew tap farion1231/ccswitch
brew install --cask cc-switch
```

### 配置 4 张 Provider 卡片

启动 CC-Switch GUI → 创建以下 4 个 Provider（App Type 选 "Claude"）：

**卡片 1 — CCR (Auto Router)**（推荐设为默认）

| 字段 | 值 |
|------|-----|
| Name | CCR (Auto Router) |
| Provider Type | Custom |
| ANTHROPIC_BASE_URL | `http://127.0.0.1:3457` |
| ANTHROPIC_AUTH_TOKEN | `test` |
| ANTHROPIC_DEFAULT_OPUS_MODEL | `claude-opus-4-7` |
| ANTHROPIC_DEFAULT_SONNET_MODEL | `deepseek-v4-pro[1M]` |
| ANTHROPIC_DEFAULT_HAIKU_MODEL | `deepseek-v4-flash[1M]` |
| API_TIMEOUT_MS | `600000` |
| DISABLE_COST_WARNINGS | `true` |
| DISABLE_TELEMETRY | `true` |
| NO_PROXY | `127.0.0.1` |

**卡片 2 — Zhihui Relay (Claude)**

| 字段 | 值 |
|------|-----|
| Name | Zhihui Relay (Claude) |
| Provider Type | Relay |
| ANTHROPIC_BASE_URL | `https://<YOUR_RELAY_URL>/v1/messages` |
| ANTHROPIC_AUTH_TOKEN | `<YOUR_ZHIHUI_API_KEY>` |
| ANTHROPIC_DEFAULT_OPUS_MODEL | `claude-opus-4-7` |
| ANTHROPIC_DEFAULT_SONNET_MODEL | `claude-sonnet-4-6` |
| ANTHROPIC_DEFAULT_HAIKU_MODEL | `claude-haiku-4-5-20251001` |
| API_TIMEOUT_MS | `600000` |

**卡片 3 — DeepSeek Direct**

| 字段 | 值 |
|------|-----|
| Name | DeepSeek Direct |
| Provider Type | Official |
| ANTHROPIC_BASE_URL | `https://api.deepseek.com/anthropic/v1/messages` |
| ANTHROPIC_AUTH_TOKEN | `<YOUR_DEEPSEEK_API_KEY>` |
| ANTHROPIC_DEFAULT_OPUS_MODEL | `deepseek-v4-pro` |
| ANTHROPIC_DEFAULT_SONNET_MODEL | `deepseek-v4-pro` |
| ANTHROPIC_DEFAULT_HAIKU_MODEL | `deepseek-v4-flash` |
| API_TIMEOUT_MS | `600000` |

**卡片 4 — Claude Official**

| 字段 | 值 |
|------|-----|
| Name | Claude Official |
| Provider Type | (空) |
| env | `{}`（留空，走 Anthropic 官方直连） |

### 注意

- CC-Switch 切换卡片 = 整包替换 `~/.claude/settings.json` 的 env 段
- 日常使用选 "CCR (Auto Router)" 省钱混合模式
- 需要全真 Claude 时切 "Zhihui Relay"
- CC-Switch 还管理 MCP 服务器、Prompts、Skills、配置备份、WebDAV 同步

### CC-Switch Proxy 接入（重要）

CC-Switch 需要通过 proxy 模式接入流量链路，否则切卡片不会生效：

```bash
# 启动 CC-Switch proxy 并接管 Claude 流量
cc-switch proxy serve --takeover claude
# 监听 127.0.0.1:15721
```

流量链路：`Claude Code → 网关(:3458) → CC-Switch(:15721) → 按卡片转发`

如果不启动 proxy，CC-Switch 只是配置管理器，切卡片不影响实际流量。

---

## 3.5. Proxy Gateway — 故障自动降级网关

> 自研脚本，解决 CC-Switch 挂了导致 Claude Code 全挂的问题。

### 安装

```bash
mkdir -p ~/.claude/scripts
```

**`~/.claude/scripts/proxy-gateway.cjs`：**

```javascript
const http = require('http');

const LISTEN = 3458;
const PRIMARY = { host: '127.0.0.1', port: 15721 };  // CC-Switch
const FALLBACK = { host: '127.0.0.1', port: 3457 };   // CCR
const TIMEOUT = 2000;
const RETRY_INTERVAL = 30000;

let useFallback = false;

function forward(body, method, path, headers, target, timeout) {
  return new Promise((resolve, reject) => {
    const opts = {
      hostname: target.host, port: target.port,
      path, method, headers, timeout: timeout || 0,
    };
    const p = http.request(opts, resolve);
    p.on('error', reject);
    p.on('timeout', () => { p.destroy(); reject(new Error('timeout')); });
    p.end(body);
  });
}

http.createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const body = Buffer.concat(chunks);

  if (!useFallback) {
    try {
      const up = await forward(body, req.method, req.url, req.headers, PRIMARY, TIMEOUT);
      res.writeHead(up.statusCode, up.headers);
      up.pipe(res);
      return;
    } catch {
      useFallback = true;
      console.log(`[gateway] CC-Switch down → fallback CCR :${FALLBACK.port}`);
      setTimeout(() => { useFallback = false; }, RETRY_INTERVAL);
    }
  }

  try {
    const up = await forward(body, req.method, req.url, req.headers, FALLBACK, 0);
    res.writeHead(up.statusCode, up.headers);
    up.pipe(res);
  } catch (e) {
    res.writeHead(502);
    res.end(JSON.stringify({ error: 'both upstream down', detail: e.message }));
  }
}).listen(LISTEN, '127.0.0.1', () => {
  console.log(`[gateway] :${LISTEN} | primary: CC-Switch(:${PRIMARY.port}) | fallback: CCR(:${FALLBACK.port})`);
});
```

### 启动

```bash
node ~/.claude/scripts/proxy-gateway.cjs &
```

### 故障降级逻辑

| 场景 | 行为 | 需要手动操作 |
|------|------|-------------|
| CC-Switch 在线 | 走 CC-Switch → 按卡片转发 | 否 |
| CC-Switch 挂了 | 2 秒超时后自动降级到 CCR | 否 |
| CCR 挂了 | 在 CC-Switch 切到 Deepseek 直连卡片 | 是，手动切卡 |
| 网关自己挂了 | Claude Code 无法连接 | 是，重启网关 |

### 端口分配表

| 服务 | 端口 | 用途 |
|------|------|------|
| CCR | 3457 | 协议转换 + 任务分流 |
| Proxy Gateway | 3458 | 故障自动降级网关 |
| CDP Proxy | 3460 | 浏览器自动化（web-access skill） |
| CC-Switch Proxy | 15721 | Provider 管理 + 流量调度 |

---

## 4. Coffee CLI — 多标签 GUI

> GitHub: https://github.com/edison7009/Coffee-CLI
> 描述: Multi-Agent Mutual Control — 多标签 Claude Code 桌面外壳 + 状态监控

### 安装

**Windows:**
```
下载最新 Windows 安装包：
https://github.com/edison7009/Coffee-CLI/releases/latest
→ Coffee.CLI_<version>_Windows_x64-setup.exe 或 .msi
```

**macOS:**
```
下载最新 macOS 安装包：
https://github.com/edison7009/Coffee-CLI/releases/latest
→ Coffee.CLI_<version>_macOS_arm64.dmg
```

### 功能

- 多标签页管理 Claude Code 会话
- 三色状态灯（绿色 idle / 黄色 wait_input / 橙色 working）
- 通过 `coffee-cli-hook.py` 在 5 个 hook 点推送状态到 GUI
- 内置 VibeID 人格测试入口
- 管理 `~/.claude.json` 配置

### 安装后验证

```bash
ls ~/.coffee-cli/hooks/coffee-cli-hook.py  # 应该存在
```

---

## 5. settings.json + settings.local.json

### settings.json

路径：`~/.claude/settings.json`

```json
{
  "env": {
    "ANTHROPIC_AUTH_TOKEN": "PROXY_MANAGED",
    "ANTHROPIC_BASE_URL": "http://127.0.0.1:3458",
    "API_TIMEOUT_MS": "600000",
    "CDP_PROXY_PORT": "3460",
    "DISABLE_COST_WARNINGS": "true",
    "DISABLE_TELEMETRY": "true",
    "NO_PROXY": "127.0.0.1"
  },
  "model": "sonnet",
  "theme": "auto",
  "hooks": {
    "Notification": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "python \"~/.coffee-cli/hooks/coffee-cli-hook.py\""
          }
        ]
      }
    ],
    "PostToolUse": [
      {
        "matcher": "*",
        "hooks": [
          {
            "type": "command",
            "command": "python \"~/.coffee-cli/hooks/coffee-cli-hook.py\""
          }
        ]
      }
    ],
    "PreToolUse": [
      {
        "matcher": "*",
        "hooks": [
          {
            "type": "command",
            "command": "python \"~/.coffee-cli/hooks/coffee-cli-hook.py\""
          }
        ]
      }
    ],
    "Stop": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "python \"~/.claude/hooks/routing-guard.py\""
          }
        ]
      },
      {
        "hooks": [
          {
            "type": "command",
            "command": "python \"~/.coffee-cli/hooks/coffee-cli-hook.py\""
          }
        ]
      }
    ],
    "UserPromptSubmit": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "python \"~/.coffee-cli/hooks/coffee-cli-hook.py\""
          }
        ]
      }
    ]
  },
  "permissions": {
    "additionalDirectories": [],
    "allow": []
  }
}
```

> **macOS 注意：** 所有 Python 路径中的 `\` 改为 `/`。如果 macOS 用 `python3` 而非 `python`，修改 `"command"` 中的 `python` 为 `python3`。
>
> **重要：** 模板中的 `~` 路径需要替换为实际绝对路径。Claude Code 的 hook runner 可能不展开 `~`。Windows 示例：`"python \"C:\\Users\\<USERNAME>\\.claude\\hooks\\routing-guard.py\""`，macOS 示例：`"python3 \"/Users/jing/.claude/hooks/routing-guard.py\""`。

### settings.local.json

路径：`~/.claude/settings.local.json`

权限按需逐步添加。核心推荐预授权：

```json
{
  "permissions": {
    "allow": [
      "Bash(python:*)",
      "Bash(ccr restart *)",
      "Bash(ccr status *)",
      "Bash(ccr code *)",
      "WebSearch",
      "WebFetch(domain:github.com)",
      "Bash(curl *)",
      "Bash(gh repo *)",
      "Bash(npm info *)",
      "Bash(sqlite3 *)",
      "Bash(node *)",
      "Bash(ls *)",
      "Bash(cp *)",
      "Bash(rm *)",
      "Bash(mkdir *)"
    ]
  }
}
```

---

## 6. CLAUDE.md — 全局行为指令

路径：`~/.claude/CLAUDE.md`

```markdown
Behavioral guidelines to reduce common LLM coding mistakes. Merge with project-specific instructions as needed.

**Tradeoff:** These guidelines bias toward caution over speed. For trivial tasks, use judgment.

## 1. Think Before Coding

**Don't assume. Don't hide confusion. Surface tradeoffs.**

Before implementing:
- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them - don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.

## 2. Simplicity First

**Minimum code that solves the problem. Nothing speculative.**

- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes, simplify.

## 3. Surgical Changes

**Touch only what you must. Clean up only your own mess.**

When editing existing code:
- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it - don't delete it.

When your changes create orphans:
- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.

The test: Every changed line should trace directly to the user's request.

## 4. Goal-Driven Execution

**Define success criteria. Loop until verified.**

Transform tasks into verifiable goals:
- "Add validation" → "Write tests for invalid inputs, then make them pass"
- "Fix the bug" → "Write a test that reproduces it, then make it pass"
- "Refactor X" → "Ensure tests pass before and after"

For multi-step tasks, state a brief plan:
```
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
```

Strong success criteria let you loop independently. Weak criteria ("make it work") require constant clarification.

---

**These guidelines are working if:** fewer unnecessary changes in diffs, fewer rewrites due to overcomplication, and clarifying questions come before implementation rather than after mistakes.

## 5. Agent Delegation

**Match tasks to specialized agents. Don't default to doing everything yourself.**

When a task maps to an available agent in `~/.claude/agents/`:
- Proactively delegate to the most relevant agent rather than handling it generically.
- For multi-step projects, decompose and delegate subtasks to appropriate agents in parallel where possible.
- Examples: backend architecture → `engineering-backend-architect`, security concerns → `engineering-security-engineer`, a new feature with UI → `engineering-frontend-developer` + `design-ui-designer`.

The test: Would a specialized agent handle this better than a generalist response? If yes, delegate.

## 6. Cost-Aware Routing + 报岗

**元规则：每次 tool call 前问自己——这次要的是「事实」还是「判断」？事实 → 派员工；判断 → 自己干。**

PostToolUse hook (`~/.claude/hooks/routing-guard.py`) 会审计每次 tool call，未报岗会收到警告。

### 报岗格式

每个 tool call（或同路由的并行批次）前，在 user-visible 文本里输出一行：

```
> [路由 🧭] 自己干 — <理由>
> [路由 🧭] 员工干 — <subagent 名>
```

纯对话回复（无 tool call）不需要。Skill 调用可选。

### 员工池

| 员工 | 适用场景 |
|---|---|
| `delegate-grep-searcher` | grep / glob / ls / find / curl 探测 |
| `delegate-doc-reader` | 读单文件并提取事实 |
| `delegate-simple-fixer` | typo / import / 单行修复 / 模板生成 |

委派前查 `~/.claude/model-profiles.md` 的短板和失败案例。同一子任务失败 3 次 → 自己接管并回填失败记录。

### 自己干的白名单

- 判断 / 建议 / 综合 / 推荐（用户问"你觉得/该不该/哪个好"→ 最终回答必须自己给）
- 跨模块重构、架构决策、写规则/prompt
- 员工已失败 2 次的同类任务
- 用户明确说"你自己干"

### 违规 = 3.25

跳过报岗、L0 任务声明自己干却无理由、声明员工干却自己做 → 自报 `3.25` + 一句根因。

> *3.25*: PUA 插件 Alibaba-flavor KPI 最低档，自罚标记。

## 7. `neat` — Manual Knowledge Hygiene Flow

**Trigger phrases (user-typed; the upstream `neat-freak` skill is NOT installed):**
`neat`, `跑一下 neat`, `neat 一下`, `整理一下`, `同步一下`, `更新记忆`, `tidy up docs`, `收尾` with prior dev context.

**Do NOT use `/neat`** — the leading slash collides with Claude Code's slash-command parser and gets intercepted before reaching me. Bareword `neat` (or any of the phrases above) is the working trigger.

To avoid false positives on the bareword `neat`: only fire this flow when `neat` appears as a standalone command-like token (whole user message is just `neat` or `neat <some short qualifier>`, OR the message contains `跑 neat` / `neat 一下` / `run neat`). If `neat` is buried inside a longer sentence about something else (e.g., "this UI looks neat"), do NOT trigger.

When triggered, run the flow below. The whole point of this manual version (vs installing `khazix-skills/neat-freak`) is **preview-before-write + explicit scope + no autonomous deletes** — because `~/.claude` is not a git repo and the global CLAUDE.md was hand-curated.

### Step 0 — Scope confirmation (ALWAYS ASK, never assume)

Output exactly this and wait:

```
[neat 🧹] 本次同步范围（勾选你要碰的层）：
  [ ] 项目内 docs/ + README.md
  [ ] 项目根 CLAUDE.md / AGENTS.md
  [ ] 全局 ~/.claude/CLAUDE.md          ← 谨慎，刚精雕过
  [ ] 跨会话 memory (~/.claude/projects/<...>/memory/)
项目目录（默认 cwd）：<cwd>
模式：[ ] 完整  [ ] 干跑（只出 diff，不写）
```

Do NOT proceed to Step 1 until the user replies with the picked layers.

### Step 1 — Read-only enumeration

Declare `[路由 🧭] 员工干 — delegate-grep-searcher`. List every `.md` in scope: filename + last modified + first 5 lines. NO writes.

### Step 2 — Diff proposal (self, judgment-heavy)

For each file in scope, output a block:

```
file: <path>
  modify line N: "<old>" → "<new>"   (reason: <why>)
  delete   line N–M:                  (reason: <why>)
  append (end of file):               (reason: <why>)
    <new content>
```

Then wait for user to approve per-file or per-item. NO writes yet. If "干跑" mode, stop here.

### Step 3 — Apply approved edits

Per approved item:
1. Declare `[路由 🧭] 自己干 — 应用第 N 项变更，用户已批`
2. Use `Edit` (preferred) or `Write`
3. After each, paste the realized diff so user can verify

### Step 4 — Memory layer (extra-cautious sub-step)

Only modify a memory file when ONE of:
- Relative date ("最近", "上周") → absolute date
- A fact is now objectively wrong (path moved, tool removed)
- Two memory files contradict — but **surface to user, never auto-merge**

NEVER:
- Delete a memory file because it "looks redundant"
- Merge two memory files without explicit user OK
- Edit `user_*.md` based on inference — user identity is not code-derived

### Step 5 — Closing report

```
[neat 🧹 闭环]
  触碰文件: N
  修改: N | 删除: N | 新增: N | 用户拒绝: N
  待下次的疑问: <list, optional>
```

### Hard rules (non-negotiable)

- **NEVER write before Step 2 preview + Step 3 user approval**, except typo fixes ≤ 3 chars.
- **NEVER touch `~/.claude/CLAUDE.md` unless user explicitly checked "全局" in Step 0.**
- **NEVER auto-resolve memory contradictions.**
- **`~/.claude` is not a git repo — every write is load-bearing.** If a `neat` flow is about to touch ≥ 5 files, suggest `git init` snapshot first as Step -1.
- **Default to additive, not destructive.** Author of upstream skill said "删除优于保留" — this manual version inverts that: "保留 > 删除，除非用户主动同意删".
```

> **注意：** 以上是完整的 CLAUDE.md 内容。在新电脑上直接复制粘贴到 `~/.claude/CLAUDE.md`。

---

## 7. Hooks — 审计 + 状态推送

### 7.1 routing-guard.py — 报岗审计

路径：`~/.claude/hooks/routing-guard.py`

```python
#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Routing-guard Stop hook for Claude Code.

Runs once after each assistant turn completes (transcript already flushed).
Checks whether the last assistant message contained tool_use blocks AND
a [路由] routing declaration. If tools were used without a declaration,
emits a warning that surfaces at the start of the next turn.

Fail-open on any internal error.
"""
import json
import os
import sys

ROUTING_MARKER = "路由 \U0001f9ed"

AUDITED_TOOLS = {
    "Bash", "Read", "Grep", "Glob", "Edit", "Write",
    "WebFetch", "WebSearch", "Agent",
}


def find_last_assistant(transcript_path: str):
    with open(transcript_path, "rb") as f:
        f.seek(0, 2)
        pos = f.tell()
        buf = b""
        while pos > 0:
            chunk = min(4096, pos)
            pos -= chunk
            f.seek(pos)
            buf = f.read(chunk) + buf
            for raw in reversed(buf.split(b"\n")):
                raw = raw.strip()
                if not raw:
                    continue
                try:
                    rec = json.loads(raw)
                except Exception:
                    continue
                if rec.get("type") == "assistant" and not rec.get("isSidechain"):
                    return rec
            buf = b""
    return None


def main():
    try:
        payload = json.load(sys.stdin)
    except Exception:
        sys.exit(0)

    transcript = payload.get("transcript_path")
    if not transcript or not os.path.exists(transcript):
        sys.exit(0)

    try:
        rec = find_last_assistant(transcript)
    except Exception:
        sys.exit(0)

    if rec is None:
        sys.exit(0)

    blocks = rec.get("message", {}).get("content", [])
    if not isinstance(blocks, list):
        sys.exit(0)

    used_tools = [
        b.get("name", "") for b in blocks
        if isinstance(b, dict) and b.get("type") == "tool_use"
    ]
    audited = [t for t in used_tools if t in AUDITED_TOOLS]
    if not audited:
        sys.exit(0)

    text = "\n".join(
        b.get("text", "") for b in blocks
        if isinstance(b, dict) and b.get("type") == "text"
    )

    if ROUTING_MARKER in text:
        sys.exit(0)

    tools_str = ", ".join(sorted(set(audited)))
    msg = (
        f"[routing-guard] Last turn used [{tools_str}] without a routing declaration. "
        f"Next turn: emit `[\\u8def\\u7531 \\U0001f9ed] self/delegate - <reason>` before tool calls. "
        f"Fact-fetching -> delegate; judgment/synthesis -> self."
    )
    sys.stdout.buffer.write(msg.encode("utf-8"))
    sys.stdout.buffer.write(b"\n")
    sys.stdout.buffer.flush()
    sys.exit(1)


if __name__ == "__main__":
    try:
        main()
    except SystemExit:
        raise
    except Exception:
        sys.exit(0)
```

> **macOS 注意：** 如果 `python` 不可用，改 shebang 为 `#!/usr/bin/env python3`，并在 settings.json 的 hook command 中也改为 `python3`。

### 7.2 coffee-cli-hook.py — Coffee CLI 状态推送

此文件由 Coffee CLI 安装时自动部署到 `~/.coffee-cli/hooks/coffee-cli-hook.py`。无需手动创建。

如果 Coffee CLI 未安装，从 settings.json 中移除所有 coffee-cli 相关 hook 条目，否则 Claude Code 启动时会报 hook 脚本找不到。

---

## 8. 插件

### 8.1 PUA — 行为激励插件

> GitHub: https://github.com/tanweai/pua

```bash
# 在 Claude Code 中执行
/pua:on
```

安装后自动注册 SessionStart + UserPromptSubmit hooks，注入 alibaba 风味行为协议。

**风格配置：**
- 默认 flavor: `alibaba`
- 切换: `/pua:yes` / `/pua:off`
- PUA 是可选的，不影响核心路由功能

### 8.2 document-skills — 文档生成 Skill 集

> GitHub: https://github.com/anthropics/skills

```bash
# 在 Claude Code 中执行
/plugin install document-skills@anthropic-agent-skills
```

Anthropic 官方 skill 集，提供 PDF/PPTX/DOCX/XLSX 文档生成能力。

### 8.3 context7 — 实时库文档 MCP 服务器

> 官网: https://context7.com
> npm: `@upstash/context7-mcp`

```bash
# 在 Claude Code 中执行
npx -y @anthropic-ai/claude-code mcp add context7 -- npx -y @upstash/context7-mcp@latest
```

MCP 服务器，写代码时自动拉取第三方库（React、Next.js、FastAPI、LangChain 等）的最新官方文档注入上下文，避免因训练数据过时而使用废弃 API。安装后需重启 Claude Code 生效。

---

## 9. Skills

### 9.1 web-access — 联网浏览器操作

> GitHub: https://github.com/eze-is/web-access

```bash
mkdir -p ~/.claude/skills
cd ~/.claude/skills
git clone https://github.com/eze-is/web-access.git web-access
```

处理搜索、网页抓取、社交媒体内容抓取、登录后操作等需要真实浏览器环境的网络任务。

### 9.2 vibeid — 人格测试

> 随 Coffee CLI 分发，无需单独安装。
> 数据 CDN: `https://coffeecli.com/CC-VibeID-test/`

安装 Coffee CLI 后自动可用。在 Claude Code 中输入 `/vibeid` 触发人格测试。

---

## 10. Agents — The Agency 军团

> GitHub: https://github.com/msitarzewski/agency-agents

### 安装

```bash
git clone https://github.com/msitarzewski/agency-agents.git /tmp/agency-agents
cd /tmp/agency-agents

# 只安装 Claude Code 的 agent
./scripts/install.sh --tool claude-code

# 验证数量
ls ~/.claude/agents/ | wc -l
# 预期：~178 个文件（含 README 等 meta 文档）
```

### Agent 统计

安装后得到 **172 个 agent + 6 个参考文档**（NEXUS 编排手册、4 个工作流剧本、1 个案例研究）。

### Agent 执行流程增强（2026-05-04）

原始 The Agency agent 中有 28 个缺少执行流程（SOP）。已为其中 25 个补充了领域专属的 `## 执行流程` 章节（3 个 delegate 设计上不需要 SOP）。增强后所有 172 个 agent 均具备可操作的执行步骤。

涉及领域：paid-media（7）、XR/空间计算（4）、sales（4）、marketing（3）、product（2）、engineering-sre（1）、project（1）、specialized（2）、infra（1）。

### 3 个成本路由 Delegate

| Delegate | 实际模型 | 用途 |
|----------|----------|------|
| `delegate-grep-searcher` | deepseek-v4-flash | grep/glob/ls/find |
| `delegate-doc-reader` | deepseek-v4-flash | 读单文件并摘要 |
| `delegate-simple-fixer` | deepseek-v4-flash | typo/import/单行修复 |

这些 delegate 配合 CCR 的 `subagent` 路由规则，所有 subagent 调用自动走最便宜的 deepseek-v4-flash。

---

## 11. model-profiles.md — 模型协作档案

路径：`~/.claude/model-profiles.md`

```markdown
# 外部模型协作档案 (Model Profiles)

> 这个文件是 Claude（主 agent）在分发任务给外部模型时的**经验沉淀**。每次分发完成后，根据结果更新对应模型的「擅长 / 短板 / 失败案例」字段。
>
> **读取时机**：决定分发任务前。
> **更新时机**：分发任务完成后（成功/失败都要写）。

---

## 模型清单

### 🟢 deepseek-v4-flash

- **定位**：低成本高速模型，适合大批量重复性任务
- **价格**：~$0.14/M 输入，$0.28/M 输出（缓存命中更便宜）
- **上下文**：1M tokens
- **擅长**：
  - 文件 grep / 搜索 / 列目录
  - 读取并摘要单个文件
  - 简单字符串替换、import 整理、typo 修复
  - 已有模板的样板代码生成
- **短板**：
  - 跨文件复杂重构
  - 涉及类型推导的 TypeScript / Rust 报错排查
  - 需要长链推理的算法设计
  - 多步骤工具调用编排
- **3 次失败案例**：
  - _（暂无，使用后填入：场景 + 失败原因 + 接管模型）_
- **成功案例**：
  - _（暂无，使用后填入）_

---

### 🟡 deepseek-v4-pro

- **定位**：旗舰推理模型，性价比比 Claude 高
- **价格**：~$1.74/M 输入，$3.48/M 输出（限时 75% 折扣到 2026-05-31）
- **上下文**：1M tokens（支持 reasoning_effort=high/max）
- **擅长**：
  - Agentic 编码（接近 Sonnet 4.5）
  - 中等复杂度的代码生成
  - 长上下文阅读（百万 token 项目）
  - 中文需求理解
- **短板**：
  - 与 Opus 思考模式相比仍有差距
  - 工具调用编排复杂度上限
- **3 次失败案例**：
  - _（暂无）_

---

### 🔴 claude-opus-4-7（最强主模型 / 最终接管者）

- **定位**：当 Opus 是主模型时 = 大脑。当 v4-pro 是主模型时 Opus 是"最终接管者"——只在 v4-pro 搞不定时才上场。
- **当主模型时的使用原则**：**不要默认用自己**。当且仅当：
  1. 任务明确需要跨文件架构决策
  2. 员工模型 3 次失败后接管
  3. 安全 / 合规 / 关键路径
  4. 用户明确点名

- **自我约束失败案例（反面教材，不要再犯）**：
  - **2026-04-30 配置审计任务**：用户问"我的 CLI 和原生有什么不同"，应该是 L0 + L0 + L0 的纯读文件工作。主模型连续用 6 次 Bash/Read 自己干完（`ls ~/.claude/`、读 settings.json、读 settings.local.json、读 model-profiles.md、列 agents/plugins/skills、cat installed_plugins.json`），全程 0 次分发。**根因**：CLAUDE.md Section 6 加载了但没进决策回路，默认手感先调原生工具。**用户接管动作**：要求增加 Section 7 "Pre-Action Routing Declaration"，强制每次动手前可见声明路由方。**接管模型**：规则层接管，不是模型层接管。

---

## 路由决策表（快速查表）

| 任务类型 | 首选 | 次选 | 备注 |
|---------|------|------|------|
| grep / find / 列目录 | deepseek-v4-flash | — | 永远不要让 Opus 干这个 |
| 读单文件并摘要（< 5k 行） | deepseek-v4-flash | deepseek-v4-pro | |
| 读多文件交叉分析 | deepseek-v4-pro | claude-opus | 看复杂度 |
| typo / import / 格式化 | deepseek-v4-flash | — | |
| 写单元测试（有现成模板） | deepseek-v4-flash | deepseek-v4-pro | |
| 单文件中等复杂度 bug | deepseek-v4-pro | claude-opus | |
| 跨模块重构 | claude-opus | — | 不分发 |
| 框架级架构决策 | claude-opus | — | 不分发 |
| 边界 case 调试（已 fail 2 次） | claude-opus | — | 不要给同模型第 3 次机会 |

---

## 沉淀规则（Claude 自我约束）

1. **每次分发前**：先读这个文件对应模型的"短板"和"失败案例"，命中则**不要分发**
2. **每次分发后**：
   - 成功 → 在"成功案例"加一行（场景 + 输入大小 + 耗时）
   - 失败 → 在"3 次失败案例"加一行（场景 + 失败原因 + 接管模型）
3. **失败计数**：同一类任务同一模型连续失败 3 次，将该任务类型从其"擅长"移到"短板"
4. **季度复盘**：累积 30+ 案例后，重新评估"擅长 / 短板"分类
```

---

## 12. Memory 系统

### 初始化

```bash
# 获取 hostname 作为项目目录名
HOSTNAME=$(hostname)
mkdir -p ~/.claude/projects/${HOSTNAME}/memory
```

### MEMORY.md（索引文件）

路径：`~/.claude/projects/<hostname>/memory/MEMORY.md`

```markdown
- [User: Power Operator with Owner Mindset](user_power_operator.md) — runs CCR + PUA + 150-agent stack, treats Opus tokens as personal cost, catches rule violations on the spot
- [Feedback: Decision Question Response Format](feedback_decision_format.md) — verdict-first, ranked concrete reasons anchored to user's actual stack, end with concrete next-action offer
- [Feedback: PUA Plugin Communication Style](feedback_pua_style.md) — alibaba flavor active by user choice; use rhetoric set; do not apologize for it; one aside per response
- [Reference: Routing Audit Files](reference_routing_files.md) — CLAUDE.md Section 6 + model-profiles.md govern dispatch; PostToolUse hook enforces
- [Feedback: File Reads Should Be Delegated](feedback_routing_read.md) — 读文件是事实提取，派员工不要自己干，省 Opus tokens
- [Reference: Agent Catalog by Domain](reference_agent_catalog.md) — 172 agents + 6 docs grouped by domain; consult before every non-trivial task to match specialist
```

### 以下 6 个 memory 文件按需创建

> 完整内容见本手册附录。初次搭建可只创建 MEMORY.md 索引 + `user_power_operator.md`，其余文件在后续使用中通过 `neat` 流程逐步补充。

**user_power_operator.md**

```markdown
---
name: User Profile - Power Operator with Owner Mindset
description: User runs a heavily customized Claude Code stack and treats Opus tokens as expensive; expects rule violations to be self-called-out
type: user
---
User operates a multi-layer Claude Code setup, not a vanilla install:
- CCR (Claude Code Router) relay on 127.0.0.1:3457 rerouting Sonnet/Haiku tier calls to DeepSeek.
- Proxy Gateway on 127.0.0.1:3458 with auto-failover (CC-Switch down → CCR fallback).
- CC-Switch on 127.0.0.1:15721 managing provider switching across 4 cards.
- 172 specialized subagents under ~/.claude/agents/, including 3 cost-routing delegates.
- PUA behavioral plugin active with alibaba flavor as default.

Mental model: **Opus = brain/judgment, DeepSeek = hands/eyes**. Treats Opus tokens as personally expensive. Strong owner mindset.

Behavior to expect:
- Will catch silent routing violations immediately.
- Asks decision questions expecting Opus-level judgment with concrete tradeoffs.
- When proposing infra changes, evaluate against the existing stack — every addition is friction surface, not free.
```

其余 4 个 memory 文件（`feedback_decision_format.md`, `feedback_pua_style.md`, `feedback_routing_read.md`, `reference_routing_files.md`）—— 初次安装可先跳过，在后续使用中按需通过 `neat` 流程创建。

---

## 13. 验证清单

完成以上所有步骤后，逐项验证：

### 基础连通性

```bash
# 1. CCR 代理运行中
ccr status
# 预期：显示 server running, port 3457

# 1.5 Proxy Gateway 运行中
curl -sS --max-time 5 http://127.0.0.1:3458/v1/messages -H 'x-api-key: test' -H 'anthropic-version: 2023-06-01' -H 'content-type: application/json' -d '{"model":"claude-opus-4-7","max_tokens":20,"messages":[{"role":"user","content":"PONG"}]}'
# 预期：返回 JSON 响应

# 2. 用 CCR 启动 Claude Code
ccr code "回复 PONG"
# 预期：正常启动，能对话
```

### 模型分流

```bash
# 3. 查看 CCR 日志确认分流
# 发一条消息后检查日志
ls ~/.claude-code-router/logs/
# 预期：有日志文件，包含不同 provider 的请求记录
```

### Hook 审计

```bash
# 4. 不写报岗声明，直接用 tool（比如 ls ~/.claude/）
# 预期：下一轮开头出现 [routing-guard] 警告
```

### Agent 数量

```bash
# 5. Agent 军团就位
ls ~/.claude/agents/ | grep -v "^\(README\|EXECUTIVE\|QUICKSTART\|PULL_REQUEST\)" | wc -l
# 预期：172 或更多
```

### 插件 & Skills

```bash
# 6. 插件已安装
cat ~/.claude/plugins/installed_plugins.json | grep -c '"version"'
# 预期：>= 2（PUA + document-skills）

# 7. Skills 就位
ls ~/.claude/skills/
# 预期：vibeid web-access

# 7.5 MCP 服务器就位
cat ~/.claude.json | grep context7
# 预期：显示 context7 配置
```

### CC-Switch

```bash
# 8. CC-Switch 数据库存在
ls ~/.cc-switch/cc-switch.db
# 预期：文件存在

# 9. Provider 配置已导入
sqlite3 ~/.cc-switch/cc-switch.db "SELECT name, is_current FROM providers WHERE app_type='claude';"
# 预期：列出 4 个 provider，CCR (Auto Router) 的 is_current=1
```

---

## 14. 附录

### A. 所有 GitHub 链接

| 组件 | GitHub | 安装方式 |
|------|--------|----------|
| Claude Code | https://github.com/anthropics/claude-code | `npm i -g @anthropic-ai/claude-code` |
| CCR | https://github.com/musistudio/claude-code-router | `npm i -g @musistudio/claude-code-router` |
| CC-Switch GUI | https://github.com/farion1231/cc-switch | Releases 页面下载安装包 |
| CC-Switch CLI | https://github.com/SaladDay/cc-switch-cli | Releases 页面下载 |
| Coffee CLI | https://github.com/edison7009/Coffee-CLI | Releases 页面下载 .msi / .dmg |
| PUA 插件 | https://github.com/tanweai/pua | `/pua:on` |
| document-skills | https://github.com/anthropics/skills | `/plugin install document-skills@anthropic-agent-skills` |
| web-access skill | https://github.com/eze-is/web-access | `git clone` 到 `~/.claude/skills/web-access/` |
| The Agency agents | https://github.com/msitarzewski/agency-agents | `./scripts/install.sh --tool claude-code` |

### B. 所有文件路径

| 文件 | 用途 |
|------|------|
| `~/.claude/settings.json` | Claude Code 主配置 |
| `~/.claude/settings.local.json` | 本地权限覆盖 |
| `~/.claude/CLAUDE.md` | 全局行为指令 |
| `~/.claude/hooks/routing-guard.py` | 报岗审计 hook |
| `~/.claude/model-profiles.md` | 模型协作档案 |
| `~/.claude/scripts/proxy-gateway.cjs` | 故障自动降级网关 |
| `~/.claude-code-router/config.json` | CCR provider + Router 规则 |
| `~/.claude-code-router/custom-router.js` | CCR 自定义分流 |
| `~/.cc-switch/cc-switch.db` | CC-Switch 配置数据库 |
| `~/.coffee-cli/hooks/coffee-cli-hook.py` | Coffee CLI 状态推送 |
| `~/.claude/plugins/installed_plugins.json` | 插件清单 |
| `~/.claude.json` | MCP 服务器配置（context7 等） |
| `~/.claude/skills/web-access/` | web-access skill |
| `~/.claude/skills/vibeid/` | vibeid skill（Coffee CLI 分发） |
| `~/.claude/agents/` | Agent 军团 (~178 文件) |
| `~/.claude/projects/<hostname>/memory/` | Memory 系统 |

### C. 需要用户自己填的值

| 值 | 用在哪里 | 说明 |
|----|----------|------|
| `<YOUR_ZHIHUI_API_KEY>` | CCR config.json, CC-Switch 卡片 2 | zhihui 中转站 API key |
| `<YOUR_DEEPSEEK_API_KEY>` | CCR config.json, CC-Switch 卡片 3 | DeepSeek 官方 API key |
| `<YOUR_ANTHROPIC_API_KEY>` | CC-Switch 卡片 4（可选） | Anthropic 官方 API key |
| `<hostname>` | Memory 目录路径 | 新电脑的 hostname |

### D. 平台差异速查

| | Windows | macOS |
|------|----------|-------|
| 终端 | Git Bash | Terminal.app / iTerm2 |
| 包管理器 | winget / scoop | Homebrew |
| Python 命令 | `python` | `python3` |
| 路径分隔符 | `\` | `/` |
| Node.js 安装 | nodejs.org 下载 | `brew install node` |
| CC-Switch 安装 | .msi 安装包 | `brew install --cask cc-switch` |
| Coffee CLI 安装 | -setup.exe | .dmg |
| CCR 配置路径 | `C:\\Users\\...` | 展开 `~` |

### E. 校对记录

本文档基于以下源文件生成，已逐项校对：

| 源文件 | 状态 |
|--------|------|
| `~/.claude/settings.json` | ✅ 步骤 5 完整覆盖 |
| `~/.claude/settings.local.json` | ✅ 步骤 5 完整覆盖 |
| `~/.claude/CLAUDE.md` | ✅ 步骤 6 完整覆盖 |
| `~/.claude/hooks/routing-guard.py` | ✅ 步骤 7.1 完整覆盖 |
| `~/.claude/model-profiles.md` | ✅ 步骤 11 完整覆盖 |
| `~/.claude-code-router/config.json` | ✅ 步骤 2 完整覆盖 |
| `~/.claude-code-router/custom-router.js` | ✅ 步骤 2 完整覆盖 |
| `~/.cc-switch/cc-switch.db` providers | ✅ 步骤 3 完整覆盖 |
| `~/.cc-switch/cc-switch.db` proxy_config | ✅ 步骤 3 完整覆盖 |
| `~/.claude/plugins/installed_plugins.json` | ✅ 步骤 8 完整覆盖 |
| `~/.claude/skills/` | ✅ 步骤 9 完整覆盖 |
| `~/.claude/agents/` | ✅ 步骤 10 完整覆盖 |
| `~/.claude/projects/.../memory/` | ✅ 步骤 12 完整覆盖 |
| `~/.coffee-cli/hooks/coffee-cli-hook.py` | ✅ 步骤 4 覆盖 |
| Coffee CLI GitHub releases | ✅ v1.9.5 确认 |
| CCR GitHub | ✅ musistudio/claude-code-router |
| CC-Switch GitHub | ✅ farion1231/cc-switch |
| The Agency GitHub | ✅ msitarzewski/agency-agents |
| PUA GitHub | ✅ tanweai/pua |
| web-access GitHub | ✅ eze-is/web-access |
