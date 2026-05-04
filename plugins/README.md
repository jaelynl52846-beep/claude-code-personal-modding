# Plugins

Plugins are **not included** in this repo. Install them directly in Claude Code.

## PUA — Behavioral Enforcement

> Author: [tanweai](https://github.com/tanweai/pua) | License: MIT

13 corporate culture flavors, pressure escalation L1-L4, P7-P10 agent hierarchy.

```bash
/pua:on
```

## document-skills — Document Generation

> Author: [Anthropic](https://github.com/anthropics/skills)

PDF, DOCX, PPTX, XLSX generation.

```bash
/plugin install document-skills@anthropic-agent-skills
```

## Context7 — Real-time Library Docs (MCP Server)

> Author: [Upstash](https://github.com/upstash/context7) | License: Apache-2.0

Fetches latest library documentation into context when coding.

```bash
npx -y @anthropic-ai/claude-code mcp add context7 -- npx -y @upstash/context7-mcp@latest
```
