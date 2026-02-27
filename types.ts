
export enum TransactionSource {
  BANK = 'BANK',
  BOOK = 'BOOK',
}

export interface Transaction {
  id: string;
  date: Date;
  dateString: string; // For display
  description: string; // Combined description for display
  accountName?: string; // Specific for Book entries (Particulars)
  narration?: string; // Specific for Book entries
  debit: number;
  credit: number;
  balance?: number;
  source: TransactionSource;
  originalRow: any;
}

export interface DailySummary {
  date: string;
  bankTotalDebit: number;
  bankTotalCredit: number;
  bookTotalDebit: number;
  bookTotalCredit: number;
  isBalanced: boolean;
  bankRunningBalance: number;
  bookRunningBalance: number;
  runningDiff: number;
}

export interface MatchResult {
  bankEntry: Transaction;
  bookEntry: Transaction;
  score: number;
  matchType: 'Exact Amount + Text' | 'Exact Amount' | 'AI Match' | 'Manual';
  aiReasoning?: string;
}

export interface ReconciliationReport {
  matches: MatchResult[];
  unmatchedBank: Transaction[];
  unmatchedBook: Transaction[];
  entriesDone: Transaction[]; // Transactions marked as handled/done
  dailySummaries: DailySummary[];
}