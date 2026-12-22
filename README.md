# Expense Tracker

A Next.js and MongoDB expense tracker with server actions and integer-paisa money storage.

## Local setup

1. Copy `.env.example` to `.env.local`.
2. Start MongoDB.
3. Run `npm install`.
4. Run `npm run db:indexes`.
5. Run `npm run dev`.

MongoDB transactions require a replica set, including local registration with default categories.

## Scripts

- `npm run dev` starts the development server.
- `npm run build` creates a production build.
- `npm run lint` runs ESLint.
- `npm test` runs Vitest.
- `npm run db:indexes` synchronizes Mongoose indexes.
- `npm test` runs the Vitest unit suite.
- `npm run test:e2e` runs Playwright desktop and mobile smoke tests.

## Production deployment

### MongoDB

- Atlas: create a restricted database user and use a private/VPC or IP-restricted connection string.
- Self-hosted: enable authentication, bind MongoDB to private interfaces, put it behind a firewall, and require TLS. Do not expose port 27017 publicly.
- MongoDB transactions require a replica set. Atlas provides this automatically; configure `replSet` for local/self-hosted deployments.
- Run `npm run db:migrate` after deployment and `npm run db:indexes` to synchronize indexes.

### Environment

Use separate environment files:

- `.env.local` for local development
- `.env.production` for production builds and the production server
- `.env.production.example` as a sanitized template for production values

For a local build, `.env.local` is loaded automatically. On a production server, copy `.env.production.example` to `.env.production`, replace every secret placeholder, and do not upload `.env.local`. Environment variables configured directly in Vercel, PM2, Docker, or the hosting provider take precedence and can be used instead of `.env.production`.

Set `MONGODB_URI`, `JWT_SECRET`, `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY`, `APP_URL`, and all SMTP variables. Use distinct MongoDB users and secrets across environments. Keep `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` stable across every instance of the application.

### Nginx and HTTPS

Use `deploy/nginx.conf.example` as a starting Nginx reverse-proxy template. Install and renew a TLS certificate (for example, Certbot/Let’s Encrypt), forward the original host and protocol headers, and keep Next.js bound to loopback.

### PM2

Build and start the app with:

```bash
npm ci
npm run build
pm2 start ecosystem.config.cjs
pm2 save
pm2 startup
```

### Backups and restore

- Use Atlas continuous/cloud backups or `mongodump` for self-hosted MongoDB.
- Encrypt and verify backups off-host.
- Restore monthly to an isolated replica set or test server.
- Run application smoke tests and confirm counts/data integrity after restore.
- Record restore start time, end time, tested data, operator, and pass/fail result.
