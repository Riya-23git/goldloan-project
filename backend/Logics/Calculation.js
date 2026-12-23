const db = require("../Config/DbConfig");

const getAppraisedValueByGoldIds = async (goldIds) => {
  if (goldIds.length === 0) return 0; // No gold IDs, return 0

  const placeholders = goldIds.map(() => "?").join(","); // Creates `?, ?, ?`
  const query = `
        SELECT SUM(g.weight * g.purity * g.gold_rate) AS appraised_value
        FROM gold g
        WHERE g.gold_id IN (${placeholders});
    `;

  const result = await db.query(query, goldIds);
  return result[0].appraised_value || 0;
};

const getLoanAmount = async (appraised_value, ltv = 75) => {
  return appraised_value * (ltv / 100);
};

const getInterest = async (
  loan_amount,
  interest_rate = 10,
  loan_tenure = 1
) => {
  // NOTE: previously `.toFixed;(2)` — this returned the toFixed *function*
  // instead of a value. Fixed to return a number.
  return Number(((loan_amount * interest_rate * loan_tenure) / 100).toFixed(2));
};

const getAppraiserFee = async (appraised_value, appraiser_charge = 1) => {
  return (appraised_value * appraiser_charge) / 100;
};

const getDocumentCharges = async (
    loan_amount,
  fixedCharges = 0,
  process_fees = 1
) => {
  return fixedCharges + loan_amount * process_fees;
};

const calculateEMI = (loanAmount, interestRate, loanTenure) => {
  const monthlyRate = interestRate / 12 / 100;
  const emi = (loanAmount * monthlyRate * Math.pow(1 + monthlyRate, loanTenure)) / 
              (Math.pow(1 + monthlyRate, loanTenure) - 1);
  return emi.toFixed(2);
};


module.exports = {
  getAppraisedValueByGoldIds,
  getLoanAmount,
  getInterest,
  getAppraiserFee,
  getDocumentCharges,
  calculateEMI
};
