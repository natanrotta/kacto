# Kacto CRM site

Run `yarn install --frozen-lockfile` and `yarn start:all` at the repository root for the
[app](http://localhost:4000) and [site](http://localhost:4001) together. If the app is already
running, `yarn site:up` starts just the site. Vite proxies `/api` to port 4444.

## Cloudflare Pages

The [release guide](../../DEPLOY.md#site-público-no-cloudflare-pages) describes the manual
release to the `kacto-site` project. The site has its own Wrangler configuration. To test the
static output with Pages rules, run `yarn build:site` at the root and `wrangler pages dev`
inside `apps/site`. Verify the homepage, `/version.json` and a missing URL (404).
For local form submissions use the Vite server, which includes the API proxy.

### Review before the API is ready

Use `yarn workspace @kacto/site build --mode review` for a standalone Pages preview.
Both waitlist forms remain visible with data entry and submission disabled. Deploy this
build only to a preview branch. The standard release builds the site again with the forms
enabled and checks the API's CORS policy before publishing.

## Deployment

Apply the API migrations and deploy the API before serving the new site.
Run `yarn build:site` from the root and serve `apps/site/dist` at the root of the public domain.
Keep the existing dashboard and its deployment separate.

- On the same origin, proxy `POST /api/public/site-leads` to the API, before any HTML fallback.
- For a separate API domain, set `VITE_API_URL` **including** `/api` at build time and add the
  site's exact origin to the API's `ALLOWED_ORIGIN`. No browser credentials are sent.

The form collects name, email, WhatsApp, CTA source and optional UTM fields. The first submission
for each normalized email wins. A new or repeated submission returns the same success response.
Verify with a test address and check the row in `site_lead`. No account or CRM contact is created.

## Media

The silent demos were recorded on the desktop and mobile Kacto dashboard with fictional data.
The opening film combines the dashboard with the following Mixkit footage under the
[Mixkit Stock Video Free License](https://mixkit.co/license/).

- [Business people at work meeting](https://mixkit.co/free-stock-video/business-people-at-work-meeting-4809/)
- [Two coworkers talking and laughing](https://mixkit.co/free-stock-video/two-coworkers-talking-and-laughing-4872/)
- [Office workers hands typing on their devices](https://mixkit.co/free-stock-video/office-workers-hands-typing-on-their-devices-4835/)
