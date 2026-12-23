normalizeRows = (result) => {
  if (Array.isArray(result)) return result;
  if (result && typeof result === "object") return [result];
  return [];
};

const calculatePaymentByType = ({
  paymentType,
  totalAmount,
  totalInterest,
  months,
}) => {
  let monthlyPayment = 0;
  let monthlyInterest = 0;
  let bulletAmount = 0;

  // console.log(paymentType, totalAmount, totalInterest, months);

  switch (paymentType) {
    /* ---------- EMI ---------- */
    case "E":
    case "EMI":
      if (months > 0) {
        monthlyPayment = +(totalAmount / months).toFixed(2);
        monthlyInterest = +(totalInterest / months).toFixed(2);
      }
      break;

    /* ---------- BPM ---------- */
    case "BPM":
      if (months > 0) {
        monthlyInterest = +(totalInterest / months).toFixed(2);
      }
      bulletAmount = totalAmount;
      break;

    /* ---------- BP ---------- */
    case "BP":
      bulletAmount = totalAmount;
      break;

    default:
      bulletAmount = totalAmount;
  }

  return {
    monthlyPayment,
    monthlyInterest,
    bulletAmount,
  };
};

module.exports = { normalizeRows, calculatePaymentByType };
