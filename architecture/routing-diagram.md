# Routing Architecture

## Full Request Flow

```
User message -> Proxy Gateway (:3458)
  |-- try CC-Switch (:15721) [2s timeout]
  |     |-- CCR card selected -> CCR (:3457) -> model routing
  |     |-- DeepSeek Direct -> api.deepseek.com/anthropic/v1/messages
  |     |-- Zhihui Relay -> cc1.zhihuiapi.top/v1/messages
  |     |-- Claude Official -> api.anthropic.com/v1/messages
  |
  |-- CC-Switch down -> fallback to CCR (:3457) directly
        |-- claude-* models -> Zhihui relay
        |-- deepseek-* models -> DeepSeek direct
        |-- fallback -> deepseek-v4-flash

CDP Proxy (:3460) -- independent, browser automation only
```

## Port Allocation

| Port | Service | Purpose |
|------|---------|---------|
| 3457 | CCR | Protocol translation + task-based model dispatching |
| 3458 | Proxy Gateway | Auto-failover: CC-Switch (primary) -> CCR (fallback) |
| 3460 | CDP Proxy | Chrome DevTools Protocol proxy for web-access skill |
| 9222 | Chrome | Chrome remote debugging port |
| 15721 | CC-Switch | Provider card management + traffic routing |

## Failover Matrix

| What dies | What happens | Manual action? |
|-----------|-------------|----------------|
| CC-Switch | Gateway auto-falls back to CCR in 2s | No |
| CCR | Switch CC-Switch to DeepSeek Direct card | Yes |
| Gateway | Claude Code can't connect | Yes - restart |
| Chrome | web-access fails, LLM routing unaffected | No (for LLM) |

## Cost Routing

| Task Type | Model | Provider | Cost |
|-----------|-------|----------|------|
| Main conversation | claude-opus-4-7 | Zhihui relay | $$$ |
| Long context | deepseek-v4-pro | DeepSeek direct | $$ |
| Background/subagent | deepseek-v4-flash | DeepSeek direct | $ |
