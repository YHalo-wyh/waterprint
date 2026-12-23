import { REPORT_YEAR } from './reports/annual';
export { REPORT_YEAR };

// Restrict older shares without changing stored reports.
export const reportScope = {
  year: REPORT_YEAR,
  summary: { path: ['year'], equals: REPORT_YEAR },
};
