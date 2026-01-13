/**
 * TikTok client (MVP)
 * Default is mock mode. Replace fetchCampaignMetricsForAccount with TikTok Reporting API.
 */

function randBetween(min, max) { return Math.random() * (max - min) + min; }
function clamp(n, min, max) { return Math.max(min, Math.min(max, n)); }

const mockState = new Map(); // advertiser_id -> Map(campaign_id -> totals)

function ensureMockAccount(advertiserId) {
  if (!mockState.has(advertiserId)) mockState.set(advertiserId, new Map());
  const m = mockState.get(advertiserId);

  if (m.size === 0) {
    for (let i = 1; i <= 40; i++) {
      const id = String(100000 + i);
      const spend = randBetween(10, 80);
      const value = randBetween(0, 120);
      m.set(id, {
        id,
        name: `CAMP_${i}`,
        totals: {
          spend,
          clicks: randBetween(20, 200),
          button_clicks: randBetween(5, 60),
          conversions: randBetween(0, 8),
          value,
          profit: value - spend
        }
      });
    }
  }
  return m;
}

function simulate30MinDelta() {
  const spend = randBetween(5, 60);
  const buttonClicks = clamp(Math.round(randBetween(0, spend * 6)), 0, 300);
  const clicks = buttonClicks + Math.round(randBetween(0, 50));

  const delayed = Math.random() < 0.45;
  const conversions = delayed ? 0 : clamp(Math.round(randBetween(0, buttonClicks / 15)), 0, 20);
  const value = conversions > 0 ? conversions * randBetween(8, 20) : 0;

  return { spend, clicks, button_clicks: buttonClicks, conversions, value };
}

async function fetchCampaignMetricsForAccount({ advertiser_id }) {
  const useMock = (process.env.TIKTOK_MOCK || "true").toLowerCase() === "true";
  if (!useMock) {
    throw new Error("Real TikTok API not implemented yet. Set TIKTOK_MOCK=true for demo mode.");
  }

  const m = ensureMockAccount(advertiser_id);
  const campaigns = [];

  for (const [cid, c] of m.entries()) {
    const d = simulate30MinDelta();
    c.totals.spend += d.spend;
    c.totals.clicks += d.clicks;
    c.totals.button_clicks += d.button_clicks;
    c.totals.conversions += d.conversions;
    c.totals.value += d.value;
    c.totals.profit = c.totals.value - c.totals.spend;

    campaigns.push({
      tiktok_campaign_id: cid,
      name: c.name,
      spend: Number(c.totals.spend.toFixed(2)),
      clicks: Math.round(c.totals.clicks),
      button_clicks: Math.round(c.totals.button_clicks),
      conversions: Math.round(c.totals.conversions),
      value: Number(c.totals.value.toFixed(2)),
      profit: Number(c.totals.profit.toFixed(2)),
      raw_json: { mock: true }
    });
  }

  return { campaigns };
}

module.exports = { fetchCampaignMetricsForAccount };
