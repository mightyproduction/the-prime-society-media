# Production studios

Apply `supabase/migrations/production_sessions.sql` in Supabase.

This adds four workspaces: a local radio microphone/music mixer with independent manual gain controls (no automatic ducking); a local TV camera and video-file preview; reporter connection requests with management approval controls; and a management station-status monitor.

These are production previews and coordination tools, not a public encoder or video conference. The local radio mix and camera do not reach listeners/viewers. A separately provisioned streaming/egress service is still required for actual public transmission. Reporter status is coordination only; real-time reporter media transport and programme preview are not yet connected.
