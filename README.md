# Claude Code: Personal Modding Showcase (Project Port)

> A heavily customized Claude Code stack featuring multi-layer proxy routing, 172 specialized agents, behavioral enforcement (PUA), browser automation, and cost-aware model dispatching.

**This is a curated integration project, not original work.** Every component is credited to its original author. My contributions are the integration architecture, configuration tuning, proxy gateway failover script, agent SOP enhancements, and behavioral instruction design.

---

## Architecture Overview

```
Claude Code (ANTHROPIC_BASE_URL -> :3458)
        |
   Proxy Gateway :3458 (proxy-gateway.cjs)
   |  try CC-Switch -> 2s timeout -> fallback CCR
   |
   CC-Switch :15721 (provider management)
   |  4 cards: CCR / DeepSeek Direct / Zhihui Relay / Claude Official
   |
   CCR :3457 (protocol translation + task routing)
   |  claude-* -> Zhihui relay
   |  deepseek-* -> DeepSeek direct
   |  Built-in: default->Opus, longContext->v4-pro, subagent->v4-flash
   |
   CDP Proxy :3460 (browser automation, independent)
```

## Component Stack

| Component | Purpose | Author | Link |
|-----------|---------|--------|------|
| **CCR** | Protocol translation + task-based model routing | musistudio | [GitHub](https://github.com/musistudio/claude-code-router) |
| **CC-Switch** | Provider card management, one-click switching | farion1231 / SaladDay | [GUI](https://github.com/farion1231/cc-switch) / [CLI](https://github.com/SaladDay/cc-switch-cli) |
| **Coffee CLI** | Multi-tab desktop shell + status monitoring | edison7009 | [GitHub](https://github.com/edison7009/Coffee-CLI) |
| **The Agency** | 172 specialized agents across 11 domains | msitarzewski | [GitHub](https://github.com/msitarzewski/agency-agents) |
| **PUA Plugin** | Behavioral enforcement, 13 corporate culture flavors | tanweai | [GitHub](https://github.com/tanweai/pua) |
| **web-access** | Browser automation via Chrome DevTools Protocol | eze-is | [GitHub](https://github.com/eze-is/web-access) |
| **VibeID** | AI coding personality test (16 archetypes) | Coffee CLI team | [GitHub](https://github.com/edison7009/Coffee-CLI) |
| **document-skills** | PDF/DOCX/PPTX/XLSX generation | Anthropic | [GitHub](https://github.com/anthropics/skills) |
| **Context7** | Real-time library documentation MCP server | Upstash | [GitHub](https://github.com/upstash/context7) |


## What's Custom (My Contributions)

| Item | Description |
|------|-------------|
| `routing/proxy-gateway.cjs` | Auto-failover gateway: tries CC-Switch, falls back to CCR within 2s |
| `config/CLAUDE.md` | 7-section behavioral instruction set |
| `config/model-profiles.md` | Model routing decision table with failure tracking |
| `hooks/routing-guard.py` | Audit hook enforcing routing declarations |
| Agent SOP Enhancements | Added execution workflows to 25 agents missing them |
| 3 Delegate Agents | Cost-routing workers running on DeepSeek v4-flash |
| Port Architecture | 4-port separation preventing conflicts |

## Directory Structure

```
config/          - Claude Code settings, CLAUDE.md, model profiles, MCP config
routing/         - Proxy gateway, CCR config, custom router
hooks/           - Routing audit hook
skills/          - web-access (browser automation), vibeid (personality test)
agents/          - 172 agents + 4 meta docs (see agents/README.md for full index)
plugins/         - Plugin install commands and links
docs/            - Setup guide + CCR vs native comparison
architecture/    - Detailed routing diagrams
```

## Quick Start

See [docs/setup-guide.md](docs/setup-guide.md) for the full guide.

```bash
npm install -g @anthropic-ai/claude-code @musistudio/claude-code-router
cp config/CLAUDE.md ~/.claude/CLAUDE.md
cp config/model-profiles.md ~/.claude/model-profiles.md
cp agents/*.md ~/.claude/agents/
git clone https://github.com/eze-is/web-access.git ~/.claude/skills/web-access
ccr start && ccr code
```

## Agents

**172 agents** across 11 domains from [The Agency](https://github.com/msitarzewski/agency-agents). All enhanced with domain-specific SOP sections. See [agents/README.md](agents/README.md) for the full index.

| Domain | Count | Examples |
|--------|-------|---------|
| Engineering | ~50 | backend-architect, security-engineer, sre, ai-engineer |
| Marketing | ~37 | seo-specialist, xiaohongshu, douyin, content-creator |
| Sales | ~12 | deal-strategist, discovery-coach, outbound-strategist |
| Finance & Legal | ~11 | financial-analyst, tax-strategist, document-review |
| Testing & QA | 8 | api-tester, accessibility-auditor, performance-benchmarker |
| Design & UX | 8 | ui-designer, ux-architect, brand-guardian |
| Product & PM | ~10 | product-manager, sprint-prioritizer, project-shepherd |
| Others | ~36 | game-dev, XR, academic, support, specialized |

## Plugins & MCP

| Type | Name | Install | Source |
|------|------|---------|--------|
| Plugin | PUA | `/pua:on` | [tanweai/pua](https://github.com/tanweai/pua) |
| Plugin | document-skills | `/plugin install document-skills@anthropic-agent-skills` | [anthropics/skills](https://github.com/anthropics/skills) |
| MCP | Context7 | `npx -y @anthropic-ai/claude-code mcp add context7 -- npx -y @upstash/context7-mcp@latest` | [upstash/context7](https://github.com/upstash/context7) |

## Port Allocation

| Port | Service | Purpose |
|------|---------|---------|
| 3457 | CCR | Protocol translation + model dispatching |
| 3458 | Proxy Gateway | Auto-failover (CC-Switch -> CCR) |
| 3460 | CDP Proxy | Browser automation |
| 15721 | CC-Switch | Provider card management |

## Credits & Attribution

This is a **curated integration project**. All components credited to original authors.

| Project | Author | License | My Changes |
|---------|--------|---------|------------|
| [Claude Code Router](https://github.com/musistudio/claude-code-router) | musistudio | MIT | Config + port change |
| [CC-Switch](https://github.com/farion1231/cc-switch) | farion1231, SaladDay | MIT | Provider cards |
| [Coffee CLI](https://github.com/edison7009/Coffee-CLI) | edison7009 | MIT | Hook integration |
| [The Agency](https://github.com/msitarzewski/agency-agents) | msitarzewski | MIT | SOP enhancements (25 agents) |
| [PUA](https://github.com/tanweai/pua) | tanweai | MIT | Config only |
| [web-access](https://github.com/eze-is/web-access) | eze-is | MIT | Config only |
| [Context7](https://github.com/upstash/context7) | Upstash | Apache-2.0 | Config only |
| [Anthropic Skills](https://github.com/anthropics/skills) | Anthropic | See repo | Config only |

## License

MIT. Third-party components retain their original licenses.
