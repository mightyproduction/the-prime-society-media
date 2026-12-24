# Broadcaster collaboration and production studios

## Private broadcaster collaboration room

The broadcaster collaboration room uses LiveKit WebRTC. Assigned broadcasters can join their station's private collaboration room, publish microphone audio and camera video, and receive other participants' audio/video. Microphone and camera start disabled and each participant enables them manually. Use headphones to avoid feedback.

The collaboration room is separate from the public station output and from the News Anchor Studio.

## Quick Radio Studio

Quick Radio Studio captures a presenter's microphone and an optional music source, mixes them in the browser with independent manual microphone and music levels, and publishes the resulting programme audio track into the station's private LiveKit production room. There is no automatic ducking. The broadcaster must connect and publish the programme mix before starting public output.

## Quick TV Studio

Quick TV Studio publishes the device camera and microphone into the Mega Prime TV production room. The public website's TV player subscribes to those tracks and composes the selected camera layout, programme title, presenter name, lower-third and ticker in the viewer's browser. The selected layout is stored when public output starts.

Uploaded video files are local previews only; they are not automatically inserted into the live programme.

## Public station output

Public radio and television output uses direct LiveKit WebRTC subscriptions. No RTMP ingest endpoint, separate encoder, or Egress service is required for the website player. The Director/Manager output centre and the Quick Radio/TV Studio pages can start or stop public output.

The output-control Edge Function checks the LiveKit room for an actual unmuted publishing track before marking a station ON AIR. Radio requires an audio track; television requires a video track. The public listener-token function performs the same check before issuing a subscribe-only token. If the publishing track disappears, the public player reports that media is unavailable rather than pretending that a stream is playing.

The public output status is coordination for the website's LiveKit player; it is not an RTMP broadcast to third-party platforms. LiveKit Cloud's free usage limits still apply to participant minutes, data transfer and concurrent participants.

## Live reporter connections

Reporters request a station connection and provide a location. Management approves or disconnects the reporter. An approved reporter can publish phone camera and microphone into the station's LiveKit production room. Management can subscribe to a private preview. Disconnecting a reporter removes only that reporter participant; it does not stop the main broadcaster's room or public output.

## Handover

Broadcasters select a published station programme and record the incoming presenter and optional handover note. Handover writes a station event only. It does not stop, restart or replace the public LiveKit room.
