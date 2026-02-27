import React, { useState, useMemo } from 'react';
import { Transaction, TransactionSource } from '../types';
import { Search, X, CheckCircle, RotateCcw } from 'lucide-react';

interface Props {
  transactions: Transaction[];
  onRestore: (transaction: Transaction) => void;
}

export const EntryDoneTable: React.FC<Props> = ({ transactions, onRestore }) => {
  const [searchTerm, setSearchTerm] = useState('');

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

  if (!transactions || transactions.length === 0) return null;

  return (
    <div className="border rounded-lg shadow-sm bg-white overflow-hidden mt-8">
      <div className="px-4 py-3 bg-gray-50 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-2 font-semibold text-gray-700">
           <CheckCircle className="w-5 h-5 text-gray-500" />
           4. Entry Done / Manually Handled ({filteredTransactions.length})
        </div>

        <div className="relative w-full sm:w-64">
             <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
             <input 
                type="text" 
                placeholder="Search entries..." 
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-8 py-1.5 text-xs rounded-md border border-gray-300 bg-white text-gray-900 focus:border-indigo-400 focus:ring-0 focus:outline-none transition-all"
             />
             {searchTerm && (
                 <button 
                    onClick={() => setSearchTerm('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 hover:bg-gray-200 rounded-full text-gray-500"
                 >
                     <X className="w-3 h-3" />
                 </button>
             )}
        </div>
      </div>
      
      <div className="overflow-x-auto max-h-[400px] scrollbar-thin scrollbar-thumb-gray-200">
        <table className="w-full text-sm text-left">
            <thead className="text-xs text-gray-500 uppercase bg-gray-50 sticky top-0 z-10 shadow-sm">
              <tr>
                <th className="px-4 py-3 bg-gray-50 w-24">Source</th>
                <th className="px-4 py-3 bg-gray-50">Date</th>
                <th className="px-4 py-3 bg-gray-50 w-1/3">Description</th>
                <th className="px-4 py-3 bg-gray-50 text-right">Debit</th>
                <th className="px-4 py-3 bg-gray-50 text-right">Credit</th>
                <th className="px-4 py-3 bg-gray-50 w-20 text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredTransactions.map((t) => {
                const isBank = t.source === TransactionSource.BANK;
                return (
                  <tr key={t.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-4 py-3">
                        <span className={`text-[10px] font-bold px-2 py-1 rounded-full ${isBank ? 'bg-blue-100 text-blue-700' : 'bg-green-100 text-green-700'}`}>
                            {isBank ? 'BANK' : 'BOOK'}
                        </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap font-mono text-xs text-gray-500">{t.dateString}</td>
                    <td className="px-4 py-3 text-xs text-gray-500 line-through decoration-gray-400">{t.description}</td>
                    <td className="px-4 py-3 text-right text-gray-400">
                        {t.debit > 0 ? t.debit.toLocaleString('en-IN', { minimumFractionDigits: 2 }) : '-'}
                    </td>
                    <td className="px-4 py-3 text-right text-gray-400">
                        {t.credit > 0 ? t.credit.toLocaleString('en-IN', { minimumFractionDigits: 2 }) : '-'}
                    </td>
                    <td className="px-4 py-3 text-center">
                        <button 
                            onClick={() => onRestore(t)}
                            className="p-1.5 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-full transition-colors"
                            title="Undo / Restore to Unmatched"
                        >
                            <RotateCcw size={16} />
                        </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
        </table>
      </div>
    </div>
  );
};
