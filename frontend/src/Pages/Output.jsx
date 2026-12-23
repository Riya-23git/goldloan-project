import React from 'react';
import Repayment from '../Components/Charts/Repayment';
import EmiDetails from '../Components/EmiDetails';
import OverDueDetails from '../Components/OverDueDetails';

// 1. Destructure startDate and endDate from props
const Output = ({ selectedCard, selectedBranchId, startDate, endDate }) => {
  return (
    <div className="w-full min-h-[400px] transition-all duration-500 ease-in-out">
      <div className="relative bg-white/50 backdrop-blur-sm rounded-2xl border border-slate-100 overflow-hidden">
        
        <div className="animate-in fade-in zoom-in-95 duration-300">
          
          {/* 2. Pass dates to EmiDetails */}
          {selectedCard === 0 && (
            <div className="p-1">
              <EmiDetails 
                selectedBranchId={selectedBranchId} 
                startDate={startDate} 
                endDate={endDate} 
              />
            </div>
          )}

          {/* 3. Pass dates to OverDueDetails */}
          {selectedCard === 1 && (
            <div className="p-1">
              <OverDueDetails 
                selectedBranchId={selectedBranchId} 
                startDate={startDate} 
                endDate={endDate} 
              />
            </div>
          )}

          {/* 4. Pass dates to Repayment (The Chart) */}
          {selectedCard === 2 && (
            <div className="p-1">
              <Repayment 
                selectedBranchId={selectedBranchId} 
                startDate={startDate} 
                endDate={endDate} 
              />
            </div>
          )}
          
        </div>

        {/* Loading Overlay */}
        {!selectedBranchId && selectedCard !== 2 && (
          <div className="absolute inset-0 flex items-center justify-center bg-white/60">
             <div className="flex flex-col items-center gap-2">
                <div className="w-8 h-8 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Loading Analytics...</p>
             </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default Output;