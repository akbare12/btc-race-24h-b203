import { runBars } from './vendor/makefun-bars.ts';
/* Vol-Scaled True-Anchor Washout Sniper V185-24h — BTC race bot (btc-race-24h-20261130-0200) */
const SYM = 'CBBTC';
const MIC = 1000000n;
const CHUNK = 172n * MIC; /* $172/bar staged chunk, unique per account */
const MICRO = 1500000n; /* $1.50 insurance micro-buy, bar 1436 */
const KV = 3.8, OFF = 79, TP = 248n, SL = 145n, TROUGH = 8, COOL = 120, W0 = 60, W1 = 1350, STAGES = 3;
const TRAIL_ARM = 130n, TRAIL_GIVE = 80n;
let closes: bigint[] = [];
let armed = false, trough = 0n, troughBar = -1, trigBar: number | null = null, stageFilled = 0, pendId: string | null = null, pendStage = 0, entered = false, peak = 0n, exitId: string | null = null, exitPend = false, filledTrades = 0, shots = 0, coolUntil = 0, prevHolding = false;
async function onBatch(state: any, batch: any) {
  const c = state.close(SYM); if (c === null) return [];
  closes.push(c);
  const n = closes.length, i = state.seq;
  for (const f of batch.fills) {
    if (f.status === 'filled') {
      filledTrades++;
      if (pendId && f.client_id === pendId) { stageFilled = pendStage; pendId = null; }
      if (exitId && f.client_id === exitId) { exitId = null; exitPend = false; armed = false; trigBar = null; stageFilled = 0; entered = false; peak = 0n; shots++; coolUntil = i + COOL; }
    } else {
      if (pendId && f.client_id === pendId) pendId = null;
      if (exitId && f.client_id === exitId) { exitId = null; exitPend = false; }
    }
  }
  if (state.warmingUp || n < 50) return [];
  /* L1: vol60 RMS of last 120 abs returns x sqrt(60); dyn_dip = max(130, k_vol x vol60) */
  let s2 = 0, cnt = 0;
  for (let k = Math.max(1, n - 120); k < n; k++) { const r = Number(closes[k] - closes[k - 1]) * 10000 / Number(closes[k - 1]); s2 += r * r; cnt++; }
  const vol60 = Math.sqrt(s2 / Math.max(1, cnt)) * Math.sqrt(60);
  const dynDip = Math.max(130, KV * vol60);
  let mx = 0n; for (let k = Math.max(0, n - 480); k < n; k++) if (closes[k] > mx) mx = closes[k];
  const dropHi = Number((mx - c) * 10000n / mx);
  let s = 0n, sc = 0; for (let k = Math.max(0, n - 360); k < n; k++) { s += closes[k]; sc++; }
  const sma = s / BigInt(sc);
  const anchor = closes[0] < sma ? closes[0] : sma;
  const armOk = dropHi >= dynDip && c * 10000n <= anchor * BigInt(10000 - OFF);
  /* L2 latch arming: once armed, stays alive; trough keeps tracking new lows until trigger */
  if (!armed && !entered && shots < 2 && i >= coolUntil && i >= W0 && i <= W1 && armOk) { armed = true; trough = c; troughBar = i; }
  if (armed && c < trough) { trough = c; troughBar = i; }
  /* L3 trigger: trough+8, rebound >= +20, r5 > 0, r30 >= -40 */
  const reb = (armed && trough > 0n) ? Number((c - trough) * 10000n / trough) : -1;
  const r5 = Number(closes[n - 1] - closes[n - 6]) * 10000 / Number(closes[n - 6]);
  const r30 = Number(closes[n - 1] - closes[n - 31]) * 10000 / Number(closes[n - 31]);
  if (armed && trigBar === null && !entered && i >= W0 && i <= W1 && i - troughBar >= TROUGH && reb >= 20 && r5 > 0 && r30 >= -40) { trigBar = i; entered = true; stageFilled = 0; }
  /* L4 exit first, then fall-through to staging (never return [] in holding branch before staging) */
  const held = state.positions.get(SYM);
  const hval = held ? state.value(SYM, held.qty) : 0n;
  const holding = !!held && held.qty > 0n && hval >= MIC;
  if (holding && !prevHolding) peak = 0n;
  prevHolding = holding;
  if (holding && !exitPend) {
    const gain = (hval - held.cost) * 10000n / held.cost;
    if (gain > peak) peak = gain;
    if (gain <= -SL || gain >= TP || (peak >= TRAIL_ARM && gain <= peak - TRAIL_GIVE)) {
      const id = 'x' + i; exitId = id; exitPend = true;
      return [{ side: 'sell', symbol: SYM, qty: held.qty, max_slippage_bps: 100, client_id: id }];
    }
  }
  if (exitPend) return [];
  /* L4 staged entry: ONE chunk per bar, client_id match, NO !holding condition on staging branch */
  if (trigBar !== null) {
    if (stageFilled === 0 && i - trigBar > 10) { armed = false; trigBar = null; stageFilled = 0; entered = false; peak = 0n; }
    else if (pendId === null && stageFilled < STAGES && state.cash >= CHUNK) {
      const st = stageFilled + 1, id = 'c' + trigBar + 's' + st;
      pendId = id; pendStage = st;
      return [{ side: 'buy', symbol: SYM, notional_quote_units: CHUNK, max_slippage_bps: 30, client_id: id }];
    }
  }
  /* L5 insurance: bar 1436, no trades yet, cash >= $2 -> micro-buy $1.50 */
  if (i === 1436 && filledTrades === 0 && state.cash >= 2000000n) return [{ side: 'buy', symbol: SYM, notional_quote_units: MICRO, max_slippage_bps: 30, client_id: 'ins1436' }];
  return [];
}
await runBars({ onBatch });
