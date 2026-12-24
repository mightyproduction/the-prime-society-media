# The Prime Society Media

Integrated radio, television and entertainment platform for Mega Prime Radio, Midul Pes Radio and Mega Prime TV.

## Hosting and setup

- The public website is configured for GitHub Pages using the repository's free static-site hosting.
- The GitHub Actions workflow builds the Vite application and publishes the `dist/` folder.
- Supabase provides staff authentication, the database and Edge Functions.
- Never put a Supabase service-role key, LiveKit API secret, or other server secret in browser code or GitHub files.
- The Vite build uses the public Supabase publishable key. This key is designed for browser use; database access must still be protected by Row Level Security.

## Live audio and video

- LiveKit WebRTC rooms carry live radio, television and approved reporter feeds directly to the website.
- Broadcasters receive publish permission only after staff authentication, active-profile checks and station assignment checks.
- Public listeners receive short-lived subscribe-only tokens. Public visitors cannot publish into station rooms.
- The private broadcaster collaboration rooms remain separate from the public station production rooms.
- Public station ON AIR status is managed through the station output control function.

## Free-plan limits

The current LiveKit Build plan has hard included allowances, including 5,000 WebRTC participant minutes and 50 GB of downstream data transfer per month, with a 100-participant concurrency limit. These are shared project allowances, not unlimited broadcasting. When a free allowance is exhausted, new requests can fail. Provider plan terms and allowances can change. This project does not promise unlimited public streaming at zero cost.

Supabase and GitHub also apply free-plan limits and service terms. The project is intended to use free tiers only; do not add payment details or enable paid upgrades.

## Development

1. Use Node.js 22.
2. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` for a local build.
3. Run `npm install`, then `npm run dev`.
4. Run `npm run build` to create the production site in `dist/`.

A successful deployment does not by itself prove that a live broadcast is working. Test with an authorized broadcaster and a separate public listener device before announcing a station as live.
