const addMonths = (dateString, months) => {
    const date = new Date(dateString); // Convert string to Date object
    date.setMonth(date.getMonth() + months); // Add months
    return date.toISOString().split("T")[0]; // Format as YYYY-MM-DD
};

module.exports={addMonths}