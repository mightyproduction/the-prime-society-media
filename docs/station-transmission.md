# Station on-air status

Apply `supabase/migrations/station_transmissions.sql` in the existing Supabase SQL Editor.

Assigned broadcasters can mark a station on-air and stop their own session. Management can stop any session. Public station pages show an active status and play the configured HTTP(S) stream URL when one exists.

Important: this is an on-air coordination and player-status layer only. It does not capture/mix microphones, encode audio/video, create an HLS/RTMP/WebRTC public feed, or run AutoDJ. A real encoder/egress service must publish to the configured station stream URL before listeners can hear or watch live programming.
