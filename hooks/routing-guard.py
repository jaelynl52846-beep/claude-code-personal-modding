#!/usr/bin/env python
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
