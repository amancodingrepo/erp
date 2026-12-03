export const financialYearForDate = date => Number(date.slice(0, 4)) - (Number(date.slice(5, 7)) < 4 ? 1 : 0);

export function reportDateForYear(kind, year, currentDate, now, explicitDate = false) {
  if (explicitDate || kind === 'bonus' && financialYearForDate(currentDate) === year) return currentDate;
  return kind === 'bonus' && financialYearForDate(now) === year ? now : `${year + 1}-03-31`;
}

export const bonusRequiredDays = (report, values) => report?.schedule?.min_present_days ?? values.bonus_min_days ?? '—';
