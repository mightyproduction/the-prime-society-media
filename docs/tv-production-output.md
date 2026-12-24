# TV production output

The public TV stream is composited by LiveKit Egress using `tv-output-template.html`.

## Required deployment configuration

1. Deploy the Vite site so the built `tv-output-template.html` is publicly reachable over HTTPS.
2. Set the Supabase Edge Function secret `TV_TEMPLATE_URL` to the complete HTTPS URL of that page (for example, `https://your-site.example/tv-output-template.html`).
3. Keep `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, and `MEGA_PRIME_TV_RTMP_URL` configured as server-side secrets.
4. Deploy the updated `station-output-control` Edge Function.

The management Public Station Output page selects one of three layouts:
- **Studio grid**: all published studio/reporter cameras.
- **Reporter side-by-side**: the reporter is the main picture and other cameras appear in a side column.
- **Reporter full screen**: reporter camera fills the picture; audio from all room participants remains mixed.

The optional lower-third is passed as URL data to the private Egress template and rendered as text, not HTML. It appears as **LIVE FROM [location]**. The selected composition is applied when public output starts; stop and restart output to change the layout or lower-third.

## Important

- The Egress template must be deployed before starting public TV output. Without `TV_TEMPLATE_URL`, the function refuses to start TV output rather than silently reverting to a layout without the requested graphics.
- LiveKit Egress must be available in the LiveKit project. Self-hosted deployments must run Egress separately.
- The template joins the production room as a hidden subscribe-only Egress participant. It logs `START_RECORDING` only after joining and preparing its composition.
- A reporter video appears in reporter-specific layouts only while a participant identity beginning with `reporter-` is publishing in the TV room.
- These changes have not been verified against a live LiveKit project or a deployed website yet.
