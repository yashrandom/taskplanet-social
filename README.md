# Orbit Social

A mobile-first mini social feed for the 3W full-stack internship assignment. The design follows the TaskPlanet Social reference, including the dark theme, rewards, composer, horizontally scrollable filters, public posts and bottom navigation. Larger screens use a navigation rail and a rewards sidebar.

**Stack** — React with Vite and plain CSS, Node.js with Express, MongoDB via the official Node driver. Only the `users` and `posts` collections are used by the application.

## Run locally

Install [Node.js 24 LTS](https://nodejs.org/) and extract the whole project. On Windows, double-click **Start-Windows.cmd**. Alternatively, run these commands from the project root.

```sh
npm ci
npm start
```

Open [http://127.0.0.1:5173](http://127.0.0.1:5173). The health endpoint is [http://127.0.0.1:5000/api/health](http://127.0.0.1:5000/api/health). Leave the terminal open. Press Ctrl+C to stop.

- The first run installs missing frontend and backend packages and downloads an actual MongoDB 7.0.24 binary via `mongodb-memory-server-core`. Internet access and a supported platform are needed. The database is local to the machine. Data persists in the ignored `.local/mongodb` directory.
- The root launcher sets its own local URLs and database for a repeatable demo. Use the separate-service instructions below to run against Atlas.
- The local demo fills a fresh database with 12 posts by eight fictional accounts. These accounts cannot log in. Choose **Log in → Sign up**, enter a name, username, email and password, then log in. No external API key is needed.
- If you want a fresh dependency install, run `npm ci`, `npm --prefix backend ci` and `npm --prefix frontend ci`. If the database download fails, use an installed MongoDB server or Atlas as described below.

## Try the features

1. Read posts without signing in. Sort by likes, comments or shares, filter promotions, search a handle or hashtag and load another page.
2. Create a new account. Publish text, attach a JPEG, PNG or WebP with the camera, or combine both. A post must have at least one. Images are limited to 5 MB and 25 megapixels.
3. Open a private window and create a second account. Like a post, tap its like count to see usernames, open comments and send a reply. Check the first window without refreshing.
4. Follow the author and choose **For You**. Copy a share link and open it while logged out. To log out, open the avatar at the top.
5. Earn 100 points for the first post of the day and 5 for each distinct post by another user that you both like and comment on that day, up to 15. Daily progress resets at midnight in India. The leaderboard shows accumulated points.

The promotion toggle labels a post for the Promotions filter. Chat opens public conversations sorted by comment count. There are no paid ads, wallets, private messages or third-party offers. Points are for the demo only.

## Project layout

| Location | Purpose |
| --- | --- |
| `frontend/src/App.jsx` | Navigation, account, session and feed controls |
| `frontend/src/Composer.jsx`, `Post.jsx`, `Rewards.jsx` | Reusable UI and interactions |
| `frontend/src/useFeed.js`, `api.js` | API requests, pagination, live events and request cancellation |
| `frontend/src/components.css`, `responsive.css` | Dark and light themes and responsive layout |
| `backend/src/server.js`, `app.js`, `db.js` | Database indexes, Express setup, event stream and startup |
| `backend/src/auth.js`, `posts.js`, `rewards.js` | Authentication, post routes and conditional updates |
| `backend/test`, `frontend/test` | API integration tests and React workflow test |
| `scripts/local.js` | Local bootstrap and isolated test runner |

## Test and build

Run from the root after `npm ci`.

```sh
npm test
npm run build
```

The test runner installs missing app dependencies and launches its own temporary MongoDB instance. Eight Node tests cover service health, frontend origin settings, authentication, invalid inputs, image storage, concurrent likes, comments, rewards, live events, ordering, pagination and the two collections. A Vitest and Testing Library test exercises the React UI against a separate temporary database and real API in jsdom. The production build goes to `frontend/dist`.

## Run against your own database

Copy `backend/.env.example` to `backend/.env`. Put a database name in the URI, e.g. `mongodb://127.0.0.1:27017/orbit_social`. Copy `frontend/.env.example` to `frontend/.env`. Never commit either real environment file.

Run the API and frontend in two terminals from the repository root.

```sh
npm --prefix backend ci
npm --prefix backend start
```

```sh
npm --prefix frontend ci
npm --prefix frontend run dev
```

The example configuration uses [http://localhost:5173](http://localhost:5173). If necessary, match `CLIENT_ORIGIN` to the exact browser origin. To populate a newly created, empty database with sample posts, set `SEED_DEMO=true` on the backend before first start or run `npm --prefix backend run seed`. It skips a database containing posts or real users.

## Deployment

Use the same GitHub repository in both hosting dashboards. Set the root directory separately for each service. The root launcher is for local development only.

1. In [MongoDB Atlas](https://cloud.mongodb.com/), create a cluster and a database user with read/write access to `orbit_social`. Get the Node driver connection string. Insert the database name before the query string and URL-encode special characters in credentials. Keep this string in the backend environment.
2. Create a [Render](https://dashboard.render.com/) Node web service with root `backend`, build `npm ci`, start `npm start`, health check `/api/health`. Set `NODE_VERSION=24`, `NODE_ENV=production`, `TRUST_PROXY=1`, `MONGODB_URI` and optionally `SEED_DEMO=true`. Render supplies the port.
3. On the service, open **Connect → Outbound**. Allow the listed CIDR ranges in the Atlas project IP access list. Retry the deployment if the initial connection timed out. Check that the service URL plus `/api/health` returns `{"ok":true}`.
4. In [Vercel](https://vercel.com/new), import the repository, select `frontend` as root and Vite as the framework. Use `npm ci`, `npm run build` and output `dist`. Set `VITE_API_URL` to the HTTPS Render service origin, with no `/api` or other path. Deploy. Changes to this variable require a new frontend build.
5. In Render, set `CLIENT_ORIGIN` to the Vercel production origin including `https://` and redeploy. If multiple frontends are needed, separate their exact origins with commas. Open the production domain and test two accounts in separate windows.

See [Atlas connections](https://www.mongodb.com/docs/atlas/connect-to-database-deployment/), [Render Express](https://render.com/docs/deploy-node-express-app), [Render outbound ranges](https://render.com/docs/outbound-ip-addresses) and [Vercel monorepos](https://vercel.com/docs/monorepos).

## Data model and design choices

- **users** holds unique normalized email and username, public name, salted scrypt password hash, a maximum of five hashed session tokens, follow list, points and daily reward state. A login token stays in the browser tab’s session storage. Sessions expire in seven days and logout revokes the current token.
- **posts** holds the author snapshot, text, an optional re-encoded WebP binary, activity counters, likes and comments with usernames and timestamps. Images are served separately and decoded on the server with Sharp. The feed omits binary data and full comment threads.
- Feed pages use a sort key plus the unique post ID, in batches of eight. Compound indexes support the time and engagement orders. Changing scores can move posts between pages. The client removes duplicates and reloads rankings when a sort is selected again after switching tabs.
- Conditional MongoDB writes update embedded arrays and counters together. The API returns the new counts immediately. Server-sent events update other open tabs on the same API instance. Larger deployments would need shared event delivery. A post caps likes at 10,000 and comments at 1,000 to bound embedded document size. Search uses escaped substring matching for a small dataset.

## API summary

Use `Authorization: Bearer <token>` for authenticated requests. All paths below are under `/api`.

| Method and path | Access | Result |
| --- | --- | --- |
| `POST /auth/signup` | Public | Create an account with name, username, email and password |
| `POST /auth/login` | Public | Return user and session token |
| `GET /me`, `POST /auth/logout` | Member | Restore or revoke a session |
| `GET /posts` | Public | Feed with optional sort, q, author, promoted and cursor |
| `GET /posts/:id`, `GET /posts/:id/image` | Public | Post, named likes and comments, or attachment |
| `POST /posts` | Member | Accept text, image data URL or both |
| `PUT /posts/:id/like`, `DELETE /posts/:id/like` | Member | Like once or unlike |
| `POST /posts/:id/comments`, `POST /posts/:id/share` | Member | Send a comment or count a copied link |
| `PUT /follow/:username` | Member | Set follow state |
| `GET /leaderboard`, `GET /events`, `GET /health` | Public | Rankings, public updates and database health |
