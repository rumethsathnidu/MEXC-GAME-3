# MEXC Santa’s Sprint

**Sprint, dodge, deliver.**

Steer one lane at a time with the arrow keys, A and D, a swipe, or the two on-screen arrows. P, Space and the pause button pause the game. After ten successful dodges, Santa automatically delivers the gift. A hit sends the player back to the same tree. A clear run lasts about 21 seconds. There is no score, deadline or leaderboard.

## Play privately

Open the standalone MEXC-Santas-Sprint.html in a modern browser. To recreate it from this folder, run `node build.mjs`. This version always runs in practice mode. It creates a personalized practice JPEG on the device and opens the X composer on request. Attach the saved image manually for an image post.

The web build uses plain JavaScript, Canvas 2D, CSS, Web Audio and local artwork. The visual assets and code total under 1 MB. The 280 KB soundtrack plays during the ride. When the present is delivered, the music stops and the 188 KB completion sound plays once. Mute applies to both. To update the completion sound, replace `game-completion.mp3` in the project root and run `node build.mjs`. This copies the clip into `public/` and embeds both tracks in the standalone HTML.

## Set up the campaign

1. In `public/config.js`, set the account in `profile`, the full published X status URL in `postUrl`, and the campaign hashtag without the # in `hashtag`. Keep the URL blank until you want real entries. Both the client and Worker read this file.
2. Use a current Node.js release with npm. Sign in to the Cloudflare account that owns the Worker and check the existing D1 database.

```sh
npx wrangler login
npx wrangler d1 info santas-sprint
```

3. Confirm that the database UUID matches `database_id` in `wrangler.jsonc`. If setting up a new account, create `santas-sprint` in the D1 dashboard and update the existing `DB` binding with its UUID.
4. Initialize a **local** database and test the flow locally with a configured post URL. Use test names only.

```sh
npx wrangler d1 execute santas-sprint --local --file=./schema.sql
npx wrangler dev
```

5. Check a complete run on a phone and a desktop. Make sure a retry preserves progress, the saved photo has the right name and the finish screen confirms the entry. Check the direct photo link and the X draft. Localhost links work only on your machine.
6. When ready to publish, initialize the remote database and deploy the entire project from this directory.

```sh
npx wrangler d1 execute santas-sprint --remote --file=./schema.sql
npx wrangler deploy
```

Static hosting alone cannot save campaign entries or host personal cards. The Worker handles the API and two sharing routes. Only the public directory is served as static files.

## Review entries

Use your Cloudflare D1 console or run this in the project directory.

```sh
npx wrangler d1 execute santas-sprint --remote --command="SELECT * FROM participants ORDER BY completed_utc DESC"
```

The participants view contains display name, X username, confirmation flags, campaign URL, UTC completion timestamp and card ID. The timestamp identifies when the submission was recorded. No race times are stored. The same submission can be retried without duplicating the entry. Separate runs may use the same handle. Review duplicate handles before choosing winners.

The two X actions are self-confirmed. The game never requests an X password or OAuth session. Verify shortlisted accounts against the actual X campaign manually. Server checks cover the session, minimum plausible run length and ten reported safe lanes. They cannot establish who owns an X handle or prove human play. Apply rate limits to the two API routes before a large public campaign.

## Sharing and privacy

Each completed campaign entry creates a 1200 × 630 JPEG with the display name. Anyone with the unique link can see that card. The X handle is stored with the organizer record and omitted from the image. The X composer includes the share page URL. X controls whether a preview appears. Players can save and attach the JPEG or copy its direct link.

- `/s/<card_id>` shows the card with a replay link and X preview metadata.
- `/photo/<card_id>.jpg` serves the JPEG.
- There is no public participant list.

Keep the database restricted to organizers. Cards come from the player’s browser. Treat them as user submissions and review questionable entries against the database. Expired attempt records are pruned on new starts after 24 hours. Completed entries and photos remain until the organizer removes them. Set a retention period before launch. Removing an entry removes its hosted card after cache expiry. To close entry while retaining cards, clear postUrl and redeploy.

## Maintenance

Run `node build.mjs` followed by `node test.mjs` with Node 23.11 or current Node 24+. Tests use a simulated canvas and in-memory SQLite. For a real JPEG round-trip test, pass a 1200 × 630 JPEG as the first argument to the test script.

The horizontal logo and favicon come directly from the supplied MEXC SVG pack. Preserve the artwork and keep the horizontal logo left aligned with clear space.

[Brand guide](https://www.mexc.com/brand-guidelines) · [Cloudflare D1 setup](https://developers.cloudflare.com/d1/get-started/) · [Worker assets](https://developers.cloudflare.com/workers/static-assets/binding/)
