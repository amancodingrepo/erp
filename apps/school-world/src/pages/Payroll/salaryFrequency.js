// The API accepts a daily rate, not a monthly amount labelled as daily.
export function convertSalaryFrequency(values, frequency, days, anchor = null, context = '') {
  if (frequency === values.frequency) return {values, anchor, rounded: false};
  if (!['day', 'month'].includes(frequency) || !['day', 'month'].includes(values.frequency)) {
    return {error: 'Choose Day or Month.'};
  }
  const input = String(values.amount ?? '').trim();
  if (input === '' || Number(input) === 0) return {values: {...values, frequency}, anchor: null, rounded: false};
  if (!/^\d+(?:\.\d{1,2})?$/.test(input)) return {error: 'Enter a valid salary amount with up to two decimals before changing frequency.'};
  if (!Number.isInteger(days) || days <= 0) return {error: 'Wait for the current salary preview and saved salary-day basis before changing frequency.'};
  if (anchor?.frequency === frequency && anchor.converted === input && anchor.days === days && anchor.context === context) {
    return {values: {...values, frequency, amount: anchor.amount}, anchor: null, rounded: false};
  }
  const [whole, fraction = ''] = input.split('.');
  const minor = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
  const count = BigInt(days);
  const converted = frequency === 'day' ? (minor + count / 2n) / count : minor * count;
  if (converted < 1n) return {error: 'This monthly amount is too small for a positive daily rate with two decimals. Keep Month or enter a higher daily amount.'};
  const amount = `${converted / 100n}.${String(converted % 100n).padStart(2, '0')}`;
  return {
    values: {...values, frequency, amount},
    anchor: {frequency: values.frequency, amount: values.amount, converted: amount, days, context},
    rounded: frequency === 'day' && converted * count !== minor
  };
}
