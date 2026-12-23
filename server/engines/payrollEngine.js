// Monthly pay for one employee. Pure functions: no database, no clock.
// Covers fixed pay, unpaid days, EPF, professional tax and income tax (new regime).
// ESI, labour welfare fund, the old tax regime, arrears and variable pay arrive with
// the full payroll module in Phase 4.

const round = Math.round;

// ── Income tax, new regime. The same slabs apply to FY 2025-26 and FY 2026-27. ──
const SLABS = [[400000, 0], [800000, 0.05], [1200000, 0.1], [1600000, 0.15], [2000000, 0.2], [2400000, 0.25], [Infinity, 0.3]];
export const STANDARD_DEDUCTION = 75000;
const REBATE_LIMIT = 1200000; // section 87A: no tax up to this taxable income
const SURCHARGE = [[5000000, 0], [10000000, 0.1], [20000000, 0.15], [Infinity, 0.25]];

function slabTax(income) {
  let tax = 0;
  let from = 0;
  for (const [to, rate] of SLABS) {
    if (income > from) tax += (Math.min(income, to) - from) * rate;
    from = to;
  }
  return tax;
}

function taxWithSurcharge(income) {
  const base = slabTax(income);
  const band = SURCHARGE.findIndex(([to]) => income <= to);
  const rate = SURCHARGE[band][1];
  if (!rate) return base;
  // Marginal relief: crossing a surcharge limit can't cost more than the income above it.
  const limit = SURCHARGE[band - 1][0];
  const atLimit = slabTax(limit) * (1 + SURCHARGE[band - 1][1]);
  return Math.min(base * (1 + rate), atLimit + (income - limit));
}

// Yearly income tax on gross salary, including 4% health and education cess.
export function annualTax(grossSalary) {
  const taxable = Math.max(0, grossSalary - STANDARD_DEDUCTION);
  if (taxable <= REBATE_LIMIT) return 0;
  // 87A marginal relief: just over the limit, tax can't exceed the income over the limit.
  const tax = Math.min(taxWithSurcharge(taxable), taxable - REBATE_LIMIT);
  return round(tax * 1.04);
}

// Spreads what is left of the year's tax over the months left, so each payslip
// corrects for raises and unpaid days in earlier months.
export function monthlyTds({ paidSoFar = 0, taxSoFar = 0, thisMonth, expectedMonthly, monthsLeft }) {
  const yearIncome = paidSoFar + thisMonth + expectedMonthly * (monthsLeft - 1);
  return Math.max(0, round((annualTax(yearIncome) - taxSoFar) / monthsLeft));
}

// ── Professional tax: a state tax on monthly salary. ──
// `month` is 1-12. Some states collect a little extra in one month to reach the ₹2,500 yearly cap.
export function professionalTax(state, gross, month, gender) {
  switch (state) {
    case "Karnataka": return gross < 25000 ? 0 : month === 2 ? 300 : 200;
    case "Maharashtra": {
      if (gender === "Female" && gross <= 25000) return 0;
      if (gross <= 7500) return 0;
      if (gross <= 10000) return 175;
      return month === 2 ? 300 : 200;
    }
    case "Telangana": return gross <= 15000 ? 0 : gross <= 20000 ? 150 : 200;
    case "Tamil Nadu": { // charged on half-yearly income, spread monthly here
      const halfYear = gross * 6;
      if (halfYear <= 75000) return 0; // lower bands are handled in Phase 4; no one on this payroll is in them
      return month === 3 ? 212 : 208;
    }
    case "West Bengal": return gross <= 10000 ? 0 : gross <= 15000 ? 110 : gross <= 25000 ? 130 : gross <= 40000 ? 150 : 200;
    default: return 0; // Delhi and several other states don't charge it
  }
}

// ── Payslip ──
export function salaryParts(monthlyGross) {
  const basic = round(monthlyGross * 0.5);
  const hra = round(monthlyGross * 0.25);
  const conveyance = round(monthlyGross * 0.05);
  const medical = Math.min(1500, monthlyGross - basic - hra - conveyance);
  return { basic, hra, conveyance, medical, special: monthlyGross - basic - hra - conveyance - medical };
}

const LABELS = { basic: "Basic pay", hra: "House rent allowance", conveyance: "Conveyance allowance", medical: "Medical allowance", special: "Special allowance" };

/**
 * @param {{ monthlyGross: number, daysInMonth: number, unpaidDays?: number, state: string, gender?: string, month: number,
 *   paidSoFar?: number, taxSoFar?: number, monthsLeft: number }} input  Totals so far are for the current April-March year.
 */
export function computePayslip({ monthlyGross, daysInMonth, unpaidDays = 0, state, gender, month, paidSoFar, taxSoFar, monthsLeft }) {
  const paidShare = Math.max(0, daysInMonth - unpaidDays) / daysInMonth;
  const parts = salaryParts(monthlyGross);
  const earnings = Object.entries(parts).map(([code, full]) => ({ code, label: LABELS[code], full, amount: round(full * paidShare) }));
  const gross = earnings.reduce((sum, e) => sum + e.amount, 0);
  const basic = earnings[0].amount;

  const epf = round(basic * 0.12);
  const pt = gross ? professionalTax(state, gross, month, gender) : 0;
  const tds = Math.min(monthlyTds({ paidSoFar, taxSoFar, thisMonth: gross, expectedMonthly: monthlyGross, monthsLeft }), gross - epf - pt);
  const deductions = [
    { code: "epf", label: "Provident fund (12% of basic)", amount: epf },
    { code: "pt", label: "Professional tax", amount: pt },
    { code: "tds", label: "Income tax (TDS)", amount: tds },
  ];
  const total = epf + pt + tds;
  // Paid by the company on top of salary. 8.33% of up to ₹15,000 goes to the pension scheme.
  const pension = round(Math.min(basic, 15000) * 0.0833);
  const employer = [
    { code: "epf_employer", label: "Company provident fund", amount: epf - Math.min(pension, epf) },
    { code: "eps", label: "Company pension (EPS)", amount: Math.min(pension, epf) },
    { code: "gratuity", label: "Gratuity set aside", amount: round(basic * 0.0481) },
  ];
  return { earnings, deductions, employer, gross, totalDeductions: total, net: gross - total };
}

// April is the first month of the Indian tax year.
export const monthsLeftInYear = (month) => 12 - ((month + 8) % 12);
export const fiscalYearStart = (ym) => `${+ym.slice(5, 7) >= 4 ? ym.slice(0, 4) : +ym.slice(0, 4) - 1}-04`;
