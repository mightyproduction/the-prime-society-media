# Broadcaster and public station media setup

The platform uses the existing LiveKit Cloud project for direct WebRTC media. No additional streaming provider, RTMP ingest endpoint, Egress service, separate encoder or self-hosted server is required for the website player.

## Private broadcaster collaboration

- The `broadcaster-room-token` Edge Function validates the signed-in staff account, active profile, broadcaster role and station assignment.
- The private collaboration room is separate from public station production and from the News Anchor Studio.
- Microphone and camera permissions start disabled; staff enable them manually.
- Test with two authorized broadcaster accounts on separate devices and headphones.

## Public radio and television

- Quick Radio Studio mixes the microphone and selected music source in the browser and publishes the programme audio track into the station's LiveKit production room.
- Quick TV Studio publishes the studio camera and microphone into the Mega Prime TV production room.
- Approved reporters publish into the corresponding station production room after management approval.
- Public listeners receive short-lived subscribe-only tokens from `station-live-token`. They cannot publish.
- The `station-output-control` function checks LiveKit for an active, unmuted audio track for radio or video track for television before setting the station ON AIR.
- The public TV player composes the selected layout, programme title, presenter, LIVE FROM lower-third and ticker in each viewer's browser.
- Stopping a reporter removes only that reporter participant; it does not stop the main broadcaster or public station output.

## Server-side secrets

The following existing Supabase Edge Function secrets must remain server-side:

- `LIVEKIT_URL`
- `LIVEKIT_API_KEY`
- `LIVEKIT_API_SECRET`

Never put the LiveKit API secret or Supabase service-role key in Vite variables, browser code or GitHub files. Public browser access uses the Supabase publishable key and Row Level Security.

## Free-tier limits and testing

The existing LiveKit free allowance is capped and shared across projects. It is not unlimited. When the allowance is exhausted, new media requests can fail; no paid upgrade or automatic overage is configured by this project.

A successful website build does not prove that a microphone, camera, reporter feed or public listener works on every device. Before announcing a station live, test a broadcaster device and a separate public listener device.
