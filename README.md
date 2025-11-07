## Instagram Video Downloader API

A TypeScript Express API that resolves Instagram video URLs and streams the video back to clients.

### Features
- ✅ **Reliable extraction** using yt-dlp (works without login for public posts)
- ✅ **Audio preserved** by selecting progressive formats with sound tracks
- ✅ **Modern web UI** to paste a link, preview, and download instantly
- ✅ **Rich metadata** including title, duration, uploader, dimensions, likes
- ✅ **Direct video streaming** - sends video file back to client
- ✅ **CORS enabled** for web applications
- ✅ **Docker ready** for easy deployment
- ✅ **ngrok ready** for public hosting

### Requirements
- Node.js 18+ (or Docker)
- `ngrok` (optional, for public exposure)

### Quick Start with Docker
```bash
# Option 1: Using deployment script (easiest)
./deploy.sh

# Option 2: Using docker-compose
docker-compose up --build

# Option 3: Using Docker directly
docker build -t instagram-downloader .
docker run -p 4000:4000 instagram-downloader

# Test the API
curl http://localhost:4000/health
```

### Local Development
```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Or build and run
npm run build
npm start

# Visit the built-in UI
open http://127.0.0.1:4000/
```

### Using the Web UI
- Start the API (`npm run dev` for TypeScript or `npm start` after `npm run build`).
- Open `http://127.0.0.1:4000/` in your browser.
- Paste an Instagram reel/video URL and click **Fetch**.
- The video (with audio) will appear in the embedded player; use the **Download** button for a direct file download streamed by the server.

### API Endpoints

#### `GET /health`
Health check endpoint.
```bash
curl http://127.0.0.1:4000/health
```

#### `POST /resolve`
Extract video information and direct download URL.
```bash
curl -X POST http://127.0.0.1:4000/resolve \
  -H 'Content-Type: application/json' \
  -d '{"url":"https://www.instagram.com/reel/DQYtKh3DMQY/"}'
```

**Response:**
```json
{
  "source_url": "https://www.instagram.com/reel/DQYtKh3DMQY/",
  "video_url": "https://scontent-los2-1.cdninstagram.com/.../video.mp4",
  "title": "Video by thepronto_ilorin",
  "duration": 12,
  "uploader": "Pronto | Restaurant & Lounge in Ilorin/Kwara State",
  "width": 1080,
  "height": 1920,
  "thumbnail": "https://scontent-los2-1.cdninstagram.com/.../thumbnail.jpg",
  "like_count": 21,
  "view_count": 0
}
```

#### `POST /download`
Stream video directly to client.
```bash
curl -L -X POST http://127.0.0.1:4000/download \
  -H 'Content-Type: application/json' \
  -d '{"url":"https://www.instagram.com/reel/DQYtKh3DMQY/"}' \
  -o video.mp4
```

#### `GET /download-direct`
Resolve and stream a download using a simple hyperlink (used by the web UI).
```bash
curl -L "http://127.0.0.1:4000/download-direct?url=https://www.instagram.com/reel/DQYtKh3DMQY/" -o video.mp4
```

#### `GET /proxy`
Stream pre-resolved video URL.
```bash
curl -L "http://127.0.0.1:4000/proxy?url=<direct-mp4-url>" -o video.mp4
```

### Expose via ngrok
```bash
# Terminal 1: Start the API
npm run dev

# Terminal 2: Expose with ngrok
ngrok http 4000
```

**Public URL example:**
```bash
# Use the ngrok URL for remote access
curl -L -X POST https://<random>.ngrok-free.app/download \
  -H 'Content-Type: application/json' \
  -d '{"url":"https://www.instagram.com/reel/DQYtKh3DMQY/"}' \
  -o video.mp4
```

### Project Structure
```
instagram-video-downloader/
├── src/
│   └── server.ts          # Main Express server
├── public/                # Static web UI (HTML, CSS, JS)
├── package.json           # Node dependencies
├── tsconfig.json         # TypeScript config
├── Dockerfile            # Docker configuration
├── docker-compose.yml    # Docker Compose configuration
├── .dockerignore         # Docker ignore file
├── deploy.sh             # Deployment script
└── README.md             # This file
```

### Docker Deployment
```bash
# Using docker-compose (recommended)
docker-compose up --build -d

# Using Docker directly
docker build -t instagram-downloader .
docker run -p 4000:4000 instagram-downloader

# Run with custom port
docker run -p 8080:4000 instagram-downloader

# Run in background
docker run -d -p 4000:4000 --name instagram-api instagram-downloader

# Stop and cleanup
docker-compose down
# or
docker stop instagram-api && docker rm instagram-api
```

### Notes
- Works with public Instagram posts/reels without login
- For private posts, you may need to provide Instagram credentials
- Frontend uses the API internally; any API key/credential handling should stay server-side
- Respect Instagram's terms of service and copyright laws
- Video URLs may expire after some time
- Docker image includes yt-dlp for video extraction