# Dialed

A phone app for dialing in espresso on the Breville Barista Touch (BES880). Log a shot, get one change to make, repeat, and save the recipe.

It runs entirely in the browser. Beans and shots are stored on the device, and there is no account or server. Use **More > Backup** to save a copy.

## Run it

```
npm install
npm run dev                       # local development
npm test                          # advice rules and backup
npm run build && npm run e2e      # phone-sized browser tests
```

The browser tests use your installed Chrome.

## Put it on a phone

Installing and offline use need HTTPS. `.github/workflows/pages.yml` publishes to GitHub Pages on every push to `main`, once Pages is set to "GitHub Actions" in the repo settings. Open the site on the phone, then use Add to Home Screen.

## How the advice works

`src/domain/advise.ts` returns the first rule that applies:

1. You liked it (balanced, rated 4 or 5): done. A choked shot always goes to rule 2.
2. Choked: grind coarser.
3. Dose off by more than 0.5 g: change the grind seconds.
4. Flow too fast or slow: change the grind size. It projects how long the shot would take to reach the target yield, so it doesn't matter when the machine stopped.
5. Yield off by more than 2 g: change the custom brew seconds.
6. Numbers fine but the taste is off: change yield, then grind, then temperature.

A change that reverses the previous one is never as large. At either end of the dial, it suggests moving the upper burr.

Machine limits are in `src/domain/machine.ts`. Grind range, basket sizes, first-drip timing, bean freshness and milk temperature come from Breville's manual. The 1:2 ratio, the 25–35 s window and the froth range of 1–8 do not.
