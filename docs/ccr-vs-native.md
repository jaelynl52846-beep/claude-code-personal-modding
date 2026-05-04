# CCR Code vs Native Claude Code — 差异总览

> 生成日期：2026-05-04 | 基于 `C:\Users\<USERNAME>\.claude\` 配置环境实际文件

---

## 1. 概览

**CCR Code** = Claude Code + **CCR 代理路由** + **CC-Switch 管理面板** + **172 agent 军团** + **PUA 行为层** + **报岗审计**

改动层级（从底到顶）：

```
API 请求 → Proxy Gateway (:3458) → CC-Switch (:15721) → CCR Proxy (:3457) → custom-router.js → zhihui / DeepSeek 分流
                ↕ 网关自动降级：CC-Switch 挂了 → 直接走 CCR
                ↕ CC-Switch 管理 provider 切换（4 张卡片一键切线路）
                ↕ CDP Proxy (:3460) 独立处理浏览器自动化
模型选择 → 6 条 Router 规则自动按任务类型分发
行为指令 → CLAUDE.md 7 节自定义 + model-profiles.md 协作档案
审计钩子 → routing-guard.py 每轮检查报岗声明
插件层   → PUA (alibaba) + document-skills + vibeid + web-access
Agent 层 → 172 agent + 3 delegate 成本路由
```

原生 Claude Code：上述全部不存在。

---

## 2. API 路由层

### 2.1 CCR Proxy (`~/.claude-code-router/`)

CCR 是 npm 包 `@musistudio/claude-code-router`，全局安装。

**启动方式：** `ccr code` （代替原生 `claude`）

**config.json — 2 个 Provider + 端口 3457：**

| Provider | API 地址 | 承载模型 |
|----------|----------|----------|
| `zhihui` | `https://<YOUR_RELAY_URL>/v1/messages` | claude-opus-4-7, claude-sonnet-4-6, claude-haiku-4-5 |
| `deepseek` | `https://api.deepseek.com/anthropic/v1/messages` | deepseek-v4-pro, deepseek-v4-flash |

**Router — 6 条按任务类型自动分流规则：**

| 规则 | 任务类型 | 路由到 | 目的 |
|------|----------|--------|------|
| `default` | 主对话 | zhihui → claude-opus-4-7 | 判断/推理，该花就花 |
| `think` | 思考模式 | zhihui → claude-opus-4-7 | 深度推理 |
| `longContext` | 长上下文 | deepseek → deepseek-v4-pro | 百万 token 阅读，v4-pro 够用 |
| `background` | 后台任务 | deepseek → deepseek-v4-flash | 最便宜 |
| `subagent` | 子 agent | deepseek → deepseek-v4-flash | 员工干活，不需 Opus |
| `webSearch` | 网页搜索 | deepseek → deepseek-v4-flash | 搜索摘要即可 |

**custom-router.js 分流逻辑：**

```javascript
// claude-* 模型 → zhihui 中转站（自动剥 [1m] 后缀）
// deepseek-* 模型 → DeepSeek 直连（零差价）
// 其他兜底 → deepseek-v4-flash
```

**Transformer — API 格式转换：** 两个 provider 都配置了 `"transformer": {"use": ["Anthropic"]}`，CCR 在转发时自动做 Anthropic ↔ DeepSeek API 格式互转，保证 Claude Code 始终以 Anthropic 协议通信，对上层透明。

**对比原生：** 原生 Claude Code 所有请求直连 Anthropic API，无分流、无格式转换。

### 2.2 CC-Switch 管理面板

**安装位置：** `C:\Users\<USERNAME>\CC-Switch\cc-switch.exe`（便携版 28MB）+ `C:\Users\<USERNAME>\cc-switch-cli\cc-switch.exe`（CLI 版）

**数据库：** `~/.cc-switch/cc-switch.db`（SQLite，15 张表）

**4 张 Provider 卡片（一键切换整套 settings.json）：**

| 卡片 | BASE_URL | Opus | Sonnet | Haiku | 当前 |
|------|----------|------|--------|-------|------|
| CCR (Auto Router) | `127.0.0.1:3457` | claude-opus-4-7 | deepseek-v4-pro | deepseek-v4-flash | ✅ |
| Zhihui Relay | `<YOUR_RELAY_URL>` | claude-opus-4-7 | claude-sonnet-4-6 | claude-haiku-4-5 | |
| DeepSeek Direct | `api.deepseek.com` | deepseek-v4-pro | deepseek-v4-pro | deepseek-v4-flash | |
| Claude Official | (空) | (默认) | (默认) | (默认) | |

**能力对比：**

| | 原生 `/model` | CCR + CC-Switch |
|------|-------------|-----------------|
| 切换粒度 | 会话级，手动 | 任务级，自动 |
| 一个会话用几个模型 | 1 个 | 3 个（按任务类型拆分） |
| 成本追踪 | 无 | proxy_request_logs + daily_rollups |
| 熔断/故障转移 | 无 | proxy-gateway.cjs 自动降级（CC-Switch→CCR） |

**CC-Switch 流量接入（2026-05-04 更新）：** CC-Switch 现已正式接入流量链路。通过 `cc-switch proxy serve --takeover claude` 启动后，监听 `:15721`，按选中的卡片转发请求。之前 CC-Switch 仅作为配置管理器，切卡片不影响实际流量。

### 2.3 Proxy Gateway — 故障自动降级

自研 Node.js 脚本（`~/.claude/scripts/proxy-gateway.cjs`），监听 `:3458`。

**降级逻辑：** 请求先试 CC-Switch(:15721)，2 秒无响应自动转 CCR(:3457)。CC-Switch 恢复后 30 秒内自动切回。

**端口分配表：**

| 服务 | 端口 | 用途 |
|------|------|------|
| CCR | 3457 | 协议转换 + 任务分流 |
| Proxy Gateway | 3458 | 故障自动降级网关 |
| CDP Proxy | 3460 | 浏览器自动化（web-access skill） |
| CC-Switch Proxy | 15721 | Provider 管理 + 流量调度 |

### 2.4 settings.json env vars

```json
{
  "ANTHROPIC_AUTH_TOKEN": "PROXY_MANAGED",
  "ANTHROPIC_BASE_URL": "http://127.0.0.1:3458",
  "API_TIMEOUT_MS": "600000",
  "CDP_PROXY_PORT": "3460",
  "DISABLE_COST_WARNINGS": "true",
  "DISABLE_TELEMETRY": "true",
  "NO_PROXY": "127.0.0.1"
}
```

原生只有 `ANTHROPIC_AUTH_TOKEN` 和 `ANTHROPIC_BASE_URL`（连官方 API），其余 5 项是新增。`ANTHROPIC_AUTH_TOKEN` 设为 `PROXY_MANAGED` 表示真实 API key 由 CC-Switch 的 provider 配置管理。`CDP_PROXY_PORT` 将浏览器自动化代理固定在 3460，避免端口冲突。

---

## 3. 行为指令层 (`~/.claude/CLAUDE.md`)

原生 Claude Code：无全局 CLAUDE.md（或空白模板）。

当前 8KB，7 节：

| Section | 标题 | 作用 |
|---------|------|------|
| 1 | Think Before Coding | 不假设、不隐藏困惑、呈现权衡 |
| 2 | Simplicity First | 最少代码解决问题，不搞 speculative abstraction |
| 3 | Surgical Changes | 手术式改动，不碰相邻代码 |
| 4 | Goal-Driven Execution | 把任务转化为可验证目标，loop until verified |
| 5 | Agent Delegation | 匹配到专用 agent 就委派，不自己干 |
| 6 | Cost-Aware Routing + 报岗 | 事实→员工，判断→自己，每次 tool call 前声明 `[路由 🧭]`，违规自罚 3.25 |
| 7 | `neat` | 手动知识整理流程，5 步走，预览-批准-写入 |

Section 6 的报岗格式：
```
> [路由 🧭] 自己干 — <理由>
> [路由 🧭] 员工干 — <subagent 名>
```

员工池：`delegate-grep-searcher` / `delegate-doc-reader` / `delegate-simple-fixer`

---

## 4. Hooks 系统

原生：无 hook。

当前 6 个 hook 注册点：

| Hook 事件 | 脚本 | 触发时机 |
|-----------|------|----------|
| Notification | `coffee-cli-hook.py` | 系统通知时 |
| PostToolUse (`*`) | `coffee-cli-hook.py` | 每次 tool 调用后 |
| PreToolUse (`*`) | `coffee-cli-hook.py` | 每次 tool 调用前 |
| Stop | `routing-guard.py` | 每轮 assistant 结束后 |
| Stop | `coffee-cli-hook.py` | 每轮结束后 |
| UserPromptSubmit | `coffee-cli-hook.py` | 用户提交 prompt 时 |

### routing-guard.py — 报岗审计

Stop hook，每轮 assistant 结束后审计 transcript：如果本轮用了 tool_use（Bash/Read/Grep/Glob/Edit/Write/WebFetch/WebSearch/Agent）但文本中没出现 `[路由 🧭]` 标记 → 输出警告暴露在下一轮开头。

### coffee-cli-hook.py

用户个人 CLI 套件 Coffee CLI 的集成钩子，注册在 `~/.coffee-cli/hooks/`。

---

## 5. 插件 & Skills

### 插件（2 个）

| 插件 | 版本 | 来源 | 作用 |
|------|------|------|------|
| `pua@pua-skills` | 3.2.3 | PUA Skills 市场 | alibaba 风味行为协议，SessionStart/UserPromptSubmit 注入 |
| `document-skills@anthropic-agent-skills` | 12ab35c | Anthropic 官方 | 文档生成 skill 集 |

原生：无。

### MCP 服务器（1 个）

| MCP | 来源 | 作用 |
|-----|------|------|
| `context7` | @upstash/context7-mcp | 写代码时自动拉取第三方库最新官方文档注入上下文，避免使用过时 API |

原生：无。

### Skills（2 个自定义）

| Skill | 位置 | 作用 |
|-------|------|------|
| `vibeid` | `~/.claude/skills/vibeid/` | VibeID 人格测试 |
| `web-access` | `~/.claude/skills/web-access/` | 联网浏览器操作封装 |

原生：无自定义 skill。

---

## 6. Agents

原生：0 个 agent。

当前：**172 个 agent + 6 个参考文档**，存放在 `~/.claude/agents/`，来自 The Agency 项目。

### 执行流程增强（2026-05-04）

原始 agent 中 28 个缺少执行流程 SOP，已为 25 个补充领域专属的 `## 执行流程` 章节（3 个 delegate 不需要）。增强后 172 个 agent 100% 具备可操作执行步骤，从"人设卡"升级为"人设卡 + 操作手册"。

### 按领域统计

| 领域 | 数量 |
|------|------|
| Engineering (后端/前端/安全/AI/DevOps/XR/Game/专用) | ~50 |
| Marketing (SEO/社媒/电商/直播/内容/付费广告) | ~37 |
| Sales (策略/教练/外拓/管道) | ~12 |
| Finance & Legal | ~11 |
| Testing & QA | 8 |
| Design & UX | 8 |
| Product & Project Management | ~10 |
| Support & Operations | ~9 |
| Academic | 5 |
| Specialized (Chief of Staff, MCP Builder, Workflow Architect 等) | ~11 |
| Education & Regional | ~5 |

### 3 个成本路由 Delegate

| Delegate | 实际模型 | 用途 |
|----------|----------|------|
| `delegate-grep-searcher` | deepseek-v4-flash | grep/glob/ls/find |
| `delegate-doc-reader` | deepseek-v4-flash | 读单文件并摘要 |
| `delegate-simple-fixer` | deepseek-v4-flash | typo/import/单行修复 |

### 6 个非 Agent 参考文档

| 文件 | 类型 | 内容 |
|------|------|------|
| `nexus-strategy.md` | 编排手册 | NEXUS 多 agent 协同作战手册（6 阶段 + 质量门禁） |
| `nexus-spatial-discovery.md` | 案例研究 | 8 agent 并行产品发现演习 |
| `workflow-book-chapter.md` | 工作流剧本 | 单 agent 书章节开发流程 |
| `workflow-landing-page.md` | 工作流剧本 | 4 agent 一天交付 Landing Page |
| `workflow-startup-mvp.md` | 工作流剧本 | 7 agent 四周 MVP 流程 |
| `workflow-with-memory.md` | 工作流剧本 | 同上 + MCP memory server 持久化 |

---

## 7. Model Profiles & 报岗协议

### model-profiles.md (`~/.claude/model-profiles.md`)

三模型协作档案，包含：擅长/短板、失败案例、路由决策查表、自我约束规则。

| 模型 | 定位 | 价格（/M tokens） |
|------|------|-------------------|
| deepseek-v4-flash | 低成本高速 | ~$0.14 入 / $0.28 出 |
| deepseek-v4-pro | 旗舰推理 | ~$1.74 入 / $3.48 出 |
| claude-opus-4-7 | 最强主模型/最终接管者 | 最高 |

路由决策查表示例：
- grep/find/列目录 → flash，永远不让 Opus 干
- typo/import → flash
- 跨模块重构 → Opus，不分发
- 已 fail 2 次的 case → Opus 接管

### 报岗协议

- 每次 tool call 前：`[路由 🧭] 自己干/员工干 — <理由>`
- 事实提取 → 员工，判断/综合 → 自己
- 违规 → 自报 3.25 + 根因
- routing-guard.py 自动审计

原生：两者皆无。

---

## 8. Memory 系统

原生：无持久化跨会话 memory。

当前：`~/.claude/projects/C--Users-<USERNAME>/memory/` 下 7 个文件。

| 文件 | 类型 | 内容 |
|------|------|------|
| `MEMORY.md` | 索引 | 7 条目指针 |
| `user_power_operator.md` | user | 用户栈描述（CCR + PUA + agent 军团 + owner 心态） |
| `feedback_decision_format.md` | feedback | 判断类问题回答格式规范（判词先行 + 5 条具体理由 + 下一步行动） |
| `feedback_pua_style.md` | feedback | PUA alibaba 味通信规则（不道歉、一句 aside 足够） |
| `feedback_routing_read.md` | feedback | 读文件必须委派 delegate，省 Opus tokens |
| `reference_agent_catalog.md` | reference | 172 agent + 6 文档按领域索引 |
| `reference_routing_files.md` | reference | 路由协议三组件（CLAUDE.md S5-6 + model-profiles.md + routing-guard.py） |

---

## 9. Permissions

### additionalDirectories（2 个爬虫工作目录）
```
f:\All Project\AI spider\crawler
f:\All Project\AI spider\output
```

### settings.json allowlist
- 约 30 条 curl 精确匹配（crawler 项目 API 端点）
- `Bash(pip install *)`, `Bash(pip list *)`, `Bash(conda *)`
- `Bash(taskkill //F //IM python.exe)`
- `Bash(rm -f "...")`

### settings.local.json allowlist
- `Bash(python:*)` — 全局 Python
- `Bash(ccr restart/status/code *)` — CCR 管理
- `WebSearch`, `WebFetch` 域名白名单
- `Bash(curl *)`, `Bash(gh repo *)`, `Bash(npm info *)`
- `Bash(sqlite3 *)`, `Bash(netstat *)`, `Bash(node *)`, `Bash(cp/rm/ls *)`
- `Bash(powershell *)`, `Bash(kill *)`

原生：最小权限，需逐条审批。

---

## 10. Coffee CLI — 多标签 Claude Code GUI

Coffee CLI（`~/.coffee-cli/`）是一个 Rust 编写的桌面外壳，提供多标签页 Claude Code 管理界面。

**hook 集成原理：** `coffee-cli-hook.py` 在 5 个 hook 点将 Claude Code 的状态变化（工作/等待输入/空闲）通过本地 TCP 推送给 Coffee CLI 后端，实现标签页上的三色状态灯。

```
Claude Code hook 事件 → coffee-cli-hook.py → TCP 127.0.0.1:HOOK_PORT → Coffee CLI GUI 状态更新
    Stop/StopFailure      → idle (绿色)
    Notification (perm)   → wait_input (黄色)
    其他所有事件           → working (橙色)
```

原生：无。

---

## 11. 配置文件索引

| 文件/目录 | 用途 |
|-----------|------|
| `~/.claude/settings.json` | 主配置（env、hooks、permissions、model） |
| `~/.claude/settings.local.json` | 本地覆盖配置（扩展 permissions） |
| `~/.claude/CLAUDE.md` | 全局行为指令（7 节） |
| `~/.claude/hooks/routing-guard.py` | 报岗审计 Stop hook |
| `~/.coffee-cli/hooks/coffee-cli-hook.py` | Coffee CLI 5 点集成 hook |
| `~/.claude/model-profiles.md` | 模型协作档案 + 路由查表 |
| `~/.claude/scripts/proxy-gateway.cjs` | 故障自动降级网关（:3458 → CC-Switch/CCR） |
| `~/.claude-code-router/config.json` | CCR provider + Router 规则 |
| `~/.claude-code-router/custom-router.js` | CCR 自定义分流逻辑 |
| `~/.claude-code-router/plugins/` | CCR 插件目录 |
| `~/.cc-switch/cc-switch.db` | CC-Switch 数据库（providers, proxy_config, request_logs 等 15 表） |
| `C:\Users\<USERNAME>\CC-Switch\cc-switch.exe` | CC-Switch 便携版 |
| `C:\Users\<USERNAME>\cc-switch-cli\cc-switch.exe` | CC-Switch CLI 版 |
| `~/.claude/plugins/installed_plugins.json` | 插件清单 |
| `~/.claude.json` | MCP 服务器配置（context7 等） |
| `~/.claude/plugins/cache/pua-skills/pua/3.2.3/` | PUA 插件本体 |
| `~/.claude/plugins/cache/anthropic-agent-skills/document-skills/` | 文档 skill 集 |
| `~/.claude/skills/vibeid/` | VibeID 自定义 skill |
| `~/.claude/skills/web-access/` | Web 访问自定义 skill |
| `~/.claude/agents/` | 178 文件（172 agent + 6 参考文档） |
| `~/.claude/projects/C--Users-<USERNAME>/memory/` | 7 个 memory 文件 |
| `~/.claude/backups/` | `.claude.json` 自动备份（5 份时间戳快照） |
| `~/.claude/pua/teardown.jsonl` | PUA 插件状态 |
