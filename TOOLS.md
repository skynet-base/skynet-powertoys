# TOOLS.md

## SSH
- **VPS:** root@76.13.135.57 (Ubuntu 24.04, Hetzner), pw: Melih8520..M

## VPS Projects
- ~/skynet-ai/ (Moltbot AI), ~/skynet-os/ (auth gateway), ~/skynet-pc-relay/ (PC relay)

## Model Routing
- Main: Opus 4 → DeepSeek V3.2 → Kimi K2.5 → Qwen3 → Groq
- Sub-agents: DeepSeek V3.2 (NVIDIA free, 16K)
- Image: Llama 90B Vision | Code: Qwen Coder 480B | Quick: Kimi K2 / Llama 3.3
- TTS: ElevenLabs free (voiceId: pMQM2vAjnEa9PmfDvgkY)

## Video Understanding
- **RULE:** Always use sub-agent (DeepSeek free) for video analysis. Never load transcripts into main Opus session.
- YouTube: sub-agent → browser → transcript panel → summarize → announce
- Instagram/TikTok: sub-agent → web_fetch → browser fallback → extract captions/description
- Audio transcription: ✅ WORKING - Groq Whisper API (whisper-large-v3-turbo)
  - Script: scripts/video-transcribe.js <url>
  - Requires: $env:Path += ";C:\ffmpeg\ffmpeg-8.0.1-essentials_build\bin" and GROQ_API_KEY
  - Pipeline: yt-dlp (download audio) → Groq Whisper (transcribe) → text
  - Fallback chain: 1) web_fetch caption 2) browser transcript 3) yt-dlp+Whisper audio
- Browser profile: always use profile="openclaw", never trigger chrome extension
