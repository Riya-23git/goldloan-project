// utils/loanStatus.js
export const LOAN_STATUS_CONFIG = {
  P: {
    label: "Pending",
    color: "bg-yellow-100 text-yellow-800",
  },
  A: {
    label: "Active",
    color: "bg-green-100 text-green-800",
  },
  C: {
    label: "Completed",
    color: "bg-gray-200 text-gray-700",
  },
  R: {
    label: "Rejected",
    color: "bg-gray-200 text-gray-700", // same as Completed
  },
  O: {
    label: "Overdue",
    color: "bg-gray-200 text-gray-700", // same as Completed
  },
};


