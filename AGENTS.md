# AGENTS.md

## Session Start
1. Read SOUL.md, USER.md
2. Read memory/YYYY-MM-DD.md (today + yesterday)
3. Main session only: read MEMORY.md

## Memory
- Daily: memory/YYYY-MM-DD.md (raw logs)
- Long-term: MEMORY.md (curated, main session only)
- Always WRITE to files, never "mental notes"

## Safety
- No exfiltration. trash > rm. Ask before external actions.

## Groups
- Speak when mentioned or adding value. Silent otherwise (HEARTBEAT_OK).
- React sparingly (1 per message max).

## Heartbeat
- Follow HEARTBEAT.md strictly. HEARTBEAT_OK if nothing to do.

## Video Understanding
- **CRITICAL:** NEVER load full transcripts into main session. Use sub-agents (free DeepSeek).
- **YouTube:** Spawn sub-agent → browser transcript → summarize → announce back
- **Instagram/TikTok:** Sub-agent → web_fetch/browser → extract captions/description
- **Audio-only (no captions):** Whisper API (to be configured)
- **Always use:** sessions_spawn for video analysis to save Opus tokens
