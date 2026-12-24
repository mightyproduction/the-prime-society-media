# Station on-air status

Station transmission status is controlled by the authenticated station-output-control Edge Function. Before starting public output, the function checks the corresponding LiveKit production room and requires an active, unmuted audio track for radio or video track for television.

The public station page obtains a short-lived subscribe-only LiveKit token only when the station is marked on-air and the corresponding media track is present. If media is missing, the function clears stale on-air status and the page reports that the station is off air or waiting for media.

The website uses direct WebRTC playback from LiveKit. It does not use RTMP, an external player, or a separate encoder. The public player is limited by the connected LiveKit project's free-tier participant-minute, data-transfer and concurrency quotas.
