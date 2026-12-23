import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { annualTax, computePayslip, monthlyTds, monthsLeftInYear, fiscalYearStart, professionalTax } from "../engines/payrollEngine.js";
import { hashPassword, signJwt, totpAt, verifyJwt, verifyPassword, verifyTotp } from "../lib/crypto.js";
import { addDays, addMonths, daysInMonth, isRealDate, weekday } from "../lib/dates.js";
import { rateLimit } from "../middleware/security.js";
import { mask, toCsv } from "../lib/format.js";
import { textPdf } from "../lib/pdf.js";

describe("income tax, new regime", () => {
  it("is nil up to ₹12.75 lakh of salary", () => {
    assert.equal(annualTax(0), 0);
    assert.equal(annualTax(1275000), 0);
  });
  it("limits tax just over the rebate line to the income over it", () => assert.equal(annualTax(1285000), 10400));
  it("matches the slabs worked out by hand", () => {
    // 16,00,000 - 75,000 = 15,25,000: 20,000 + 40,000 + 48,750, plus 4% cess
    assert.equal(annualTax(1600000), Math.round(108750 * 1.04));
    // 42,00,000 - 75,000 = 41,25,000: 3,00,000 + 30% of 17,25,000
    assert.equal(annualTax(4200000), Math.round(817500 * 1.04));
  });
  it("adds 10% surcharge above ₹50 lakh, with relief at the edge", () => {
    const atLimit = annualTax(5075000);
    assert.ok(annualTax(5085000) - atLimit <= 10400);
    assert.equal(annualTax(7075000), Math.round((300000 + 0.3 * 4600000) * 1.1 * 1.04));
  });
  it("never goes down as salary goes up", () => {
    for (let s = 1000000, last = 0; s < 12000000; s += 5000) {
      const tax = annualTax(s);
      assert.ok(tax >= last, `at ${s}`);
      last = tax;
    }
  });
  it("collects the full year's tax over twelve months", () => {
    let paid = 0;
    let tax = 0;
    for (let left = 12; left > 0; left -= 1) {
      tax += monthlyTds({ paidSoFar: paid, taxSoFar: tax, thisMonth: 180000, expectedMonthly: 180000, monthsLeft: left });
      paid += 180000;
    }
    assert.ok(Math.abs(tax - annualTax(2160000)) <= 1);
  });
});

describe("professional tax", () => {
  it("takes ₹300 in February in Maharashtra and Karnataka", () => {
    for (const state of ["Maharashtra", "Karnataka"]) {
      assert.equal(professionalTax(state, 60000, 1, "Male"), 200);
      assert.equal(professionalTax(state, 60000, 2, "Male"), 300);
    }
  });
  it("exempts women earning up to ₹25,000 in Maharashtra", () => {
    assert.equal(professionalTax("Maharashtra", 25000, 5, "Female"), 0);
    assert.equal(professionalTax("Maharashtra", 25000, 5, "Male"), 200);
    assert.equal(professionalTax("Maharashtra", 25001, 5, "Female"), 200);
  });
  it("reaches ₹2,500 a year in Karnataka and nothing in Delhi", () => {
    const year = (state) => Array.from({ length: 12 }, (_, i) => professionalTax(state, 60000, i + 1, "Male")).reduce((a, b) => a + b);
    assert.equal(year("Karnataka"), 2500);
    assert.equal(year("Delhi"), 0);
  });
});

describe("payslip", () => {
  const base = { monthlyGross: 95000, daysInMonth: 30, state: "Telangana", month: 11, monthsLeft: 5 };
  it("adds up", () => {
    const p = computePayslip(base);
    assert.equal(p.gross, 95000);
    assert.equal(p.deductions[0].amount, 5700);
    assert.equal(p.deductions[1].amount, 200);
    assert.equal(p.net, p.gross - p.totalDeductions);
  });
  it("cuts pay for unpaid days", () => {
    const p = computePayslip({ ...base, unpaidDays: 3 });
    assert.ok(Math.abs(p.gross - 85500) <= 2);
    assert.ok(p.deductions[0].amount < 5700);
  });
  it("is never negative, even with no paid days", () => {
    const p = computePayslip({ ...base, unpaidDays: 30 });
    assert.deepEqual([p.gross, p.net], [0, 0]);
  });
  it("handles odd salaries without losing a rupee", () => {
    for (const monthlyGross of [1, 999, 15001, 33333, 70001, 350000]) assert.equal(computePayslip({ ...base, monthlyGross }).gross, monthlyGross);
  });
  it("knows the April to March year", () => {
    assert.deepEqual([4, 12, 1, 3].map(monthsLeftInYear), [12, 4, 3, 1]);
    assert.equal(fiscalYearStart("2026-03"), "2025-04");
    assert.equal(fiscalYearStart("2026-04"), "2026-04");
  });
});

describe("security helpers", () => {
  it("checks passwords and salts them", () => {
    const a = hashPassword("Correct horse 1");
    assert.notEqual(a, hashPassword("Correct horse 1"));
    assert.ok(verifyPassword("Correct horse 1", a));
    assert.ok(!verifyPassword("Correct horse 2", a));
  });
  it("rejects changed, expired and unsigned tokens", () => {
    const secret = "s".repeat(40);
    const token = signJwt({ sub: 1, exp: Date.now() / 1000 + 60 }, secret);
    assert.equal(verifyJwt(token, secret).sub, 1);
    assert.equal(verifyJwt(token, "t".repeat(40)), null);
    assert.equal(verifyJwt(signJwt({ sub: 1, exp: 1 }, secret), secret), null);
    const [, body, sig] = token.split(".");
    const none = Buffer.from('{"alg":"none"}').toString("base64url");
    assert.equal(verifyJwt(`${none}.${body}.${sig}`, secret), null);
    assert.equal(verifyJwt(undefined, secret), null);
  });
  it("matches the published TOTP test values", () => {
    const secret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"; // RFC 6238, "12345678901234567890"
    assert.equal(totpAt(secret, 1), "287082");
    assert.equal(totpAt(secret, Math.floor(1111111109 / 30)), "081804");
    const step = verifyTotp(secret, "287082", null, 45000);
    assert.equal(step, 1);
    assert.equal(verifyTotp(secret, "287082", step, 45000), null, "a code works once");
  });
  it("slows down repeated attempts from one address", () => {
    const limit = rateLimit({ windowMs: 60000, max: 2 });
    const results = [];
    const hit = (ip) => limit({ ip }, { setHeader() {} }, (err) => results.push(err?.status || 200));
    ["a", "a", "a", "b"].forEach(hit);
    assert.deepEqual(results, [200, 200, 429, 200]);
  });
  it("masks numbers and defuses spreadsheet formulas", () => {
    assert.equal(mask("123456784321"), "XXXX-XXXX-4321");
    assert.equal(mask("123"), "XXXX");
    assert.equal(mask(null), null);
    assert.match(toCsv(["a"], [["=1+1"], ["@x"], ['say "hi"']]), /"'=1\+1"\r\n"'@x"\r\n"say ""hi"""/);
  });
});

describe("dates", () => {
  it("handles month ends, leap years and Sundays", () => {
    assert.equal(daysInMonth("2028-02"), 29);
    assert.equal(addMonths("2026-01", -1), "2025-12");
    assert.equal(addDays("2026-12-31", 1), "2027-01-01");
    assert.equal(weekday("2026-12-20"), 0);
    assert.ok(!isRealDate("2026-02-30"));
  });
  it("writes a readable PDF", () => assert.match(textPdf("A (b)", ["x"]).toString("latin1"), /^%PDF-1\.4[\s\S]*%%EOF\n$/));
});
