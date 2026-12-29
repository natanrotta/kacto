# Kacto CRM site

Run `yarn install --frozen-lockfile` at the repository root. Start the local API with
`yarn backend:up` and run `yarn site:up` in a second terminal. Open
[localhost on port 4001](http://localhost:4001). The Vite server proxies `/api` to port 4444.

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
