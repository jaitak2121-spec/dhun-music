# Dhun combined update — December 2026

## Changes

- New device sign-in shows the account/activity notice before Continue, with Terms and Privacy links. Connecting includes account ID, active UTC date, platform and version; no songs, history or listening duration. Existing choices are preserved until another connection is approved. Profile can stop and erase sharing; anonymous usage and backups remain separate.
- Owner-only announcement controls support one public text notice, audience (everyone/guest/signed-in), platforms, known in-app action and expiry within 90 days. Apps fetch without account credentials. Dismissal is local. Guests receive messages too. No push-notification permission is requested.
- Private feedback works without an account. Name, 1–5 rating and review are required; suggestions are optional. Platform, version and submission date accompany the review. Names are self-reported. Nothing becomes a public testimonial automatically. Owner dashboard shows the latest 200. Feedback expires after 180 days. A dismissible invitation appears once after a few app launches; manual entry stays available.
- Search prioritizes relevant originals over unsolicited covers/remixes, respecting explicit version requests and Unicode. Existing source suggestions remain; recent-query typo suggestions never replace the submitted query. Desktop/iPhone cache short-lived results; Android keeps its existing cache and filters.
- Android caches a bounded local Home snapshot, publishes partial sections, preserves content on refresh failure and adds “Not interested” with reset. Radio-led shelves name their inspiration. Desktop adds artist choices and language/mood menus to its existing listening/skip learning and discovery system.

## Release controls

Branch `dhun-next-update` builds/tests but cannot publish installers. Push main once final checks pass, producing one combined Android preview and desktop 0.6.6 update. iPhone remains an unsigned developer preview.

## External branding requirement

Google project `dhun-music-jaitak2121` already names the app **Dhun**. On 1 December Google's check reported homepage ownership unverified and instructed verification followed by a 24-hour wait. The existing Search Console property and Google verification file remain available; the file was publicly reachable after deployment. Do not claim consent-screen rebranding until Google's verification visibly succeeds. The managed callback still uses Neon's domain.

## Validation

Cloud/desktop unit tests, site production build, PostgreSQL isolation with rolled-back fixtures, and Electron GUI smoke tests check changed flows. Android/iPhone branch checks must pass before release. GUI feedback tests stub IPC and never send synthetic reviews to production.
