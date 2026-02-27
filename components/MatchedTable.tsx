import React, { useState, useMemo } from 'react';
import { MatchResult } from '../types';
import { ArrowLeftRight, Check, Search, X, Sparkles, HelpCircle } from 'lucide-react';

interface Props {
  matches: MatchResult[];
}

export const MatchedTable: React.FC<Props> = ({ matches }) => {
  const [searchTerm, setSearchTerm] = useState('');

  const filteredMatches = useMemo(() => {
    if (!searchTerm.trim()) return matches;
    
    // Split by comma to support multiple search criteria (AND logic)
    // Example: "Amazon, 1500" will find entries containing BOTH Amazon AND 1500
    const terms = searchTerm.toLowerCase()
      .split(',')
      .map(t => t.trim())
      .filter(t => t.length > 0);

    if (terms.length === 0) return matches;
    
    return matches.filter(m => {
        // Construct a comprehensive search string for the row
        const bankPart = `${m.bankEntry.description} ${m.bankEntry.dateString} ${m.bankEntry.debit || ''} ${m.bankEntry.credit || ''}`;
        const bookPart = `${m.bookEntry.description} ${m.bookEntry.accountName || ''} ${m.bookEntry.narration || ''} ${m.bookEntry.dateString} ${m.bookEntry.debit || ''} ${m.bookEntry.credit || ''}`;
        const metaPart = `${m.matchType} ${m.aiReasoning || ''}`;
        
        const rowText = `${bankPart} ${bookPart} ${metaPart}`.toLowerCase();

        // Check if ALL of the terms exist in the row text (AND condition)
        return terms.every(term => rowText.includes(term));
    });
  }, [matches, searchTerm]);

  if (matches.length === 0) return null;

  return (
    <div className="border rounded-lg shadow-sm bg-white overflow-hidden">
      <div className="px-4 py-3 border-b bg-emerald-50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-2 font-semibold text-emerald-800">
           <Check className="w-5 h-5" />
           Reconciled Entries ({filteredMatches.length})
        </div>

        <div className="relative w-full sm:w-80">
             <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-600/50 pointer-events-none" />
             <input 
                type="text" 
                placeholder="Search... (e.g. Amazon, 500)" 
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-8 py-1.5 text-xs rounded-md border border-emerald-200 bg-white text-emerald-900 placeholder:text-emerald-400 focus:border-emerald-400 focus:ring-0 focus:outline-none transition-all"
             />
             {searchTerm && (
                 <button 
                    onClick={() => setSearchTerm('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 hover:bg-emerald-100 rounded-full text-emerald-600"
                 >
                     <X className="w-3 h-3" />
                 </button>
             )}
        </div>
      </div>
      
      <div className="overflow-x-auto max-h-[500px] scrollbar-thin scrollbar-thumb-gray-200">
        {filteredMatches.length === 0 ? (
            <div className="p-8 text-center text-gray-400 text-sm">
                No reconciled entries found matching "{searchTerm}"
            </div>
        ) : (
            <table className="w-full text-sm text-left">
            <thead className="text-xs text-gray-500 uppercase bg-gray-50 sticky top-0 z-10">
                <tr>
                <th colSpan={3} className="px-4 py-2 text-center border-b border-r bg-blue-50 text-blue-800">Bank Statement</th>
                <th className="px-2 py-2 w-8 bg-gray-100"></th>
                <th colSpan={3} className="px-4 py-2 text-center border-b bg-green-50 text-green-800">Book Ledger</th>
                </tr>
                <tr>
                <th className="px-4 py-2 border-r">Date</th>
                <th className="px-4 py-2 border-r w-1/3">Description</th>
                <th className="px-4 py-2 text-right border-r">Amount</th>
                
                <th className="bg-gray-100"></th>

                <th className="px-4 py-2 border-r">Date</th>
                <th className="px-4 py-2 border-r w-1/3">Narration/Account</th>
                <th className="px-4 py-2 text-right">Amount</th>
                </tr>
            </thead>
            <tbody>
                {filteredMatches.map((m, idx) => {
                const bankAmt = m.bankEntry.debit || m.bankEntry.credit;
                const bookAmt = m.bookEntry.debit || m.bookEntry.credit;
                const isAi = m.matchType === 'AI Match';
                
                return (
                    <tr key={`${m.bankEntry.id}-${m.bookEntry.id}`} className={`border-b hover:bg-emerald-50/30 ${isAi ? 'bg-purple-50/20' : ''}`}>
                    <td className="px-4 py-3 border-r text-gray-600 font-mono text-xs">{m.bankEntry.dateString}</td>
                    <td className="px-4 py-3 border-r text-gray-800 text-xs">
                        {m.bankEntry.description}
                    </td>
                    <td className="px-4 py-3 border-r text-right font-semibold text-gray-700">
                        {bankAmt.toLocaleString('en-IN', { minimumFractionDigits: 2 })} 
                        <span className="text-[10px] ml-1 text-gray-400">{m.bankEntry.debit ? 'DR' : 'CR'}</span>
                    </td>

                    <td className="bg-gray-50 border-r border-l flex flex-col items-center justify-center h-full py-3 gap-1 relative group">
                         {isAi ? (
                             <>
                                <Sparkles className="w-4 h-4 text-purple-600 fill-purple-100" />
                                <div className="absolute hidden group-hover:block z-50 w-64 p-3 bg-gray-900 text-white text-xs rounded-lg -left-28 top-8 shadow-xl">
                                    <p className="font-bold mb-1 text-purple-300">AI Reasoning:</p>
                                    {m.aiReasoning || "Matched via semantic analysis."}
                                </div>
                             </>
                         ) : (
                             <ArrowLeftRight className="w-4 h-4 text-gray-300" />
                         )}
                    </td>

                    <td className="px-4 py-3 border-r text-gray-600 font-mono text-xs">{m.bookEntry.dateString}</td>
                    <td className="px-4 py-3 border-r text-gray-800 text-xs">
                        <div className="flex flex-col">
                            <span>{m.bookEntry.accountName}</span>
                            {m.bookEntry.narration && (
                                <span className="text-[10px] text-gray-500 italic mt-0.5">{m.bookEntry.narration}</span>
                            )}
                        </div>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-gray-700">
                        {bookAmt.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        <span className="text-[10px] ml-1 text-gray-400">{m.bookEntry.debit ? 'DR' : 'CR'}</span>
                    </td>
                    </tr>
                );
                })}
            </tbody>
            </table>
        )}
      </div>
    </div>
  );
};