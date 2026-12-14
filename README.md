# n8n-nodes-vietcodex

Official n8n Community Node for the [VietCodex Unified API](https://api.vietcodex.com) — pay-as-you-go AI media & document tools with **zero runtime dependencies**, built for both **n8n Cloud** and **Self-Hosted n8n**.

- **API & Credits:** [https://api.vietcodex.com](https://api.vietcodex.com) (`1 credit = $0.001 USD`)
- **Documentation:** [https://api.vietcodex.com/docs](https://api.vietcodex.com/docs)
- **Verification Compliance:** Strictly adheres to the May 1, 2026 n8n Verified Community Node rules (`0` runtime `dependencies`, MIT license, native `httpRequestWithAuthentication`, and GitHub Actions `npm publish --provenance`).

## Installation

### n8n Cloud & n8n Desktop / Self-Hosted UI (GUI)

1. Open your n8n instance and go to **Settings → Community Nodes**.
2. Select **Install a community node**.
3. Enter `n8n-nodes-vietcodex`.
4. Accept the acknowledgment and click **Install**.

### Self-Hosted n8n (Docker / CLI)

```bash
npm install -g n8n-nodes-vietcodex
# or inside your n8n custom extensions directory (~/.n8n/custom):
npm install n8n-nodes-vietcodex
```

Restart your n8n instance after installing.

## Credentials Setup

1. Create an API key (`vc_live_...`) and top up credits at [https://api.vietcodex.com/docs#pricing](https://api.vietcodex.com/docs#pricing).
2. In n8n, go to **Credentials → Add Credential** and search for **VietCodex API**.
3. Fill in:
   - **API Key:** Your `vc_live_...` token (sent as `Authorization: Bearer vc_live_...`).
   - **Base URL:** `https://api.vietcodex.com` (default; change only if self-hosting or using a custom gateway URL).
4. Click **Save** — n8n automatically verifies your credentials via `GET /v1/credits/balance`.

## Resources & Operations

All operations submit with `?wait=true` for low-latency inline completion and automatically fall back to polling `GET /v1/jobs/{job_id}` until `DONE`, `FAILED`, or `TIMEOUT`. Failed or timed-out jobs automatically refund 100% of reserved credits on the VietCodex gateway.

### 1. Video
- **Extract Hardsub SRT** (`POST /v1/video/hardsub-srt?wait=true`): Extract burned-in (hardsub) subtitles and speech from a public video URL into `.srt` (`video_url`, `language`). Ideal for Douyin / TikTok / Xiaohongshu workflows (`40 credits/min`).

### 2. Audio
- **Transcribe** (`POST /v1/audio/transcribe?wait=true`): Transcribe a public audio URL into `srt`, `vtt`, `text`, or `json` (`audio_url`, `language`, `output_format`) (`15 credits/min`).
- **Separate Stems** (`POST /v1/audio/separate-stems?wait=true`): Split a public audio URL into `2stems` (vocals + instrumental) or `4stems` (vocals, drums, bass, other) via Demucs (`30 credits/min`).

### 3. PDF
- **Extract Tables** (`POST /v1/pdf/extract-tables?wait=true`): OCR and extract tables from digital or scanned PDFs into JSON, Markdown, and a signed `.xlsx` URL (`pdf_url`, `borderless`) (`5 credits/page`).
- **Compress** (`POST /v1/pdf/compress?wait=true`): Compress a public PDF URL using `recommended`, `low`, or `extreme` presets (`pdf_url`, `level`) (`2 credits/file`).

### 4. Image
- **Generate QR Art** (`POST /v1/image/qr-art?wait=true`): Generate a scannable artistic QR PNG image from `url_content` and a creative `prompt` (`20 credits/image`).
- **Pixelate** (`POST /v1/image/pixelate?wait=true`): Convert an image URL into retro pixel art PNG with optional `pixel_size` and `palette_size` (`2 credits/file`).

## Example Workflow

Import [`examples/douyin-hardsub-to-sheets.json`](./examples/douyin-hardsub-to-sheets.json) directly into n8n (**Workflows → Import from File**) to extract Chinese/Vietnamese hardsub `.srt` subtitles from a video URL and append the result + charged credits to Google Sheets.

## Development & Verification

```bash
npm install
npm run check-deps
npm test
npm run build
```

## License

[MIT](./LICENSE)
