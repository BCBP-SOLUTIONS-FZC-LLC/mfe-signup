# Smoke tests

GET-only checks of a served sign-up page (`npm run test:smoke`, left out of `npm test`). They need a target:

```
docker run -d -p 127.0.0.1:18080:8080 <image>
SMOKE_BASE_URL=http://127.0.0.1:18080 npm run test:smoke
```

- **image** (a localhost URL, or `SMOKE_MODE=image`): the nginx image on its own. nginx's exact behaviour is checked: 404 for missing API, config and asset paths (never `index.html`), Cache-Control per location, no source maps, the default CSP.
- **live** (any other URL, or `SMOKE_MODE=live`): a deployment behind the edge. CloudFront's CSP must equal LLD §13.2 for the environment, HSTS must be set, `GET /api/v1/signup/session` must answer `200` with `Set-Cookie: sbff_sid` (`HttpOnly`, `Secure`, `SameSite=Strict`) and `Cache-Control: no-store`, and the terms URL must be configured in `prod`.

`ENVIRONMENT` is the environment the SDK validates the runtime config with (default `prod` for image, `dev` for live).
