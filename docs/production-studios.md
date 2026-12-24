# Broadcaster collaboration and production studios

## Private low-latency collaboration room

The broadcaster collaboration room uses the LiveKit WebRTC client. Assigned broadcasters can join their station's private room, publish microphone audio, publish camera video, and receive other participants' audio/video. Microphone and camera start disabled and each participant enables them manually. Use headphones to avoid feedback.

The collaboration room is not the public station output. It does not automatically mix this room into the radio stream or television programme.

### LiveKit setup

1. Create a LiveKit project/server and obtain its WebSocket URL, API key and API secret.
2. In the Supabase project, add Edge Function secrets named `LIVEKIT_URL`, `LIVEKIT_API_KEY`, and `LIVEKIT_API_SECRET`. Keep the API secret server-side; never put it in Vite/browser environment variables.
3. Deploy `supabase/functions/broadcaster-room-token` as an Edge Function with the project Supabase environment available.
4. Confirm the Edge Function is named `broadcaster-room-token` and that its URL begins with `wss://`.
5. Sign in as a broadcaster assigned to a station and test with two devices/accounts. Browser microphone/camera permissions and HTTPS are required.

The token function verifies the signed-in Supabase user and checks the active broadcaster role and station assignment before issuing a short-lived room token.

## Other production workspaces

Apply `supabase/migrations/production_sessions.sql` in Supabase for the Outside Broadcast Desk.

Quick Radio Studio currently provides a local microphone/music mixer preview with independent manual levels and no automatic ducking. Quick TV Studio provides a local camera and video-file preview. The Outside Broadcast Desk records reporter connection requests and management status. The Management Live Monitor displays station transmission and reporter status.

Those workspaces are not yet connected to public radio/TV encoding, a public player, or a real reporter media feed. A separate public distribution/egress pipeline is still required to take programme output to listeners and viewers.
