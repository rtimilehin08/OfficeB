# Portfolio Mentor

A private dashboard for your Trading 212 Stocks and Shares ISA. Step 1 shows your
total value, unrealised profit or loss, cash, and each holding. It runs free on Vercel
and works on your phone as a home screen app.

Until you add your API key, the app shows made-up sample data.

## Set it up (no coding needed)

### 1. Get your Trading 212 API key
1. Open the Trading 212 app or website and switch to your Stocks and Shares ISA.
2. Go to Settings, then API (Beta), then Generate API key.
3. Give it a name like "Portfolio Mentor".
4. Tick only the permissions that read your account and portfolio. Leave every order
   permission off. The app never places trades.
5. Copy the API key and the API secret into a safe note on your device. Trading 212
   shows the secret once.

### 2. Put the app online with Vercel (free)
1. Go to vercel.com and sign up with your GitHub account.
2. Click Add New, then Project, then Import next to the OfficeB repository.
3. Set Root Directory to `portfolio-mentor`.
4. Open Environment Variables and add these four:
   - `APP_PASSWORD`: a long password you choose. The dashboard asks for it.
   - `T212_API_KEY`: your API key.
   - `T212_API_SECRET`: your API secret.
   - `T212_ENV`: `live`
5. Click Deploy. After about a minute, Vercel shows your link.

### 3. Open it
1. Open the link. Your browser asks for a username and password. Type anything as
   the username and your `APP_PASSWORD` as the password.
2. On iPhone: Share, then Add to Home Screen. On Android: menu, then Add to Home screen.

To change a key later, edit it in Vercel under Settings, then Environment Variables,
then click Redeploy.

## For developers

```
npm install
cp .env.example .env.local   # fill in values
npm run dev                  # http://localhost:3000
npm test                     # unit tests
npm run typecheck
```

Data comes from the Trading 212 Public API v0 (`/equity/account/summary` and
`/equity/positions`) with HTTP Basic auth (`key:secret`). Responses are cached for
30 seconds to stay inside Trading 212 rate limits. `proxy.ts` locks every page
behind `APP_PASSWORD`.
