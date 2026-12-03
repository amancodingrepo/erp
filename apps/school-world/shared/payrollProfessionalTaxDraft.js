// Shape checks for a professional-tax draft. No statutory amounts or rates.
export function professionalTaxDraftIssues(rules) {
  const issues = [];
  if (!rules || typeof rules !== 'object') return issues;
  const ceiling = rules.annual_ceiling;
  if (ceiling != null && ceiling !== '' && !Number.isFinite(Number(ceiling))) {
    issues.push('The annual PT ceiling must be a number.');
  }
  if (Array.isArray(rules.special_months)) {
    rules.special_months.forEach((row, index) => {
      const label = 'Special month rule ' + (index + 1);
      if (!row || typeof row !== 'object') {
        issues.push(label + ' is incomplete.');
        return;
      }
      const month = Number(row.month);
      if (!Number.isInteger(month) || month < 1 || month > 12) issues.push(label + ' needs a month.');
      if (row.amount != null && row.amount !== '' && !Number.isFinite(Number(row.amount))) {
        issues.push(label + ' amount must be a number.');
      }
    });
  }
  return issues;
}
