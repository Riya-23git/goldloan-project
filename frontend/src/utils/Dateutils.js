export function formatDateToYMD(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0'); // add leading zero
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
  
export const formatGenericDate = (dateInput) => {
    try {
      const date = new Date(dateInput);
      if (isNaN(date)) throw new Error("Invalid Date");
  
      const options = { day: "2-digit", month: "short", year: "numeric" };
      // e.g. "20 Oct 2025"
      return new Intl.DateTimeFormat("en-GB", options).format(date);
    } catch (error) {
      return "Invalid Date";
    }
  };
  

//yyyy-mm-dd i/p
export const compareDates = (date1, date2) => {
  const d1 = new Date(date1);
  const d2 = new Date(date2);

  if (isNaN(d1) || isNaN(d2)) return "Invalid date format";

  if (d1.getTime() > d2.getTime()) return "after";
  if (d1.getTime() < d2.getTime()) return "before";
  return "equal";
};
