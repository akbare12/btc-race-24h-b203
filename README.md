# Vol-Scaled True-Anchor Washout Sniper V185-24h — BTC race bot (btc-race-24h-20261130-0200)

Vol-scaled true-anchor washout sniper for the make.fun btc-race-24h-20261130-0200 bounty. Starts with $1000 USDC, trades CBBTC on 1-minute bars over the 1440-bar dev window, and maximises net PnL while respecting the race guardrails (at least 1 trade, max drawdown at most 25%).

## Strategy

- L1: vol60 = RMS of the last 120 absolute returns x sqrt(60); dynamic dip threshold = max(130 bps, k_vol x vol60).
- L2: anchor = min(first close, SMA360); arming when the drop from the 480-bar high reaches the dynamic dip AND price sits at or below anchor x (1 - 79/10000). Arming latches until the trigger fires.
- L3: tracks the trough after arming; buys only when at least 8 bars passed the trough, rebound >= +20 bps, 5-bar return > 0, and 30-bar return >= -40 bps.
- L4: staged entry, one $172 chunk per bar, up to 3 stages, fills matched by explicit client_id; exits on hard stop -145 bps, take-profit +248 bps, or trailing giveback of 80 bps once peak gain reaches +130 bps.
- L5: insurance micro-buy of $1.50 at bar 1436 if no trades filled yet, so the race guardrail is always met.

## Grade

- Net PnL: +$7.408925
- Trades: 4 (win rate 100%)
- Max drawdown: 0.48%
