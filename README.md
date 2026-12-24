# The Prime Society Media

Integrated radio, television and entertainment platform. This initial application foundation provides a public station directory, stream playback when configured, and authenticated staff entry. Studio, newsroom, management editing, live contribution and distribution workflows are not yet implemented.

## Local setup
1. Install Node.js 20.19+ or 22.12+.
2. Copy `.env.example` to `.env` and set the Supabase project URL and public publishable/anon key. Never use a service-role key in the browser.
3. Run `npm install`, then `npm run dev`. For production run `npm run build` and host `dist/`.
4. The existing Supabase schema is used; this repository does not automatically change it. Staff accounts must already exist in Supabase Auth with matching active profiles. Public registration is not provided.
5. Station playback requires a compatible browser-playable stream URL in station_settings. A live flag alone does not create a broadcast.

## Status
This is an initial implementation, not a complete or production-ready broadcasting system. Live audio/video mixing, AutoDJ, reporter connections, news production, staff management and social distribution require further implementation and testing.
