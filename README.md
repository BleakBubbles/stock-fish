# <img src="art/logo.png" alt="" width="48" height="42"> Bullish Sharks

Your investments as moody sharks.
## Running it

Uses Node 26 (`.nvmrc`; CI and the hosted build use it too). Node 22 still works.

```sh
npm install
npm run dev        # http://localhost:5173
npm test           # unit tests
npm run lint       # ESLint
npm run build      # production build in dist/ (with the service worker)
```

To try it on a phone on the same Wi-Fi, run `npm run dev -- --host` and open the "Network" address
it prints. Over plain http on a LAN, browsers don't offer installing the app; that needs HTTPS (or
localhost).

In the app, add a shark and tap **Get free prices** for a free [TILLA](https://tillacrypto.com/)
key (US stocks and crypto). For other markets, open **Settings**, choose **Twelve Data** and paste
a free key from [twelvedata.com](https://twelvedata.com/pricing), or choose **Demo data**. On an empty tank,
**Load sample tank** adds sample tickers to try things out.

## Project docs

- Spec: [`docs/SPEC.md`](docs/SPEC.md)
- Sprite style guide: [`art/STYLE.md`](art/STYLE.md)
- Instructions for Claude Code: [`CLAUDE.md`](CLAUDE.md)

Licence: MIT. The Silkscreen font is under the SIL Open Font License
([`art/fonts/OFL-Silkscreen.txt`](art/fonts/OFL-Silkscreen.txt)).
