# Broadcaster room setup

The private room is a staff collaboration room, not a public station stream. It needs a LiveKit-compatible server (hosted or self-hosted) and the Supabase Edge Function below. No streaming provider is provisioned by this repository.

1. Provision a LiveKit server and obtain its WebSocket URL, API key and API secret. Hosting may incur costs.
2. Set LIVEKIT_URL (wss://...), LIVEKIT_API_KEY and LIVEKIT_API_SECRET as Supabase Edge Function secrets. Never put the API secret in Vite variables or source control.
3. Deploy supabase/functions/broadcaster-room-token to the existing Supabase project. Keep JWT verification enabled if supported by your project's signing configuration; the function also validates the user session.
4. Assign broadcaster role and station access in management, sign in, and open the private room. Test with two authorized accounts on separate devices and headphones.
5. This only connects private broadcaster microphones. Public transmission, music mixing, video, AutoDJ, and recording/egress are not implemented by this function. The existing public player needs a separate playable stream URL. Test access, reconnection, and audio before production. Existing room tokens expire after five minutes for joining; connected participants are not automatically removed when staff access changes.
