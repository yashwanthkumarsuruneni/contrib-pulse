# contrib-pulse

**A contributions card for your GitHub profile README, with CNCF project tracking.**

A compact contributions card for your GitHub profile README. It's one 830×150 strip, the same footprint as GitHub's contribution graph, showing your pull requests, reviews, issues and commits, ranked by repository or project.

Two modes:

- **GitHub stats** (default): all your public contributions, your own repos included.
- **CNCF**: only your contributions to CNCF projects, ranked by project with graduated, incubating and sandbox tiers.

![CNCF contributions example](https://card.contrib-pulse.workers.dev/yashwanthkumarsuruneni?ecosystem=cncf)

![GitHub contributions example](https://card.contrib-pulse.workers.dev/yashwanthkumarsuruneni?theme=dark)

**Try it:** [card.contrib-pulse.workers.dev](https://card.contrib-pulse.workers.dev/)

---

## Add it to your profile README

You need about 2 minutes and a GitHub account. No sign-up, token or install.

### 1. Open your profile repository

Your profile README lives in a repository with **exactly the same name as your username**, for example `github.com/octocat/octocat`.

- **Already have one?** Open it and click the pencil icon on `README.md`.
- **Don't have one?** Go to [github.com/new](https://github.com/new), set the repository name to your username, make it **Public**, tick **Add a README file**, and click **Create repository**. GitHub shows a "✨ special repository" note when the name is right.

### 2. Paste the card

Add this line where you want the card, and replace `YOUR_USERNAME`:

```md
![GitHub contributions](https://card.contrib-pulse.workers.dev/YOUR_USERNAME)
```

For **CNCF contributions only**, add `?ecosystem=cncf`:

```md
![CNCF contributions](https://card.contrib-pulse.workers.dev/YOUR_USERNAME?ecosystem=cncf)
```

Prefer clicking? Open `https://card.contrib-pulse.workers.dev/`, type your username, pick your options, and copy the generated line.

### 3. Commit

Click **Commit changes**, then open `github.com/YOUR_USERNAME`. The card appears in your profile README.

### Optional: match the viewer's light or dark mode

The card is light by default. To show the dark card to people browsing GitHub in dark mode, use this instead of the one-line version:

```html
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://card.contrib-pulse.workers.dev/YOUR_USERNAME?theme=dark">
  <img alt="GitHub contributions" src="https://card.contrib-pulse.workers.dev/YOUR_USERNAME">
</picture>
```

### Optional: show both cards

```md
![GitHub contributions](https://card.contrib-pulse.workers.dev/YOUR_USERNAME)
![CNCF contributions](https://card.contrib-pulse.workers.dev/YOUR_USERNAME?ecosystem=cncf)
```

---

## Options

Your username goes in the path: `https://card.contrib-pulse.workers.dev/YOUR_USERNAME`. Add options after `?`, joined with `&`.

| Option | Values | Default |
|---|---|---|
| `ecosystem` | `github`: all public contributions · `cncf`: CNCF projects only | `github` |
| `theme` | `light`, `dark`, `dim`, `transparent`, `high-contrast` | `light` |
| `years` | `1` to `5`: how far back to count | `1` |
| `layout` | `horizontal` (830×150 strip) or `vertical` (tall card, up to 10 rows) | `horizontal` |
| `limit` | `1` to `10`: rows in the vertical layout (the strip always shows 4) | `5` |
| `identity` | `true` adds your avatar, name and @username (useful outside your profile, e.g. in a blog post) | off |
| `accent` | hex colour without `#`, tints the glow | blue |
| `hide_border` | `true` removes the card's border | off |

Example: `https://card.contrib-pulse.workers.dev/octocat?ecosystem=cncf&theme=dim&years=3`

The longer form `/api/card?username=YOUR_USERNAME&…` also works.

### Themes

| Theme | Looks like |
|---|---|
| `light` | White card. The default, matching GitHub's default theme. |
| `dark` | Navy gradient with a blue glow. |
| `dim` | Soft slate grey, like GitHub's dark dimmed mode. |
| `transparent` | No background. Text switches between dark and light with the viewer's system colour scheme. |
| `high-contrast` | Black and white with solid badges; every text pair meets WCAG AAA (7:1+). |

---

## FAQ

**The card shows a broken image or an error.** Check the username in the URL: it must match your GitHub username exactly. The error card says what went wrong. Error cards are cached for only 60 seconds, so a fixed URL works again within a minute.

**My latest contributions aren't showing.** Cards are cached for about an hour, both by the service and by GitHub's image proxy. Check back later.

**My numbers are lower than I expected.**
- Only public activity counts. Private repositories are always left out, even when the server's token could see them, so a card can never reveal a private repo's name or activity.
- A commit counts once it lands on a repository's default branch. If maintainers squash-merge your PRs, that work shows under pull requests instead.
- `years=1` (the default) means the last 12 months. Try `&years=3`.

**Why isn't a CNCF project counted?** The CNCF list comes from the official [CNCF landscape](https://github.com/cncf/landscape) (graduated, incubating and sandbox projects). If a project was added recently, open an issue and it gets picked up on the next sync.

**Does it need access to my account?** No. It only reads public data, the same data your GitHub profile already shows.

---

## How CNCF matching works

`src/cncf-projects.json` is generated from the CNCF landscape and covers every **graduated, incubating and sandbox** project (archived ones are excluded), plus the `cncf`, `kubernetes-sigs`, `kubernetes-client` and `kubernetes-csi` orgs.

- A project's own GitHub org counts as a whole, so `kubernetes/kops` and `cilium/tetragon` are included.
- Projects hosted inside company orgs (e.g. `microsoft/...`) only count their listed repos.
- Exact repo matches win, so `spiffe/spire` is SPIRE while `spiffe/go-spiffe` is SPIFFE.

Refresh it when the landscape changes: `npm run sync:cncf`.

---

## Self-host your own instance

contrib-pulse authenticates as a **GitHub App**. There are no personal access tokens. The app needs no repository permissions beyond the mandatory read-only Metadata, and private repos are filtered out regardless.

1. **Register a GitHub App** at [github.com/settings/apps/new](https://github.com/settings/apps/new):
   - Homepage URL: your repo or deployment URL
   - Webhook: untick **Active**
   - Permissions: leave everything at **No access** (Metadata read-only is automatic)
   - Where can it be installed: **Only on this account**
2. On the app's page, note the **App ID**, then click **Generate a private key** to download a `.pem` file.
3. Click **Install App**, install it on your own account, and choose **Only select repositories** with any one public repo.
4. Deploy:

```sh
npm install
npx wrangler login
npx wrangler secret put GITHUB_APP_ID            # the App ID from step 2
npx wrangler secret put GITHUB_APP_PRIVATE_KEY   # paste the whole .pem file
npm run deploy
```

Preview locally without deploying:

```sh
GITHUB_APP_ID=123456 GITHUB_APP_PRIVATE_KEY="$(cat path/to/app.pem)" \
  npm run preview -- <username> light 1 "ecosystem=cncf" > card.svg
npm run preview -- --sample light > sample.svg     # no credentials needed
```

Run the Worker locally with `npm run dev`. Put `GITHUB_APP_ID` and `GITHUB_APP_PRIVATE_KEY` in a `.dev.vars` file first; Wrangler reads local secrets from there. It is already in `.gitignore`.

Tests: `npm test`.

### How it works

- `src/github.js`: one GraphQL query with an aliased `contributionsCollection` per year (each is capped at a 1-year span), using GitHub's per-repository breakdowns.
- `src/ecosystems.js`: `github` keeps every repo; `cncf` maps each repo to its CNCF project, or drops it.
- `src/render.js`: pure SVG rendering. Layout never depends on measured text width, so it renders the same in every browser. All user text is XML-escaped.
- `src/auth.js`: GitHub App auth. It signs an RS256 JWT with WebCrypto, exchanges it for a one-hour installation token, and caches it until 5 minutes before expiry. GitHub's PKCS#1 `.pem` is accepted as-is.
- `src/index.js`: the Cloudflare Worker. It validates input before calling GitHub, caches cards at the edge for an hour, and caches errors for only 60 seconds.

## License

MIT

contrib-pulse is an independent project. It is not affiliated with or endorsed by GitHub, the Cloud Native Computing Foundation, or the Linux Foundation.
