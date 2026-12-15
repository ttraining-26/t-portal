// Validation for a bank scenario, mirroring validateScenario() in the Edge Function (the server re-checks everything).
export const SCENARIO_DEPARTMENTS = ['Customer Care', 'Universal'];
export const SCENARIO_CHANNELS = [['customer_app', 'Customer app'], ['rider', 'Rider'], ['vendor_portal', 'Vendor portal'], ['godroid', 'GoDroid']];

export function validateScenario(input) {
  const channels = SCENARIO_CHANNELS.map(([value]) => value);
  if (!SCENARIO_DEPARTMENTS.includes(input?.dept)) throw new Error('Choose a valid department.');
  if (!channels.includes(input?.channel)) throw new Error('Choose a valid channel.');
  if (!['AR', 'EN'].includes(input?.lang)) throw new Error('Choose AR or EN.');
  const driver = String(input.driver || '').trim();
  const greeting = String(input.greeting || '').trim();
  if (!driver || !greeting || !Array.isArray(input.turns) || input.turns.length !== 4) {
    throw new Error('A scenario needs a topic, greeting, and exactly four turns.');
  }
  if (input.turns.some((turn) => !String(turn?.incoming || '').trim() || !String(turn?.target || '').trim())) {
    throw new Error('Each turn needs an incoming message and target reply.');
  }
  return {
    dept: input.dept, channel: input.channel, lang: input.lang, driver, partner: String(input.partner || '').trim(), greeting,
    turns: input.turns.map((turn) => ({ incoming: String(turn.incoming).trim(), target: String(turn.target).trim() })),
  };
}

export function geminiPrompt({ dept, channel, lang, driver }) {
  return `Create a realistic 4-turn live support chat for ${dept}, channel ${channel}, in ${lang === 'AR' ? 'Egyptian Arabic' : 'English'}, about ${driver || 'Order support inquiry'}. Return JSON only with keys dept, channel, lang, driver, partner, greeting, turns. turns must be an array of exactly four {incoming,target} objects.`;
}
