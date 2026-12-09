# Deploying Stuck candidates

**The short answer.** This is a plain Next.js app with no database, no secrets and no settings to fill in. You connect the GitHub repository to Vercel once, and from then on every push to `main` goes live by itself. If you would rather host it yourself, the same app runs in Docker.

Vercel changes its screens now and then. The button names below are the ones Vercel showed in December 2026; if one has moved, look for the same words nearby.

## Words you need

- **Vercel**: a hosting service for Next.js apps. It takes the code from GitHub, builds it and serves the page.
- **Deployment**: one built copy of the app, made from one commit. Every push makes a new one, and the old ones stay, so you can go back.
- **Production address**: the short web address, like `your-project.vercel.app`, that always shows the newest deployment of `main`. This is the one you share.
- **Preview deployment**: a deployment of any other branch or pull request, with its own long address. It lets you check a change before it reaches `main`.
- **Environment variable**: a setting the app reads from outside the code. This app needs none.

## Before you start

- A GitHub account that can see this repository (yours, or your fork of it).
- A Vercel account. The free Hobby plan is enough. Sign up with **Continue with GitHub** so the two are linked.
- Nothing else: no database, no API keys, no email server. The page reads the CSV in the visitor's browser and never uploads it.

## Part 1: Deploy to Vercel (once, about 5 minutes)

1. Go to [vercel.com/new](https://vercel.com/new). (From the dashboard: **Add New…** → **Project**.)
2. Under **Import Git Repository**, find this repository and click **Import**. If it isn't listed, follow the link on that screen to give Vercel access to your GitHub repositories, then come back.
3. On the configure screen, check these and change nothing else:
   - **Project Name**: pick one. It becomes the production address, for example `stuck-candidates` → `stuck-candidates.vercel.app` (Vercel adds a suffix if the name is taken).
   - **Framework Preset**: it should already say **Next.js**. Vercel finds it from `package.json`.
   - **Root Directory**: leave it as `./`.
   - **Build and Output Settings**: leave the defaults. Vercel runs `npm install` and then `npm run build`.
   - **Environment Variables**: leave empty. In particular, don't add `BUILD_STANDALONE`: that one is only for the Docker image (see "How it works inside").
4. Click **Deploy** and wait. The first build usually takes a minute or two.
5. When Vercel says the deployment is ready, open the project. The production address is listed under **Domains**.
6. Nothing to set for Node.js. `package.json` says `"engines": { "node": "24.x" }`, and Vercel uses that instead of the **Node.js Version** in its settings, so Vercel, Docker and the GitHub tests all run Node 24. The build log shows a line saying the `engines` field overrides the project setting: that is expected.

## Part 2: Check that it works (2 minutes)

Do this after the first deploy, and after any change you are unsure about.

1. Open the production address in a **private (incognito) window**. The page should open straight away, with no login. If Vercel asks you to log in, you opened a single deployment's long address instead of the production address: copy the address from **Domains**.
2. Follow the four numbers in the picture below.
3. On **Dana Wu**'s tab, click **Download .eml**. A file named `dana-wu.eml` should download, and it opens in Outlook or Apple Mail.
4. Optional, to see that nothing is uploaded: open your browser's developer tools on the **Network** tab, then drop any CSV file on the page. No new request appears: the file is read inside the browser.

![The sample file loaded on the page, with the four things to check marked 1 to 4](docs/deployment/check-the-live-site.png)

1. **Try the sample file**. Loads a made-up export that ships with the site. Why it matters: you can test the live site without any real candidate data.
2. **Counting days up to**. Set it to 30 Nov 2026. The sample's newest date is Mon 30 Nov 2026, so the page shows a yellow box with a **Use Mon 30 Nov 2026** button that does it for you. Why it matters: the numbers in 3 and 4 are counted up to that date; with today's date they come out different.
3. **The summary line**. It must read exactly: *47 rows read: 1 duplicate removed, 2 conflicting rows merged, 21 stuck, 5 with no date, 5 need a look, 9 on track, 4 closed*. Why it matters: these are the hand-counted totals the unit tests check, so a match means the live site runs the same rules as the tests.
4. **The tabs**. They must read **Dana Wu (14)**, **Mike Torres (6)**, **Unassigned (6)** and **Needs a look (5)**. Each number counts everyone in that tab's email, so the first three add up to the summary's 21 stuck plus 5 with no date. Why it matters: one tab per hiring manager is the whole point of the tool, and these counts are pinned by the browser tests too.

If all four match, the deployment is good.

## Part 3: Day to day

- **Every push to `main` goes live by itself**, usually within a couple of minutes. You don't click anything in Vercel.
- **Every other branch and pull request gets a preview deployment.** Vercel posts its address on the pull request, so you can check the change before merging.
- **Vercel does not wait for the tests.** GitHub Actions runs the tests ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) separately, and Vercel deploys a push to `main` even if they fail. So merge to `main` only when the pull request shows a green check.
- **To undo a bad release**, go back to the previous one: on the **Deployments** page, open the **⋯** menu on the last good production deployment and choose **Instant Rollback**. It takes seconds and doesn't rebuild anything. On the free Hobby plan you can only go back one release. Then fix the problem in the code and push again.

## How it works inside

One word first: a **build** turns the source code into the files a server runs. `npm run build` writes them to the `.next/` folder.

What runs, and when:

| You do | What runs | Result |
|---|---|---|
| Push to `main` | Vercel installs the packages and runs `npm run build` | A new deployment; the production address now points to it |
| Push to any branch | GitHub Actions runs lint, typecheck, the unit tests, the build and the browser tests | A green check or a red X on the commit |
| Open the page and drop a CSV | The browser reads the file with the code in `src/core/` | The emails appear on the page; nothing is sent to a server |

The files that matter for deploying:

| File | What it does |
|---|---|
| [`package.json`](package.json) | The `build` and `start` commands that Vercel, Docker and you all use, and the Node.js version (`engines`) Vercel builds with |
| [`next.config.ts`](next.config.ts) | Next.js settings. It builds a self-contained server only when `BUILD_STANDALONE=1`, which only the Dockerfile sets. On Vercel it isn't set, so Vercel builds the app its own way |
| [`Dockerfile`](Dockerfile), [`docker-compose.yml`](docker-compose.yml) | The self-hosted path (Part 4). Vercel ignores them |
| [`.github/workflows/ci.yml`](.github/workflows/ci.yml) | The tests on every push. Separate from Vercel |
| [`public/samples/`](public/samples/) | The sample files behind the "Try the sample file" links, served as plain files |

Nothing is stored on the server. The only thing the page remembers is each manager's email address, and that is kept in the visitor's own browser.

## Part 4: Host it yourself with Docker (instead of Vercel)

On any server with Docker installed:

```sh
git clone https://github.com/RonaldAllanRivera/discovered.git
cd discovered
docker compose up --build -d
```

The page is then on port 3000. A clean build took about 2 minutes on the author's PC (see the [write-up](docs/write-up.md#ten-minute-check)).

To update it later: `git pull`, then `docker compose up --build -d` again.

Put HTTPS in front of it (for example with Caddy or nginx) before you share the address. Browsers only allow the **Copy email** button to use the clipboard on HTTPS pages or on `localhost`. Vercel gives you HTTPS automatically.

## How it was proved, and what to watch

Proof so far:

- A clean GitHub machine installs, builds and passes every test in about a minute: [the passing run](https://github.com/RonaldAllanRivera/discovered/actions/runs/48297155196).
- A clean Docker build plus start took 116 seconds.
- The Part 2 checks are the same numbers the unit tests and browser tests pin, so a match on the live site means production behaves like the tests.

⚠ Things to know:

- **Vercel deploys even when the tests fail.** Check for the green check before you merge to `main`.
- **Share the production address**, not a long deployment address. Single deployments can ask visitors to log in.
- **Don't set `BUILD_STANDALONE` on Vercel.** It is only for the Docker image.
- **Self-hosted means HTTPS**, or **Copy email** won't work.

See it yourself (looking is safe; nothing here changes the live site):

```sh
# Run the production build on your own machine, then open http://localhost:3000
npm ci && npm run build && npm start

# Is the live site up? Expect "HTTP/2 200"
curl -sI https://your-project.vercel.app | head -1

# Is it this app? Expect "<title>Stuck candidates"
curl -s https://your-project.vercel.app | grep -o "<title>[^<]*"
```
