# ⚡ GCDN: Professional Google Drive Index & CDN

**GCDN** is a high-performance, visually stunning Google Drive index server and CDN hosted entirely on **Cloudflare Workers**. It transforms one or more Google Drive folders into a professional file hosting platform with a modern glassmorphism UI, advanced media playback, and ultra-fast edge delivery.

---

## ✨ Key Features

### 🎨 Visuals & Customization
*   **Minimalist Aesthetic**: A clean, high-performance UI with support for both Dark and Light modes.
*   **Grid & List View**: Instant toggle between a detailed list and a visual grid with large icons.
*   **Skeleton Loading**: Smooth, animated pulsing blocks during data fetching for a faster user experience.
*   **Persistent Settings**: User preferences (Theme, Default View) are saved to your browser's local storage.

### 📽️ Elite Media Playback
*   **Video.js Integration**: A professional-grade player replacing standard browser controls.
*   **Universal MKV Fix**: Specialized logic to handle MKV containers in modern browsers by injecting compatible MIME hints.
*   **High-Speed Streaming**: Optimized "Pass-Through" proxying that relays `Range` headers directly, enabling instant seeking and zero buffering.
*   **Custom Seeking**: Use `Arrow Keys` or `A/D` to fast-forward or rewind. The skip amount (e.g., 10s) is configurable in settings.
*   **Advanced Features**: Picture-in-Picture (PiP) and Playback Speed controls (0.5x to 2x).

### 📄 Universal File Preview
*   **Documents & Slides**: Integrated **Google Viewer** for `.doc`, `.docx`, `.ppt`, `.pptx`, `.xls`, and `.xlsx`.
*   **PDFs & Text**: High-fidelity rendering for PDFs and a specialized code viewer for `.txt`, `.js`, `.py`, `.html`, `.json`, etc.
*   **Images & Audio**: Full-screen image viewer and integrated audio player for music/podcasts.

### 🛠️ Productivity & CDN Tools
*   **Multi-Root Aggregation**: Add multiple folders (even public ones you don't own) as virtual folders at the top level.
*   **Advanced Sorting**: Sort files by **Name**, **Size**, or **Date** in both **Ascending** and **Descending** order.
*   **Instant Search**: "Search as you type" filtering across the current folder.
*   **Quick Filters**: One-click chips to isolate Videos, Images, PDFs, or Text documents.
*   **CDN Link Generator**: Instant generation of **Direct Raw URLs** and **Markdown** links with one-click copy buttons.

---

## 🚀 Quick Start

### 1. Prerequisites
*   A **Cloudflare Account**.
*   A **Google Cloud Project** with the Google Drive API enabled.
*   OAuth 2.0 Credentials (`Client ID` and `Client Secret`).
*   A `Refresh Token` (obtained via Google OAuth Playground or similar tools).

### 2. Configuration (`wrangler.toml`)
This is the core configuration for your GCDN instance. You can choose between **OAuth 2.0** or a **Service Account**.

#### Option A: OAuth 2.0 (Recommended for Personal Drives)
```toml
[vars]
CLIENT_ID = "your-client-id"
CLIENT_SECRET = "your-client-secret"
REFRESH_TOKEN = "your-refresh-token"
```

#### Option B: Service Account (Recommended for Shared Drives/Teams)
1. Create a Service Account in Google Cloud Console.
2. Download the JSON key file.
3. Use the `client_email` and `private_key` fields:
```toml
[vars]
SERVICE_ACCOUNT_EMAIL = "your-service-account@project.iam.gserviceaccount.com"
SERVICE_ACCOUNT_KEY = "-----BEGIN PRIVATE KEY-----\nYourKeyHere\n-----END PRIVATE KEY-----\n"
```
*Note: Ensure the private key is a single line with `\n` characters for newlines.*

# SITE CONFIGURATION
SITE_NAME = "My Private CDN"   # Title shown in browser and header
ACCESS_KEY = "your-password"   # Optional: Users must provide this key to see files

# SINGLE ROOT MODE
# ROOT_FOLDER_ID = "1abc...xyz"

# MULTI-ROOT MODE (Virtual Folders)
# Format: "ID:DisplayName, ID:DisplayName"
ROOT_FOLDER_ID = "1abc...:Movies, 1xyz...:Documents, 1pqr...:Public Shared"
```

### 3. Deployment
```bash
# Install Wrangler
npm install -g wrangler

# Deploy to Cloudflare
npx wrangler deploy
```

---

## ⌨️ Keyboard Shortcuts (Preview Mode)

| Key | Action |
| :--- | :--- |
| `Right Arrow` / `D` | **Next File** (or **Seek Forward** if video is playing) |
| `Left Arrow` / `A` | **Previous File** (or **Seek Backward** if video is playing) |
| `Escape` | **Close** Preview or Settings |

---

## 🔒 Security & Architecture
*   **Zero-Database**: GCDN stores no data. It acts as a real-time edge gateway.
*   **Edge Performance**: Leverages Cloudflare's global network to minimize latency between Google's servers and the end user.
*   **Byte-Range Support**: Fully supports `bytes=...` headers, allowing large video files to be streamed efficiently without using Worker memory limits.
*   **Privacy**: If an `ACCESS_KEY` is set, you must access the site via `your-worker.dev/?key=your-key`.

---

## 📝 Usage Tips
*   **Public Folders**: To add a public folder you don't own, ensure the folder is set to "Anyone with the link can view" in Google Drive, then add its ID to the `ROOT_FOLDER_ID` list.
*   **MKV Playback**: Some MKV files use codecs not supported by browsers (like AC3 audio). These will play best in Chrome or Edge using the optimized player logic.

---

## 🤖 Built with Gemini CLI
This entire project, from the high-performance backend logic to the glassmorphism frontend design, was autonomously architected and implemented by **Gemini CLI**.

[Learn more about Gemini CLI](https://github.com/google-gemini/gemini-cli)
