# VR Live Chat Bubbles

Standalone WebXR live-chat overlay for Meta Quest. No PC needed: it deploys from GitHub on your phone and runs in Quest Browser or as an installed app/APK.

Chat messages float around you as bubbles. The in-VR menu (HOME / BUBBLE / STYLE / FX / TEST) styles and controls them.

## Deploy (phone only)
1. Create a new GitHub repo, upload these files (GitHub mobile site: Add file > Upload files).
2. Settings > Pages > Source: **GitHub Actions**. The workflow publishes it at `https://<you>.github.io/<repo>/`.
3. Open that link in Quest Browser, fill in the setup box, tap **Enter VR**.

## Chat sources
- **YouTube**: official Data API v3. Enter your live's video ID and an API key (Google Cloud, enable YouTube Data API v3).
- **TikTok**: TikTok has no official live-chat API, so this needs a hosted WebSocket relay that emits JSON with a nickname/uniqueId and comment/message field (see `ws.onmessage` in index.html to adapt the mapping). Put its URL in the setup box with `{user}` where the username goes.

## Make an APK (still no PC)
Open https://www.pwabuilder.com on your phone, paste your Pages URL, choose Meta Quest / Android package, download the APK, and sideload it.

## TikTok relay (relay/ folder)
`relay/` is a small Node server using `tiktok-live-connector`. Deploy it free on Render:
1. Render.com > New > Blueprint > pick this GitHub repo (it reads `render.yaml`). Render gives you a URL like `https://tiktok-chat-relay.onrender.com`.
2. Open the service's Environment tab and copy `RELAY_TOKEN`.
3. In the app's setup box, set the relay URL to `wss://tiktok-chat-relay.onrender.com/ws?user={user}&token=YOUR_TOKEN`.

Optional env var `EULER_API_KEY` (a free key from eulerstream.com) avoids "too many tries" limits. Free Render services sleep when idle, so open the service URL once before going live.

## Events
The EVENTS tab controls follow/gift/share bubbles, event sounds (built-in tones, adjustable volume), the new-follower counter and the CONGRATS goal celebration. Use the TEST tab to preview them. The counter counts followers gained since you started, because TikTok's total count isn't available through the relay.
