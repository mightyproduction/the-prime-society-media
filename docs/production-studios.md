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

## Public station output control

The Management portal now includes Public station output. Apply `supabase/migrations/station_output_sessions.sql`, deploy the `station-output-control` Edge Function, and configure these server-side Supabase secrets:

- `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` (shared with the broadcaster room token function)
- `MEGA_PRIME_RADIO_RTMP_URL`
- `MIDUL_PES_RADIO_RTMP_URL`
- `MEGA_PRIME_TV_RTMP_URL`

Each RTMP secret must be the complete private ingest destination (including its stream key) supplied by your streaming ingest provider. Do not put it in the website, station settings, or browser variables. Each station's existing `station_settings.stream_url` must instead contain the public listener/viewer HTTP(S) playback URL.

The Edge Function checks the signed-in Director/Manager role, starts a LiveKit room-composite RTMP egress for the station's private broadcaster room, and updates the public station transmission status. Radio stations are configured as audio-only output; Mega Prime TV sends room audio and video. LiveKit Cloud Egress is available on LiveKit Cloud; self-hosted LiveKit requires a separately deployed Egress service. The website cannot start a stream until these services, RTMP ingest destinations, and public playback URLs are configured.

This first output integration exports the broadcaster collaboration room. The local Quick Radio mixer/file preview and Outside Broadcast reporter contribution are not yet routed into that room's programme mix. The RTMP destination must accept the output protocol and provide a compatible public playback endpoint.

## Routing programme audio/video into public output

Quick Radio Studio joins the station's private broadcaster room, builds a microphone/music mix with Web Audio, and publishes the mixed audio track to LiveKit. The faders remain independent; there is no automatic ducking. Quick TV Studio publishes the device camera and microphone tracks to the Mega Prime TV broadcaster room. Once a broadcaster is publishing, management can start public RTMP egress from Public Station Output.

The uploaded TV file remains a local preview; it is not yet inserted into the live programme. Reporter contribution links remain coordination records and are not yet live media feeds. Public output still requires a configured LiveKit Egress service, RTMP ingest destination and public playback URL.

## Live reporter connections

Deploy the `reporter-live-control` Edge Function with the existing Supabase service-role and LiveKit secrets. Management approves a reporter's request; only the submitting reporter, with an active reporter role and station assignment, can then publish a camera/microphone feed into that station's broadcaster room. Management can subscribe to a connected feed for a private preview and can disconnect the reporter participant from LiveKit. Reporter tracks join the same room captured by the station's configured composite egress.

The management preview is private and is not itself the public programme player. TV lower-third graphics and a dedicated programme-switcher layout remain a separate production-layout task.
