# Live programme handover and oversight

- Broadcasters select a published station programme and record the incoming presenter and optional handover note.
- Handover writes a station event only. It does not stop, restart, or replace the LiveKit egress session, so the existing public output continues.
- The Director/Manager output centre displays the latest handover per station alongside the recorded output session state.
- TV Studio programme selection fills the programme title and presenter fields used by the TV graphics template when public output starts.
- The broadcaster collaboration room lists connected team members and supports browser screen sharing where the device/browser permits it. News anchors remain in their separate newsroom.
- Apply `supabase/migrations/station_programme_handoffs.sql` after `station_programmes.sql`.
- Live output still depends on configured LiveKit, RTMP ingest, HLS playback, and TV template secrets; UI changes alone do not provision those services.
