import React, { useState, useMemo } from 'react';
import { Transaction } from '../types';
import { Search, X, Archive, Lightbulb, CheckSquare } from 'lucide-react';
import { format } from 'date-fns';

interface Props {
  transactions: Transaction[];
  title: string;
  colorTheme: 'red' | 'gray';
  onSelect?: (transaction: Transaction) => void;
  selectedId?: string | null;
  onDelete?: (transaction: Transaction) => void;
  suggestedIds?: Set<string>; // IDs of transactions that are potential matches
}

export const TransactionTable: React.FC<Props> = ({ 
  transactions, 
  title, 
  colorTheme,
  onSelect,
  selectedId,
  onDelete,
  suggestedIds
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  
  const headerClass = colorTheme === 'red' ? 'bg-red-50 text-red-700' : 'bg-gray-100 text-gray-700';
  const inputClass = colorTheme === 'red' 
    ? 'bg-white border-red-100 focus:border-red-300 text-red-900 placeholder:text-red-300' 
    : 'bg-white border-gray-200 focus:border-gray-400 text-gray-900 placeholder:text-gray-400';

  const filteredTransactions = useMemo(() => {
    if (!searchTerm.trim()) return transactions;
    const term = searchTerm.toLowerCase().trim();
    return transactions.filter(t => 
        (t.description && t.description.toLowerCase().includes(term)) ||
        (t.dateString && t.dateString.toLowerCase().includes(term)) ||
        (t.debit > 0 && t.debit.toString().includes(term)) ||
        (t.credit > 0 && t.credit.toString().includes(term))
    );
  }, [transactions, searchTerm]);

  // Calculate Totals based on filtered transactions
  const totalDebit = filteredTransactions.reduce((sum, t) => sum + (t.debit || 0), 0);
  const totalCredit = filteredTransactions.reduce((sum, t) => sum + (t.credit || 0), 0);

  const handleDelete = (e: React.MouseEvent, t: Transaction) => {
    e.stopPropagation();
    // Action is now "Entry Done"
    onDelete && onDelete(t);
  };

  if (!transactions || transactions.length === 0) {
    return (
        <div className="p-6 border rounded-xl bg-gray-50 border-dashed border-gray-200 text-center h-full flex flex-col items-center justify-center">
            <p className="text-gray-500 italic">No unmatched entries found for: <br/><span className="font-semibold">{title}</span></p>
        </div>
    )
  }

  return (
    <div className="border rounded-xl shadow-sm bg-white overflow-hidden flex flex-col h-full">
      <div className={`px-4 py-3 border-b ${headerClass} flex flex-col gap-3 flex-none`}>
        <div className="flex justify-between items-center font-semibold">
           <span className="truncate pr-2">{title}</span>
           <span className="text-xs px-2 py-1 bg-white/50 rounded-full whitespace-nowrap">
             {filteredTransactions.length} / {transactions.length}
           </span>
        </div>
        <div className="relative">
             <Search className={`absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 opacity-50 pointer-events-none`} />
             <input 
                type="text" 
                placeholder="Search description or amount..." 
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className={`w-full pl-9 pr-8 py-1.5 text-xs rounded-md border focus:ring-0 focus:outline-none transition-all ${inputClass}`}
             />
             {searchTerm && (
                 <button 
                    onClick={() => setSearchTerm('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 hover:bg-black/5 rounded-full"
                 >
                     <X className="w-3 h-3 opacity-50" />
                 </button>
             )}
        </div>
      </div>
      
      <div className="overflow-auto scrollbar-thin scrollbar-thumb-gray-200 flex-1 relative bg-white">
        {filteredTransactions.length === 0 ? (
           <div className="flex flex-col items-center justify-center h-full text-gray-400 text-sm p-4">
              <Search className="w-8 h-8 mb-2 opacity-20" />
              <p>No results found for "{searchTerm}"</p>
           </div>
        ) : (
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-gray-500 uppercase bg-gray-50 sticky top-0 z-10 shadow-sm">
              <tr>
                <th className="px-4 py-3 bg-gray-50">Date</th>
                <th className="px-4 py-3 bg-gray-50 w-1/2">Description</th>
                <th className="px-4 py-3 bg-gray-50 text-right">Debit</th>
                <th className="px-4 py-3 bg-gray-50 text-right">Credit</th>
                <th className="px-2 py-3 bg-gray-50 w-8"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredTransactions.map((t) => {
                const isSelected = selectedId === t.id;
                const isSuggested = suggestedIds?.has(t.id);
                
                return (
                  <tr 
                    key={t.id} 
                    onClick={() => onSelect && onSelect(t)}
                    className={`
                      transition-all cursor-pointer border-l-4
                      ${isSelected 
                        ? 'bg-indigo-50 border-l-indigo-600 ring-1 ring-inset ring-indigo-500' 
                        : isSuggested
                            ? 'bg-amber-50 border-l-amber-500 hover:bg-amber-100'
                            : 'border-l-transparent hover:bg-gray-50'
                      }
                    `}
                  >
                    <td className="px-4 py-3 whitespace-nowrap font-mono text-xs text-gray-600">
                        {t.dateString}
                        {isSuggested && !isSelected && (
                            <div className="flex items-center gap-1 text-[10px] text-amber-600 font-bold mt-1">
                                <Lightbulb size={10} /> Pot. Match
                            </div>
                        )}
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-800 break-words whitespace-normal leading-relaxed">
                        {t.description || <span className="text-gray-400 italic">No description</span>}
                    </td>
                    <td className="px-4 py-3 text-right font-medium text-gray-700">
                        {t.debit > 0 ? t.debit.toLocaleString('en-IN', { minimumFractionDigits: 2 }) : '-'}
                    </td>
                    <td className="px-4 py-3 text-right font-medium text-gray-700">
                        {t.credit > 0 ? t.credit.toLocaleString('en-IN', { minimumFractionDigits: 2 }) : '-'}
                    </td>
                    <td className="px-2 py-3 text-center relative z-20">
                        <button 
                            onClick={(e) => handleDelete(e, t)}
                            className="p-1.5 text-gray-300 hover:text-green-600 hover:bg-green-50 rounded-full transition-colors relative z-30"
                            title="Mark as Entry Done"
                        >
                            <CheckSquare size={16} />
                        </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Footer with Totals */}
      <div className="bg-gray-50 border-t px-4 py-3 text-sm font-semibold text-gray-900 grid grid-cols-[1fr_auto_auto_auto] gap-4 flex-none items-center">
        <div className="text-right pr-4 text-gray-500">{searchTerm ? 'Filtered Total:' : 'Total Unmatched:'}</div>
        <div className="text-right w-24 text-red-600">{totalDebit > 0 ? totalDebit.toLocaleString('en-IN', { minimumFractionDigits: 2 }) : '-'}</div>
        <div className="text-right w-24 text-green-600">{totalCredit > 0 ? totalCredit.toLocaleString('en-IN', { minimumFractionDigits: 2 }) : '-'}</div>
        <div className="w-8"></div>
      </div>
    </div>
  );
};