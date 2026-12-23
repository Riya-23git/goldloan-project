import React, { useState } from "react";
import Output from "../../Pages/Output";
import { CalendarClock, AlertCircle, BarChart3 } from "lucide-react";

// Added startDate and endDate to the props destructuring
const LoanRepaymentBars = ({ selectedBranchId, startDate, endDate }) => {
  const [selectedCard, setSelectedCard] = useState(0);

  const tabs = [
    { 
      label: "Upcoming EMIs", 
      icon: <CalendarClock size={18} />, 
      activeColor: "text-ink-800", 
      bgColor: "bg-ink-50",
      borderColor: "border-ink-200"
    },
    { 
      label: "Over Due", 
      icon: <AlertCircle size={18} />, 
      activeColor: "text-red-600", 
      bgColor: "bg-red-50",
      borderColor: "border-red-200"
    },
    { 
      label: "Repayment Trends", 
      icon: <BarChart3 size={18} />, 
      activeColor: "text-amber-600", 
      bgColor: "bg-amber-50",
      borderColor: "border-amber-200"
    },
  ];

  const handleSelect = (index) => {
    setSelectedCard(index);
  };

  return (
    <div className="w-full">
      {/* Header Section */}
      <div className="mb-6">
        <h3 className="text-lg font-bold text-slate-800">Repayment Insights</h3>
        <p className="text-xs text-slate-500">Select a metric to view detailed performance</p>
      </div>

      {/* Modern Tab Selector */}
      <div className="flex flex-wrap gap-3 mb-8 p-1 bg-slate-100/50 rounded-2xl w-fit">
        {tabs.map((tab, index) => (
          <button
            key={index}
            onClick={() => handleSelect(index)}
            className={`
              flex items-center gap-2 px-6 py-2.5 rounded-xl font-bold text-sm
              transition-all duration-300 ease-in-out whitespace-nowrap
              ${selectedCard === index
                ? `${tab.bgColor} ${tab.activeColor} shadow-sm border ${tab.borderColor} scale-105`
                : `text-slate-500 hover:text-slate-700 hover:bg-white`
              }
            `}
            type="button"
          >
            {tab.icon}
            {tab.label}
          </button>
        ))}
      </div>

      {/* Content Area */}
      <div className="relative min-h-[300px] animate-in fade-in slide-in-from-bottom-2 duration-500">
        {/* Passing the dates to the Output component. 
            If your API needs specific strings, you can use:
            startDate={startDate?.toISOString()} 
        */}
        <Output 
          selectedCard={selectedCard} 
          selectedBranchId={selectedBranchId} 
          startDate={startDate}
          endDate={endDate}
        />
      </div>
    </div>
  );
};

export default LoanRepaymentBars;