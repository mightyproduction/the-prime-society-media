# Programme and live-production workflow

This release connects programme scheduling to the public website, newsroom and staff workspaces.

1. Public Programme Guide: published programme times and rundowns are visible without staff sign-in.
2. Anchor Schedule Panel: the News Anchor Studio shows upcoming published programmes for assigned stations and links to the full guide.
3. Broadcaster Programme Cue Link: broadcaster station workspaces link directly to the programme guide while retaining the existing private co-presenter collaboration room.
4. Management Oversight: the Director/Manager dashboard links directly to programme scheduling and the live distribution centre.

Apply the updated `supabase/migrations/station_programmes.sql` in Supabase SQL Editor. Public users can read published rows only; writes remain management-only.
