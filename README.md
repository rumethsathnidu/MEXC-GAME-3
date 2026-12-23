# MEXC Santa’s Sprint

Deploy this game as **one Cloudflare Worker with static assets and a D1 database**. Wrangler serves `public/` and runs `worker.mjs` for campaign submissions, share pages and photos. Uploading the HTML file alone gives you practice mode.

## 1. Check the account and campaign

Use Node.js 24 LTS with npm. Run the commands below in the directory containing `wrangler.jsonc`. The first `npx` invocation may ask to install Wrangler. These instructions use [Wrangler 4](https://developers.cloudflare.com/workers/wrangler/install-and-update/).

```sh
node --version
npx wrangler@4 --version
npx wrangler@4 login
npx wrangler@4 whoami
npx wrangler@4 d1 list
```

Check the account before changing any remote resources. This checkout already specifies a database ID and a campaign post. **Deploying with these settings enables real submissions.**

| Setting | Where to check | Expected value |
| --- | --- | --- |
| Worker name | `wrangler.jsonc` → `name` | `mexc-santas-sprint` |
| D1 binding | `wrangler.jsonc` → `d1_databases` | One entry named `DB` for `santas-sprint` |
| Static assets | `wrangler.jsonc` → `assets` | `./public`, binding `ASSETS` |
| X account and post | `public/config.js` | `MEXC_BD` and the [campaign post](https://x.com/MEXC_BD/status/2135237473232200156) |
| Hashtag | `public/config.js` | `MEXCSantasSprint` without the leading # |

**Existing database.** Match the UUID in `d1 list` to `database_id` in `wrangler.jsonc`. If they match, skip creation. If the expected database is missing, check the account before proceeding.

**New account only.** If you need a new database, run the following command once. Copy its UUID into the existing `database_id` field. Decline any prompt to add another binding.

```sh
npx wrangler@4 d1 create santas-sprint
```

Keep `run_worker_first` for `/api/*`, `/s/*` and `/photo/*`. The Worker and browser both use `public/config.js`. Keep credentials out of this public folder. See [D1 setup](https://developers.cloudflare.com/d1/get-started/) and [Worker routing](https://developers.cloudflare.com/workers/static-assets/routing/worker-script/).

## 2. Test locally

```sh
node build.mjs
node test.mjs
npx wrangler@4 d1 execute DB --local --file=./schema.sql
npx wrangler@4 dev --local
```

Open the local URL printed by Wrangler. The local database is separate from production. A nonempty `postUrl` lets you test the complete submission flow locally. Use a test name and handle. You can check the boxes for this test without posting on X.

1. Start a run. Steer with the arrow keys, A and D, a swipe or the on-screen arrows. Use P, Space or the pause button to pause.
2. Dodge 28 trees across 20 rows. Eight rows have two trees and only one open lane. Hit either tree, retry and confirm the previous progress remains. Clearing a pair adds two to the counter. A clear run takes about 39 seconds, including the gift toss.
3. Check that the house comes into view behind the last trees and grows smoothly as the sleigh approaches. Confirm that the sleigh clears the last tree, delivers the gift and plays the completion clip once. Check that mute suppresses the sound.
4. Wait for **Your campaign entry is saved.** Save the JPEG and open the copied photo link in another tab. Local links work only where the local server is accessible.
5. Stop Wrangler with Ctrl+C. Verify that the entry appears once in local D1.

```sh
npx wrangler@4 d1 execute DB --local --command="SELECT display_name, x_username, completed_utc, card_id FROM participants ORDER BY completed_utc DESC LIMIT 5"
npx wrangler@4 deploy --dry-run
```

The dry run should list both `env.DB` and `env.ASSETS`. It checks the bundle. The next section initializes the remote database and publishes the Worker.

## 3. Initialize production and deploy

**The following commands affect the selected Cloudflare account.** Confirm the database UUID and Worker name again. The schema creates missing tables, an index and a view. It preserves existing rows and does not migrate incompatible tables. Review any existing schema before reusing a database.

```sh
npx wrangler@4 d1 execute DB --remote --file=./schema.sql
npx wrangler@4 d1 execute DB --remote --command="SELECT COUNT(*) AS entries FROM participants"
npx wrangler@4 deploy
```

Open the HTTPS URL Wrangler prints. Check the campaign links, play a full run and verify the name on the saved card. This creates a real record, so use an identifiable organizer test handle and exclude it when choosing winners. Open the share page and photo from a second device. The X composer should include the public share URL. You can close the draft without publishing it.

For later code or campaign updates, rerun the build, tests, dry run and deploy. Deploy the Worker and `public/` together and reuse the same database. The browser checks the campaign URL returned by `/api/begin` against the post shown to the player. If they differ, the player must refresh before starting. Changing the post URL also invalidates unfinished runs for the previous campaign. To close entries while keeping existing cards accessible, set `postUrl` to an empty string in `public/config.js` and redeploy.

## 4. Review entries and manage storage

```sh
npx wrangler@4 d1 execute DB --remote --command="SELECT * FROM participants ORDER BY completed_utc DESC LIMIT 50"
npx wrangler@4 d1 execute DB --remote --command="SELECT campaign, x_username, COUNT(*) AS runs FROM participants GROUP BY campaign, x_username HAVING COUNT(*) > 1"
npx wrangler@4 d1 info santas-sprint
```

The `participants` view includes display name, X handle, confirmation flags, campaign URL, UTC submission time and card ID. It excludes the photo and session token. Retrying a submission returns the same receipt. Separate runs can use the same handle. The X actions are self-reported. Verify finalists manually and consider rate limits for `/api/begin` and `/api/finish` before a large launch.

- **Public links** — `/s/<card_id>` displays the share page. `/photo/<card_id>.jpg` serves the 1200 × 630 JPEG. Anyone with the link can view the display name. The game omits the handle from the card. X controls preview rendering.
- **Retention** — Runs expire after 24 hours. New starts prune up to 100 expired attempts at a time. Completed entries and photos persist until removed. Set a retention policy and restrict database access to organizers. Cached copies can outlive deletion.
- **Capacity** — Every completion stores a browser-generated JPEG in D1. Monitor database size against [D1 limits](https://developers.cloudflare.com/d1/platform/limits/). Treat the uploaded images as user submissions. The Worker checks size and JPEG headers, but cannot verify the pixels or prove human play.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Practice mode appears | Use the Wrangler URL and check that `postUrl` is populated. The standalone file always runs in practice mode. |
| Missing table or view | Apply `schema.sql` to the database for the affected environment. Check the [D1 CLI options](https://developers.cloudflare.com/d1/cli-commands/) for `--local` and `--remote`. |
| Start fails or returns 403 | Reload the game, confirm the campaign is open and serve the client and Worker on the same origin. |
| Save fails | Keep the finish screen open and retry. For a closed or expired run, save the image and refresh. Inspect Worker logs with `npx wrangler@4 tail` and check D1 capacity. |
| Sharing returns 404 | Check the current D1 binding, routing patterns and card ID. A local card ID will not exist in production. |

## Offline build and maintenance

Open `MEXC-Santas-Sprint.html` for private practice. No campaign entry is sent. To update the finish sound, replace the root `game-completion.mp3` and run `node build.mjs`. It copies the clip to `public/` and embeds the assets in the standalone file. Edit the source files and rebuild instead of editing generated HTML.

`node test.mjs` checks that the standalone file matches the current sources, runs the game with a simulated canvas and tests the Worker against in-memory SQLite. The simulation covers late turns between frames, quick swipes, collisions, retries, pauses and delivery. Pass a saved game JPEG as an optional argument to test its round trip.

The MEXC logo is centered in the game header on desktop and mobile. Preserve the supplied artwork and leave clear space around it. See the [MEXC brand guide](https://www.mexc.com/brand-guidelines).
