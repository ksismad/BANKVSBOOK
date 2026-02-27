import React, { useState, useMemo } from 'react';
import { DailySummary } from '../types';
import { CheckCircle2, Search, X } from 'lucide-react';

interface Props {
  data: DailySummary[];
}

export const DailySummaryTable: React.FC<Props> = ({ data }) => {
  const [searchTerm, setSearchTerm] = useState('');

  const filteredData = useMemo(() => {
    if (!searchTerm.trim()) return data;
    const term = searchTerm.toLowerCase().trim();
    return data.filter(row => 
       row.date.toLowerCase().includes(term) ||
       row.bankTotalDebit.toString().includes(term) ||
       row.bankTotalCredit.toString().includes(term) ||
       row.bookTotalDebit.toString().includes(term) ||
       row.bookTotalCredit.toString().includes(term)
    );
  }, [data, searchTerm]);

  return (
    <div className="border rounded-lg shadow-sm bg-white overflow-hidden">
      <div className="px-4 py-3 bg-gray-50 border-b flex justify-between items-center">
         <div className="text-xs font-medium text-gray-500 uppercase tracking-wider">
            Daily Breakdown ({filteredData.length})
         </div>
         <div className="relative w-48">
             <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400 pointer-events-none" />
             <input 
                type="text" 
                placeholder="Filter date or amount..." 
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-8 pr-7 py-1 text-xs rounded border border-gray-300 focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500"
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
        <table className="w-full text-sm text-left text-gray-500">
            <thead className="text-xs text-gray-700 uppercase bg-gray-50 sticky top-0 shadow-sm z-10">
            <tr>
                <th className="px-6 py-3">Date</th>
                <th className="px-6 py-3 text-right text-blue-700">Bank Debit (Out)</th>
                <th className="px-6 py-3 text-right text-green-700">Book Credit (Out)</th>
                <th className="px-6 py-3 text-center">Out Status</th>
                <th className="px-6 py-3 text-right text-blue-700">Bank Credit (In)</th>
                <th className="px-6 py-3 text-right text-green-700">Book Debit (In)</th>
                <th className="px-6 py-3 text-center">In Status</th>
                
                {/* New Columns */}
                <th className="px-6 py-3 text-right border-l bg-gray-100 text-gray-600">Bank Run. Bal</th>
                <th className="px-6 py-3 text-right bg-gray-100 text-gray-600">Book Run. Bal</th>
                <th className="px-6 py-3 text-right bg-gray-100 text-gray-600">Run. Diff</th>
            </tr>
            </thead>
            <tbody>
            {filteredData.length > 0 ? (
                filteredData.map((row) => {
                    const outDiff = Math.abs(row.bankTotalDebit - row.bookTotalCredit);
                    const inDiff = Math.abs(row.bankTotalCredit - row.bookTotalDebit);
                    const outMatch = outDiff < 1;
                    const inMatch = inDiff < 1;

                    return (
                    <tr key={row.date} className="bg-white border-b hover:bg-gray-50">
                        <td className="px-6 py-4 font-medium text-gray-900 whitespace-nowrap">{row.date}</td>
                        
                        <td className="px-6 py-4 text-right">{row.bankTotalDebit.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                        <td className="px-6 py-4 text-right">{row.bookTotalCredit.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                        <td className="px-6 py-4 text-center">
                        {outMatch ? <CheckCircle2 className="w-5 h-5 text-emerald-500 inline" /> : <span className="text-red-500 font-bold text-xs">Diff: {outDiff.toFixed(2)}</span>}
                        </td>

                        <td className="px-6 py-4 text-right">{row.bankTotalCredit.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                        <td className="px-6 py-4 text-right">{row.bookTotalDebit.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                        <td className="px-6 py-4 text-center">
                            {inMatch ? <CheckCircle2 className="w-5 h-5 text-emerald-500 inline" /> : <span className="text-red-500 font-bold text-xs">Diff: {inDiff.toFixed(2)}</span>}
                        </td>

                        {/* Running Balance Data */}
                        <td className="px-6 py-4 text-right border-l bg-gray-50/50 font-mono text-xs text-gray-600">
                            {row.bankRunningBalance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="px-6 py-4 text-right bg-gray-50/50 font-mono text-xs text-gray-600">
                            {row.bookRunningBalance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="px-6 py-4 text-right bg-gray-50/50 font-mono text-xs font-semibold">
                            <span className={Math.abs(row.runningDiff) > 1 ? 'text-red-600' : 'text-green-600'}>
                                {row.runningDiff.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </span>
                        </td>
                    </tr>
                    );
                })
            ) : (
                <tr>
                    <td colSpan={10} className="px-6 py-8 text-center text-gray-400">
                        No summaries found matching your filter.
                    </td>
                </tr>
            )}
            </tbody>
        </table>
      </div>
    </div>
  );
};