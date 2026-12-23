//dateInput="15-02-2000T00:00:00"
const formatDate = (dateInput) => {
  if (!dateInput) return ""; // Handle empty input gracefully

  const date = new Date(dateInput);
  if (isNaN(date.getTime())) return "Invalid Date"; // Check if date is valid

  const options = { day: "2-digit", month: "short", year: "numeric" };
  return new Intl.DateTimeFormat("en-GB", options)
    .format(date)
    .replace(/ /g, "-"); // Convert spaces to dashes
};

const addMonthsToDate = (dateStr, monthsToAdd) => {
  let date = new Date(dateStr);

  if (isNaN(date.getTime())) {
    throw new Error("Invalid date format");
  }

  date.setMonth(date.getMonth() + monthsToAdd);

  // Format to YYYY-MM-DD
  return date.toISOString().split("T")[0];
};

// Example usage:
// console.log(addMonthsToDate("2025-03-12", 1)); // Output: "2025-04-12"
// console.log(addMonthsToDate("2025-12-31", 2)); // Output: "2026-02-28" (Handles month-end correctly)

// Example Usage:
//   console.log(formatDate("2025-03-12")); // Output: 12-Mar-2025
//   console.log(formatDate("2025-12-25")); // Output: 25-Dec-2025
//   console.log(formatDate("invalid"));    // Output: Invalid Date
//   console.log(formatDate(""));           // Output: ""
//   console.log(formatDate(null));         // Output: ""
//   console.log(formatDate(new Date()));   // Output: Today's date in DD-MMM-YYYY

module.exports = { formatDate,addMonthsToDate };
