const DateTimeConvert = (str)=>{
    const date = new Date(str);
  
  const istOffset = 5.5 * 60; 
  const localDate = new Date(date.getTime() + istOffset * 60 * 1000);
  
  const day = localDate.getUTCDate();
  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const month = monthNames[localDate.getUTCMonth()];
  const year = localDate.getUTCFullYear();
  
  let hours = localDate.getUTCHours();
  const minutes = localDate.getUTCMinutes().toString().padStart(2, "0");
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12; 
  
  const formattedDate = `${day}-${month}-${year} ${hours}:${minutes} ${ampm}`;
  return formattedDate;
  }


  function formatDate(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    const seconds = String(date.getSeconds()).padStart(2, '0');
  
    return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
  }

  module.exports={
    DateTimeConvert,
    formatDate
}