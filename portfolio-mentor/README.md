# Portfolio Mentor

A private app for your Trading 212 Stocks and Shares ISA. It runs free on Vercel and
works on your phone as a home screen app. It never places trades.

| Section | What it does |
| --- | --- |
| Overview | Total value, unrealised profit or loss, cash and each holding |
| News | Good (bullish) and bad (bearish) news for your holdings: what it means for you and the knock-on effect |
| Calendar | Big economy days, interest rate decisions and your companies' results, each explained |
| Agent | Buy, Hold or Sell for each holding with reasons, target shares, a monthly buying plan and a chat. Updates every minute while open |
| Compare | Two stocks side by side, and cheaper alternatives |
| Markets | Fear and Greed, main markets, and which sectors are rising |
| Earnings | Results dates, with a link that adds them to Google Calendar |
| Reports | Monthly report, three stock ideas, and the emails |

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

You can deploy with only `APP_PASSWORD` first. The app then runs on sample data, and you
add the rest later.

### 3. Open it
1. Open the link. Your browser asks for a username and password. Type anything as
   the username and your `APP_PASSWORD` as the password.
2. On iPhone: Share, then Add to Home Screen. On Android: menu, then Add to Home screen.

### 4. Turn on live company data, AI and emails (all free)
Add each one in Vercel under Settings, then Environment Variables. Click Redeploy once at
the end. The app works without them and tells you what is missing.

1. **Company numbers and results dates.** Sign up at finnhub.io and copy the API key from
   your dashboard. Add it as `FINNHUB_API_KEY`.
2. **AI chat and news labels.** Go to aistudio.google.com, sign in, and click Get API key.
   Add it as `GEMINI_API_KEY`. Don't turn on billing. On Google's free tier, Google may use
   what you send to improve its products. The app sends your holdings and their values with each chat question.
3. **Emails.** Turn on 2-Step Verification in your Google account. Then go to
   myaccount.google.com/apppasswords and create a password named Portfolio Mentor. Add your
   Gmail address as `GMAIL_ADDRESS` and the new 16-letter password as `GMAIL_APP_PASSWORD`.
4. **Scheduled emails.** Make up a long random password and add it as `CRON_SECRET`.

Emails go only to your own address:
- Morning digest: every day, between 6am and 8am UK time.
- Afternoon alert: Monday to Friday, between 3pm and 5pm, only if something is urgent.
- Monthly report: on the 1st, between 7am and 9am.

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

Each feature has one loader in `lib/<feature>/index.ts` that returns a shape from
`lib/contracts.ts` and never throws. Outside services live in `lib/sources/`.

- Trading 212 Public API v0, HTTP Basic auth, cached for 30 seconds.
- Finnhub free plan: US listings only, 60 calls a minute. Calls wait and retry at the limit.
- Forex Factory weekly calendar file: 2 downloads in 5 minutes, so it is kept for 3 hours. Its terms ban republishing the data, so get permission before other people use this app.
- Tradays calendar: free widget, shown in its own frame.
- Interest rate days for 2027 are typed into `lib/calendar/meetings.ts`. Add each new year there.
- Yahoo Finance charts, Google News RSS and the CNN Fear and Greed feed: unofficial, no key.
  Pages show a note when one does not answer.
- Google Gemini free tier. Set `GEMINI_MODEL` if the default model is retired.

While the portfolio is sample data, every section uses sample data and makes no outside calls.
`proxy.ts` locks every page behind `APP_PASSWORD`. Scheduled jobs use `CRON_SECRET`, and
the calendar feed uses a token made from the password. `vercel.json` holds the schedule in UTC.
