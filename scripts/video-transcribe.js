#!/usr/bin/env node
/**
 * Video Transcription Fallback Script
 * Downloads video audio via yt-dlp → sends to Groq Whisper API
 * Usage: node video-transcribe.js <url>
 */

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const https = require('https');

const GROQ_API_KEY = process.env.GROQ_API_KEY;
const TEMP_DIR = path.join(process.env.TEMP || '/tmp', 'video-transcribe');

async function main() {
  const url = process.argv[2];
  if (!url) {
    console.error('Usage: node video-transcribe.js <video-url>');
    process.exit(1);
  }

  // Ensure temp dir
  if (!fs.existsSync(TEMP_DIR)) fs.mkdirSync(TEMP_DIR, { recursive: true });

  const audioFile = path.join(TEMP_DIR, `audio_${Date.now()}.mp3`);

  try {
    // Step 1: Download audio with yt-dlp
    console.log('📥 Downloading audio...');
    execSync(
      `python -m yt_dlp -x --audio-format mp3 --audio-quality 5 -o "${audioFile}" "${url}"`,
      { stdio: 'pipe', timeout: 120000 }
    );

    // Check if file exists (yt-dlp may add extension)
    let finalFile = audioFile;
    if (!fs.existsSync(finalFile)) {
      // Try with .mp3 extension added
      const files = fs.readdirSync(TEMP_DIR).filter(f => f.startsWith('audio_'));
      if (files.length > 0) {
        finalFile = path.join(TEMP_DIR, files[files.length - 1]);
      }
    }

    if (!fs.existsSync(finalFile)) {
      console.error('❌ Audio download failed');
      process.exit(1);
    }

    const stats = fs.statSync(finalFile);
    console.log(`✅ Audio downloaded: ${(stats.size / 1024 / 1024).toFixed(1)}MB`);

    // Step 2: Send to Groq Whisper
    console.log('🎙️ Transcribing with Groq Whisper...');
    const transcript = await transcribeWithGroq(finalFile);
    
    console.log('\n📝 TRANSCRIPT:');
    console.log('---');
    console.log(transcript);
    console.log('---');

    // Cleanup
    fs.unlinkSync(finalFile);
    
  } catch (err) {
    console.error('❌ Error:', err.message);
    process.exit(1);
  }
}

function transcribeWithGroq(filePath) {
  return new Promise((resolve, reject) => {
    const fileData = fs.readFileSync(filePath);
    const boundary = '----FormBoundary' + Math.random().toString(36).substr(2);
    
    let body = '';
    body += `--${boundary}\r\n`;
    body += `Content-Disposition: form-data; name="file"; filename="audio.mp3"\r\n`;
    body += `Content-Type: audio/mpeg\r\n\r\n`;
    
    const bodyEnd = `\r\n--${boundary}\r\n` +
      `Content-Disposition: form-data; name="model"\r\n\r\n` +
      `whisper-large-v3-turbo\r\n` +
      `--${boundary}\r\n` +
      `Content-Disposition: form-data; name="language"\r\n\r\n` +
      `tr\r\n` +
      `--${boundary}--\r\n`;

    const bodyBuffer = Buffer.concat([
      Buffer.from(body),
      fileData,
      Buffer.from(bodyEnd)
    ]);

    const options = {
      hostname: 'api.groq.com',
      path: '/openai/v1/audio/transcriptions',
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${GROQ_API_KEY}`,
        'Content-Type': `multipart/form-data; boundary=${boundary}`,
        'Content-Length': bodyBuffer.length
      }
    };

    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          if (json.text) {
            resolve(json.text);
          } else {
            reject(new Error(`Groq error: ${JSON.stringify(json)}`));
          }
        } catch (e) {
          reject(new Error(`Parse error: ${data}`));
        }
      });
    });

    req.on('error', reject);
    req.write(bodyBuffer);
    req.end();
  });
}

main();
