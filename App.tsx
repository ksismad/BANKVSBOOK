import React, { useState, useMemo } from 'react';
import { FileUpload } from './components/FileUpload';
import { DailySummaryTable } from './components/DailySummaryTable';
import { TransactionTable } from './components/TransactionTable';
import { MatchedTable } from './components/MatchedTable';
import { EntryDoneTable } from './components/EntryDoneTable';
import { ResizableSplitView } from './components/ResizableSplitView';
import { parseBankCSV, parseBookCSV } from './utils/parser';
import { generateReconciliationReport, recalculateRunningBalances } from './utils/reconciliation';
import { findMatchesWithAI } from './utils/ai';
import { ReconciliationReport, Transaction, MatchResult, TransactionSource } from './types';
import { LayoutDashboard, FileText, PieChart, RefreshCw, Maximize2, X, Sparkles, Loader2, Link2, AlertTriangle, Calendar, Settings2 } from 'lucide-react';
import { format } from 'date-fns';

const App: React.FC = () => {
  const [bankFiles, setBankFiles] = useState<File[]>([]);
  const [bookFile, setBookFile] = useState<File | null>(null);
  const [report, setReport] = useState<ReconciliationReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showComparison, setShowComparison] = useState(false);
  
  // New State for File Edit Modal
  const [showFileConfig, setShowFileConfig] = useState(false);
  
  // Filter State
  const [filterDate, setFilterDate] = useState<string>('');

  // Manual Matching State
  const [selectedBankTx, setSelectedBankTx] = useState<Transaction | null>(null);
  const [selectedBookTx, setSelectedBookTx] = useState<Transaction | null>(null);

  const handleBankUpload = (files: File[]) => setBankFiles(files);
  const handleBookUpload = (files: File[]) => setBookFile(files[0] || null);

  const processFiles = async () => {
    if (bankFiles.length === 0 || !bookFile) return;
    setLoading(true);
    setError(null);
    // Hide current report to show loading state effectively
    setReport(null);
    // Reset selection
    setSelectedBankTx(null);
    setSelectedBookTx(null);
    setFilterDate('');
    setShowFileConfig(false); // Close modal if open

    try {
      // 1. Process Bank Files (Multiple)
      let allBankTxns: Transaction[] = [];
      
      for (const file of bankFiles) {
        const text = await file.text();
        try {
            const txns = parseBankCSV(text);
            allBankTxns = [...allBankTxns, ...txns];
        } catch (e: any) {
            throw new Error(`Error parsing bank file "${file.name}": ${e.message}`);
        }
      }

      // Re-index IDs to prevent collisions from multiple files and sort by date
      allBankTxns = allBankTxns
          .sort((a, b) => a.date.getTime() - b.date.getTime())
          .map((t, idx) => ({ ...t, id: `BANK-MERGED-${idx}` }));

      // 2. Process Book File (Single)
      const bookText = await bookFile.text();
      const bookTxns = parseBookCSV(bookText);

      console.log(`Parsed ${allBankTxns.length} Bank items from ${bankFiles.length} files`);
      console.log(`Parsed ${bookTxns.length} Book items`);

      const result = generateReconciliationReport(allBankTxns, bookTxns);
      setReport(result);
    } catch (err: any) {
      setError(err.message || "An unexpected error occurred during processing.");
    } finally {
      setLoading(false);
    }
  };

  const runAiReconciliation = async () => {
    if (!report) return;
    setAiLoading(true);
    setError(null);

    try {
      const aiMatches = await findMatchesWithAI(report.unmatchedBank, report.unmatchedBook);
      
      if (aiMatches.length === 0) {
        alert("AI found no additional matches.");
      } else {
        // Update report state
        const newMatches = [...report.matches, ...aiMatches];
        const matchedBankIds = new Set(aiMatches.map(m => m.bankEntry.id));
        const matchedBookIds = new Set(aiMatches.map(m => m.bookEntry.id));

        const newUnmatchedBank = report.unmatchedBank.filter(t => !matchedBankIds.has(t.id));
        const newUnmatchedBook = report.unmatchedBook.filter(t => !matchedBookIds.has(t.id));

        setReport({
          ...report,
          matches: newMatches,
          unmatchedBank: newUnmatchedBank,
          unmatchedBook: newUnmatchedBook,
          entriesDone: report.entriesDone
        });
        
        alert(`AI successfully matched ${aiMatches.length} pairs! Check the Reconciled table.`);
      }

    } catch (err: any) {
      console.error(err);
      setError("AI Reconciliation Error: " + (err.message || "Unknown error"));
    } finally {
      setAiLoading(false);
    }
  };

  const handleManualMatch = () => {
    if (!selectedBankTx || !selectedBookTx || !report) return;

    // Verify Amounts match logic
    const bankAmt = selectedBankTx.debit + selectedBankTx.credit;
    const bookAmt = selectedBookTx.debit + selectedBookTx.credit;

    if (Math.abs(bankAmt - bookAmt) > 0.01) {
        alert("Cannot match: Amounts must be equal.");
        return;
    }

    const newMatch: MatchResult = {
        bankEntry: selectedBankTx,
        bookEntry: selectedBookTx,
        score: 100,
        matchType: 'Manual',
        aiReasoning: 'Manually linked by user'
    };

    const newMatches = [...report.matches, newMatch];
    const newUnmatchedBank = report.unmatchedBank.filter(t => t.id !== selectedBankTx.id);
    const newUnmatchedBook = report.unmatchedBook.filter(t => t.id !== selectedBookTx.id);

    setReport({
        ...report,
        matches: newMatches,
        unmatchedBank: newUnmatchedBank,
        unmatchedBook: newUnmatchedBook
    });

    setSelectedBankTx(null);
    setSelectedBookTx(null);
  };

  const handleEntryDone = (tx: Transaction) => {
    if (!report) return;

    // 1. Clear selection if the item was selected
    if (selectedBankTx?.id === tx.id) setSelectedBankTx(null);
    if (selectedBookTx?.id === tx.id) setSelectedBookTx(null);

    setReport(prevReport => {
      if (!prevReport) return null;

      const isBank = tx.source === TransactionSource.BANK;
      let newUnmatchedBank = [...prevReport.unmatchedBank];
      let newUnmatchedBook = [...prevReport.unmatchedBook];
      let newDailySummaries = [...prevReport.dailySummaries];
      let newEntriesDone = [...prevReport.entriesDone, tx];

      // 2. Remove from unmatched list
      if (isBank) {
        newUnmatchedBank = newUnmatchedBank.filter(t => t.id !== tx.id);
      } else {
        newUnmatchedBook = newUnmatchedBook.filter(t => t.id !== tx.id);
      }

      // 3. Update Daily Summary for that date to keep totals accurate
      // "Entry Done" implies we dealt with it, so we remove it from the mismatch calculation.
      const summaryIndex = newDailySummaries.findIndex(s => s.date === tx.dateString);
      if (summaryIndex !== -1) {
        const summary = { ...newDailySummaries[summaryIndex] };
        
        const debitAmt = tx.debit || 0;
        const creditAmt = tx.credit || 0;

        if (isBank) {
          summary.bankTotalDebit = Math.max(0, summary.bankTotalDebit - debitAmt);
          summary.bankTotalCredit = Math.max(0, summary.bankTotalCredit - creditAmt);
        } else {
          summary.bookTotalDebit = Math.max(0, summary.bookTotalDebit - debitAmt);
          summary.bookTotalCredit = Math.max(0, summary.bookTotalCredit - creditAmt);
        }

        // Re-check balance (Bank Debit vs Book Credit, Bank Credit vs Book Debit)
        const outDiff = Math.abs(summary.bankTotalDebit - summary.bookTotalCredit);
        const inDiff = Math.abs(summary.bankTotalCredit - summary.bookTotalDebit);
        summary.isBalanced = outDiff < 1 && inDiff < 1;

        newDailySummaries[summaryIndex] = summary;
        
        // CRITICAL: Recalculate running balances as totals changed
        newDailySummaries = recalculateRunningBalances(newDailySummaries);
      }

      return {
        ...prevReport,
        unmatchedBank: newUnmatchedBank,
        unmatchedBook: newUnmatchedBook,
        entriesDone: newEntriesDone,
        dailySummaries: newDailySummaries
      };
    });
  };

  const handleRestoreEntry = (tx: Transaction) => {
      if (!report) return;
      
      setReport(prevReport => {
          if (!prevReport) return null;

          const isBank = tx.source === TransactionSource.BANK;
          let newUnmatchedBank = [...prevReport.unmatchedBank];
          let newUnmatchedBook = [...prevReport.unmatchedBook];
          let newDailySummaries = [...prevReport.dailySummaries];
          let newEntriesDone = prevReport.entriesDone.filter(t => t.id !== tx.id);

          // 1. Add back to unmatched
          if (isBank) {
              newUnmatchedBank.push(tx);
              // Simple sort to keep date order (optional but nice)
              newUnmatchedBank.sort((a,b) => a.date.getTime() - b.date.getTime());
          } else {
              newUnmatchedBook.push(tx);
              newUnmatchedBook.sort((a,b) => a.date.getTime() - b.date.getTime());
          }

          // 2. Add back to daily summary calculations
          const summaryIndex = newDailySummaries.findIndex(s => s.date === tx.dateString);
          if (summaryIndex !== -1) {
              const summary = { ...newDailySummaries[summaryIndex] };
              
              const debitAmt = tx.debit || 0;
              const creditAmt = tx.credit || 0;
      
              if (isBank) {
                summary.bankTotalDebit += debitAmt;
                summary.bankTotalCredit += creditAmt;
              } else {
                summary.bookTotalDebit += debitAmt;
                summary.bookTotalCredit += creditAmt;
              }
      
              const outDiff = Math.abs(summary.bankTotalDebit - summary.bookTotalCredit);
              const inDiff = Math.abs(summary.bankTotalCredit - summary.bookTotalDebit);
              summary.isBalanced = outDiff < 1 && inDiff < 1;
      
              newDailySummaries[summaryIndex] = summary;
              
              // CRITICAL: Recalculate running balances as totals changed
              newDailySummaries = recalculateRunningBalances(newDailySummaries);
          }

          return {
              ...prevReport,
              unmatchedBank: newUnmatchedBank,
              unmatchedBook: newUnmatchedBook,
              entriesDone: newEntriesDone,
              dailySummaries: newDailySummaries
          }
      });
  };

  const reset = () => {
    setBankFiles([]);
    setBookFile(null);
    setReport(null);
    setError(null);
    setShowComparison(false);
    setSelectedBankTx(null);
    setSelectedBookTx(null);
    setFilterDate('');
  };

  // --- Filtering Logic ---
  const filteredUnmatchedBank = useMemo(() => {
    if (!report) return [];
    if (!filterDate) return report.unmatchedBank;
    // Transaction date is a JS Date object. Compare with YYYY-MM-DD
    return report.unmatchedBank.filter(t => {
        try {
            return format(t.date, 'yyyy-MM-dd') === filterDate;
        } catch { return false; }
    });
  }, [report?.unmatchedBank, filterDate]);

  const filteredUnmatchedBook = useMemo(() => {
    if (!report) return [];
    if (!filterDate) return report.unmatchedBook;
    return report.unmatchedBook.filter(t => {
        try {
            return format(t.date, 'yyyy-MM-dd') === filterDate;
        } catch { return false; }
    });
  }, [report?.unmatchedBook, filterDate]);

  // --- Suggestions Logic ---
  const suggestedBookIds = useMemo(() => {
    if (!selectedBankTx || !report) return new Set<string>();
    const bankAmt = selectedBankTx.debit + selectedBankTx.credit;
    const isCredit = selectedBankTx.credit > 0;
    
    const ids = new Set<string>();
    // Look through currently visible (filtered) book transactions
    filteredUnmatchedBook.forEach(bookTx => {
        const bookAmt = bookTx.debit + bookTx.credit;
        if (Math.abs(bankAmt - bookAmt) < 0.01) {
            const bookIsDebit = bookTx.debit > 0;
            if (isCredit === bookIsDebit) {
                ids.add(bookTx.id);
            }
        }
    });
    return ids;
  }, [selectedBankTx, report, filteredUnmatchedBook]);

  const suggestedBankIds = useMemo(() => {
    if (!selectedBookTx || !report) return new Set<string>();
    const bookAmt = selectedBookTx.debit + selectedBookTx.credit;
    const isDebit = selectedBookTx.debit > 0;

    const ids = new Set<string>();
    filteredUnmatchedBank.forEach(bankTx => {
        const bankAmt = bankTx.debit + bankTx.credit;
        if (Math.abs(bookAmt - bankAmt) < 0.01) {
            const bankIsCredit = bankTx.credit > 0;
            if (isDebit === bankIsCredit) {
                ids.add(bankTx.id);
            }
        }
    });
    return ids;
  }, [selectedBookTx, report, filteredUnmatchedBank]);


  // Helper render for Manual Match Floating Bar
  const renderManualMatchBar = () => {
    if (!selectedBankTx && !selectedBookTx) return null;
    
    let isValid = false;
    let message = "Select a transaction from both sides to match.";
    
    if (selectedBankTx && selectedBookTx) {
        const bankAmt = selectedBankTx.debit + selectedBankTx.credit;
        const bookAmt = selectedBookTx.debit + selectedBookTx.credit;
        if (Math.abs(bankAmt - bookAmt) < 0.01) {
            isValid = true;
            message = "Amounts match! Ready to link.";
        } else {
            message = `Amount mismatch: Bank ${bankAmt.toFixed(2)} vs Book ${bookAmt.toFixed(2)}`;
        }
    } else if (selectedBankTx) {
        message = "Select a matching Book entry...";
    } else if (selectedBookTx) {
        message = "Select a matching Bank entry...";
    }

    return (
        <div className="fixed bottom-6 left-1/2 transform -translate-x-1/2 z-[100] bg-white border border-indigo-100 shadow-2xl rounded-full px-6 py-3 flex items-center gap-6 animate-in slide-in-from-bottom-4">
             <div className="flex items-center gap-3 text-sm">
                 <span className={`flex items-center gap-2 px-3 py-1 rounded-full ${selectedBankTx ? 'bg-indigo-100 text-indigo-700 font-bold' : 'bg-gray-100 text-gray-400'}`}>
                     {selectedBankTx ? 'Bank Selected' : 'Select Bank'}
                 </span>
                 <Link2 className="text-gray-400" size={16} />
                 <span className={`flex items-center gap-2 px-3 py-1 rounded-full ${selectedBookTx ? 'bg-indigo-100 text-indigo-700 font-bold' : 'bg-gray-100 text-gray-400'}`}>
                     {selectedBookTx ? 'Book Selected' : 'Select Book'}
                 </span>
             </div>
             
             <div className="h-6 w-px bg-gray-200"></div>

             <div className="flex items-center gap-4">
                 <span className={`text-sm ${isValid ? 'text-green-600 font-medium' : 'text-orange-500'}`}>
                    {message}
                 </span>
                 <button
                    onClick={handleManualMatch}
                    disabled={!isValid}
                    className={`
                        px-4 py-2 rounded-full font-bold text-sm transition-all
                        ${isValid 
                            ? 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-md hover:shadow-lg hover:scale-105' 
                            : 'bg-gray-200 text-gray-400 cursor-not-allowed'}
                    `}
                 >
                    Confirm Match
                 </button>
                 <button 
                    onClick={() => { setSelectedBankTx(null); setSelectedBookTx(null); }}
                    className="p-1 hover:bg-gray-100 rounded-full text-gray-400 hover:text-gray-600"
                 >
                     <X size={16} />
                 </button>
             </div>
        </div>
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-20 relative">
      {/* Header */}
      <header className="bg-white border-b sticky top-0 z-30 shadow-sm">
        <div className="max-w-[90%] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="bg-indigo-600 p-2 rounded-lg text-white">
              <LayoutDashboard size={20} />
            </div>
            <h1 className="text-xl font-bold text-gray-900 tracking-tight">ReconcileAI</h1>
          </div>
          {report && (
            <div className="flex items-center gap-3">
              <button 
                onClick={() => setShowFileConfig(true)}
                className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-indigo-600 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors border border-indigo-200"
              >
                <Settings2 size={16} />
                Modify Inputs
              </button>
              <button 
                onClick={reset}
                className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-gray-600 hover:text-gray-900 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
              >
                <RefreshCw size={16} />
                Start Over
              </button>
            </div>
          )}
        </div>
      </header>

      <main className="max-w-[90%] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        
        {/* Step 1: Upload Section */}
        {!report && (
          <div className="space-y-6">
             <div className="text-center space-y-2 mb-8">
              <h2 className="text-3xl font-bold text-gray-900">Upload Statements</h2>
              <p className="text-gray-500">Upload your Bank Statement CSVs and Book Ledger CSV to begin automatic reconciliation.</p>
            </div>

            <div className="grid md:grid-cols-2 gap-8 max-w-4xl mx-auto">
              <FileUpload 
                label="Bank Statement(s)" 
                onFilesSelected={handleBankUpload} 
                selectedFiles={bankFiles}
                color="blue"
                allowMultiple={true}
              />
              <FileUpload 
                label="Book Ledger (CSV)" 
                onFilesSelected={handleBookUpload} 
                selectedFiles={bookFile ? [bookFile] : []}
                color="green"
                allowMultiple={false}
              />
            </div>

            {error && (
               <div className="max-w-4xl mx-auto p-4 bg-red-50 text-red-700 border border-red-200 rounded-lg text-center">
                 {error}
               </div>
            )}

            <div className="flex justify-center pt-4">
              <button
                onClick={processFiles}
                disabled={bankFiles.length === 0 || !bookFile || loading}
                className={`
                  px-8 py-4 rounded-xl font-bold text-lg shadow-lg transform transition-all flex items-center gap-3
                  ${bankFiles.length === 0 || !bookFile 
                    ? 'bg-gray-300 text-gray-500 cursor-not-allowed' 
                    : 'bg-indigo-600 text-white hover:bg-indigo-700 hover:scale-105 hover:shadow-xl'}
                `}
              >
                {loading ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    Processing...
                  </>
                ) : 'Run Reconciliation'}
              </button>
            </div>
          </div>
        )}

        {/* Step 2: Dashboard & Results */}
        {report && (
          <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
            
            {/* Stats Overview */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
                <div className="flex items-center gap-4">
                  <div className="p-3 bg-emerald-100 text-emerald-600 rounded-lg">
                    <CheckCircleIcon />
                  </div>
                  <div>
                    <p className="text-sm text-gray-500 font-medium">Reconciled Entries</p>
                    <p className="text-2xl font-bold text-gray-900">{report.matches.length}</p>
                  </div>
                </div>
              </div>

              <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
                <div className="flex items-center gap-4">
                  <div className="p-3 bg-red-100 text-red-600 rounded-lg">
                    <AlertCircleIcon />
                  </div>
                  <div>
                    <p className="text-sm text-gray-500 font-medium">Unreconciled Bank</p>
                    <p className="text-2xl font-bold text-gray-900">{report.unmatchedBank.length}</p>
                  </div>
                </div>
              </div>

              <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
                <div className="flex items-center gap-4">
                  <div className="p-3 bg-orange-100 text-orange-600 rounded-lg">
                    <FileText />
                  </div>
                  <div>
                    <p className="text-sm text-gray-500 font-medium">Unreconciled Book</p>
                    <p className="text-2xl font-bold text-gray-900">{report.unmatchedBook.length}</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Error banner from AI */}
            {error && (
               <div className="max-w-4xl mx-auto p-4 bg-red-50 text-red-700 border border-red-200 rounded-lg text-center">
                 {error}
               </div>
            )}

            {/* Section 1: Daily Summary Totals */}
            <section className="space-y-4">
              <div className="flex items-center gap-2">
                <PieChart className="text-indigo-600" />
                <h3 className="text-xl font-bold text-gray-800">1. Daily Balance Check</h3>
              </div>
              <p className="text-gray-500 text-sm mb-4">Verifies that Total Bank Debits match Book Credits and vice versa for each date.</p>
              <DailySummaryTable data={report.dailySummaries} />
            </section>

            {/* Section 2: Matched Entries */}
            <section className="space-y-4">
              <h3 className="text-xl font-bold text-gray-800">2. Reconciled Transactions</h3>
              <MatchedTable matches={report.matches} />
            </section>

            {/* Section 3: Bifurcation of Missing Entries */}
            <section className="space-y-4">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-4 rounded-xl border shadow-sm">
                  <div className="flex flex-col">
                      <h3 className="text-xl font-bold text-gray-800">3. Bifurcation of Unmatched Entries</h3>
                      <p className="text-xs text-gray-500 mt-1">Select rows to match manually, or mark irrelevant entries as done.</p>
                  </div>
                  
                  <div className="flex flex-wrap items-center gap-3">
                    {/* Date Selector */}
                    <div className="flex items-center bg-gray-50 border rounded-lg px-3 py-2">
                        <Calendar size={16} className="text-gray-500 mr-2" />
                        <input 
                            type="date" 
                            value={filterDate}
                            onChange={(e) => setFilterDate(e.target.value)}
                            className="bg-transparent border-none text-sm text-gray-700 focus:ring-0 outline-none p-0 cursor-pointer"
                        />
                        {filterDate && (
                            <button onClick={() => setFilterDate('')} className="ml-2 text-gray-400 hover:text-red-500">
                                <X size={14} />
                            </button>
                        )}
                    </div>

                    <div className="h-6 w-px bg-gray-200 mx-1 hidden sm:block"></div>

                    <button
                        onClick={runAiReconciliation}
                        disabled={aiLoading}
                        className={`
                            flex items-center gap-2 text-sm font-bold text-white px-4 py-2 rounded-lg transition-all shadow-sm
                            ${aiLoading ? 'bg-indigo-400 cursor-not-allowed' : 'bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 hover:shadow-md'}
                        `}
                    >
                        {aiLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                        {aiLoading ? 'Analyzing...' : 'AI Smart Match'}
                    </button>
                    <button 
                        onClick={() => setShowComparison(true)}
                        className="flex items-center gap-2 text-sm font-medium text-indigo-600 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 px-3 py-2 rounded-lg transition-colors"
                    >
                        <Maximize2 size={16} />
                        Full Screen
                    </button>
                  </div>
              </div>
              
              <ResizableSplitView 
                left={
                  <TransactionTable 
                    transactions={filteredUnmatchedBank} 
                    title={filterDate ? `Missing in Books (Date: ${filterDate})` : "Missing in Books (Exists in Bank)"}
                    colorTheme="red" 
                    onSelect={(tx) => setSelectedBankTx(tx.id === selectedBankTx?.id ? null : tx)}
                    selectedId={selectedBankTx?.id}
                    onDelete={handleEntryDone}
                    suggestedIds={suggestedBankIds}
                  />
                }
                right={
                  <TransactionTable 
                    transactions={filteredUnmatchedBook} 
                    title={filterDate ? `Missing in Bank (Date: ${filterDate})` : "Missing in Bank (Exists in Books)"}
                    colorTheme="gray" 
                    onSelect={(tx) => setSelectedBookTx(tx.id === selectedBookTx?.id ? null : tx)}
                    selectedId={selectedBookTx?.id}
                    onDelete={handleEntryDone}
                    suggestedIds={suggestedBookIds}
                  />
                }
              />
            </section>

             {/* Section 4: Entry Done / Ignored */}
             <section className="space-y-4">
                 <EntryDoneTable transactions={report.entriesDone} onRestore={handleRestoreEntry} />
             </section>

          </div>
        )}

        {/* Manual Match Floating Bar */}
        {renderManualMatchBar()}

        {/* File Config Modal */}
        {showFileConfig && (
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
            <div className="bg-white rounded-xl shadow-2xl w-full max-w-4xl p-6 relative">
               <button onClick={() => setShowFileConfig(false)} className="absolute top-4 right-4 p-2 hover:bg-gray-100 rounded-full text-gray-500">
                 <X size={20} />
               </button>
               
               <h2 className="text-xl font-bold text-gray-900 mb-2">Update Input Files</h2>
               <p className="text-sm text-gray-500 mb-6">Change your source files below and click Reconcile to update the report.</p>
               
               <div className="grid md:grid-cols-2 gap-6">
                  <FileUpload 
                    label="Bank Statement(s)" 
                    onFilesSelected={handleBankUpload} 
                    selectedFiles={bankFiles}
                    color="blue"
                    allowMultiple={true}
                  />
                  <FileUpload 
                    label="Book Ledger (CSV)" 
                    onFilesSelected={handleBookUpload} 
                    selectedFiles={bookFile ? [bookFile] : []}
                    color="green"
                    allowMultiple={false}
                  />
               </div>
               
               <div className="mt-8 flex justify-end gap-3 border-t pt-4">
                  <button 
                    onClick={() => setShowFileConfig(false)}
                    className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg font-medium transition-colors"
                  >
                    Cancel
                  </button>
                  <button 
                    onClick={processFiles}
                    disabled={loading || bankFiles.length === 0 || !bookFile}
                    className="px-6 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold shadow-sm transition-colors flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                    Reconcile Now
                  </button>
               </div>
            </div>
          </div>
        )}

        {/* Full Screen Comparison Modal */}
        {showComparison && report && (
            <div className="fixed inset-0 z-50 bg-gray-100 flex flex-col animate-in fade-in duration-200">
                <div className="bg-white border-b px-6 py-4 flex justify-between items-center shadow-sm flex-none">
                    <h2 className="text-xl font-bold text-gray-800">Unmatched Entries Comparison</h2>
                    <div className="flex items-center gap-4">
                        {/* Date Selector in Modal */}
                        <div className="flex items-center bg-gray-50 border rounded-lg px-3 py-2">
                            <Calendar size={16} className="text-gray-500 mr-2" />
                            <input 
                                type="date" 
                                value={filterDate}
                                onChange={(e) => setFilterDate(e.target.value)}
                                className="bg-transparent border-none text-sm text-gray-700 focus:ring-0 outline-none p-0 cursor-pointer"
                            />
                            {filterDate && (
                                <button onClick={() => setFilterDate('')} className="ml-2 text-gray-400 hover:text-red-500">
                                    <X size={14} />
                                </button>
                            )}
                        </div>

                        <button 
                        onClick={() => setShowComparison(false)}
                        className="p-2 hover:bg-gray-100 rounded-full transition-colors text-gray-500 hover:text-gray-700"
                        >
                            <X size={24} />
                        </button>
                    </div>
                </div>
                <div className="flex-1 p-6 overflow-hidden">
                   <ResizableSplitView 
                      className="h-full"
                      left={
                        <TransactionTable 
                          transactions={filteredUnmatchedBank} 
                          title={filterDate ? `Missing in Books (Date: ${filterDate})` : "Missing in Books (Exists in Bank)"}
                          colorTheme="red" 
                          onSelect={(tx) => setSelectedBankTx(tx.id === selectedBankTx?.id ? null : tx)}
                          selectedId={selectedBankTx?.id}
                          onDelete={handleEntryDone}
                          suggestedIds={suggestedBankIds}
                        />
                      }
                      right={
                        <TransactionTable 
                          transactions={filteredUnmatchedBook} 
                          title={filterDate ? `Missing in Bank (Date: ${filterDate})` : "Missing in Bank (Exists in Books)"}
                          colorTheme="gray" 
                          onSelect={(tx) => setSelectedBookTx(tx.id === selectedBookTx?.id ? null : tx)}
                          selectedId={selectedBookTx?.id}
                          onDelete={handleEntryDone}
                          suggestedIds={suggestedBookIds}
                        />
                      }
                    />
                </div>
            </div>
        )}
      </main>
    </div>
  );
};

const CheckCircleIcon = () => (
  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
);
const AlertCircleIcon = () => (
  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
);

export default App;