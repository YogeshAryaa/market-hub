// Warm-up: a new sending account ramps up gradually instead of blasting its first campaign.
export function effectiveDailyLimit(integration, now = new Date()) {
  const cap = integration.dailyLimit || 200;
  if (!integration.warmupEnabled) return cap;
  const start = integration.warmupStartedAt || now;
  const days = Math.max(0, Math.floor((now - new Date(start)) / 864e5));
  return Math.min(cap, Math.round(20 * 1.4 ** days));
}
