import { Transaction, DailySummary, ReconciliationReport, MatchResult } from '../types';

// Enhanced Ignore List to prevent false positive matches on common words
const IGNORE_TOKENS = new Set([
  'upi', 'neft', 'imps', 'rtgs', 'mmid', 'net', 'banking', 'nach', 'ach',
  'cr', 'dr', 'ltd', 'pvt', 'limited', 'private', 'corp', 'inc', 'enterprises',
  'payment', 'transfer', 'trf', 'fund', 'funds', 'to', 'by', 'from',
  'cheque', 'chq', 'bill', 'inv', 'invoice', 'ref', 'reference', 'no', 'number',
  'sir', 'madam', 'mr', 'mrs', 'ms', 'shri', 'smt', 'dr', 'er', 'prof',
  'wallet', 'bank', 'india', 'branch', 'atm', 'pos', 'txn', 'id', 'info',
  'deposit', 'withdrawal', 'cash', 'ac', 'a/c', 'acc', 'account', 'savings', 'current',
  'and', 'or', 'of', 'for', 'in', 'at', 'the', 'is', 'am', 'are'
]);

// Levenshtein distance for fuzzy string matching
const getLevenshteinDistance = (a: string, b: string): number => {
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  const matrix = [];

  for (let i = 0; i <= b.length; i++) {
    matrix[i] = [i];
  }

  for (let j = 0; j <= a.length; j++) {
    matrix[0][j] = j;
  }

  for (let i = 1; i <= b.length; i++) {
    for (let j = 1; j <= a.length; j++) {
      if (b.charAt(i - 1) === a.charAt(j - 1)) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(
          matrix[i - 1][j - 1] + 1, // substitution
          Math.min(
            matrix[i][j - 1] + 1, // insertion
            matrix[i - 1][j] + 1 // deletion
          )
        );
      }
    }
  }

  return matrix[b.length][a.length];
};

// Clean string for tokenization
const cleanString = (str: string): string => {
  return str.toLowerCase().replace(/[^\w\s]/g, ' ').trim();
};

const getTokens = (str: string): string[] => {
  return cleanString(str)
    .split(/\s+/)
    .filter(w => w.length > 2 && !IGNORE_TOKENS.has(w));
};

// Check if token matches fuzzily
const isFuzzyMatch = (token: string, targetTokens: string[]): boolean => {
  for (const t of targetTokens) {
    if (t === token) return true;
    
    // Fuzzy match constraints
    const dist = getLevenshteinDistance(token, t);
    const allowedErrors = token.length > 5 ? 2 : 1;
    
    if (dist <= allowedErrors) return true;
    
    // Substring match for longer tokens (e.g. "Google" in "GoogleIndia")
    if (token.length > 4 && t.length > 4 && (t.includes(token) || token.includes(t))) return true;
  }
  return false;
};

// Calculate Score
const calculateMatchScore = (bankDesc: string, bookAccount: string, bookNarration: string, type: 'Debit' | 'Credit'): number => {
  const bankTokens = getTokens(bankDesc);
  const bookAccTokens = getTokens(bookAccount);
  const bookNarrTokens = getTokens(bookNarration);
  
  // Combine book tokens but prioritize Account Name
  // We want to count how many DISTINCT significant bank tokens are found in the book entry
  
  let matches = 0;
  let matchedTokens = new Set<string>();

  const checkTokens = (sourceTokens: string[], weight: number) => {
    for (const bt of bankTokens) {
      if (matchedTokens.has(bt)) continue; // Already matched this bank token
      
      if (isFuzzyMatch(bt, sourceTokens)) {
        matches += weight;
        matchedTokens.add(bt);
      }
    }
  };

  // Weightings
  // Account Name matches are usually strong (Score 2)
  // Narration matches are good (Score 1.5)
  checkTokens(bookAccTokens, 2.0);
  checkTokens(bookNarrTokens, 1.5);

  // Penalize if no tokens matched but both have significant tokens
  if (matches === 0 && bankTokens.length > 0 && (bookAccTokens.length > 0 || bookNarrTokens.length > 0)) {
    return 0;
  }

  return matches;
};

export const recalculateRunningBalances = (summaries: DailySummary[]): DailySummary[] => {
  let bankRun = 0;
  let bookRun = 0;
  return summaries.map(s => {
     // Bank Statement: Credit is usually Deposit (+), Debit is Withdrawal (-)
     bankRun += (s.bankTotalCredit - s.bankTotalDebit);
     
     // Book Ledger (Bank Account): Debit is Deposit (+), Credit is Withdrawal (-)
     bookRun += (s.bookTotalDebit - s.bookTotalCredit);
     
     return {
         ...s,
         bankRunningBalance: bankRun,
         bookRunningBalance: bookRun,
         runningDiff: bankRun - bookRun
     };
  });
};

export const generateReconciliationReport = (bankTxns: Transaction[], bookTxns: Transaction[]): ReconciliationReport => {
  const matches: MatchResult[] = [];
  const unmatchedBankSet = new Set(bankTxns.map(t => t.id));
  const unmatchedBookSet = new Set(bookTxns.map(t => t.id));

  // --- 1. Daily Summaries ---
  const dateMap = new Map<string, DailySummary>();

  const processDate = (t: Transaction, type: 'bank' | 'book') => {
    const dKey = t.dateString;
    if (!dateMap.has(dKey)) {
      dateMap.set(dKey, { 
        date: dKey, 
        bankTotalDebit: 0, bankTotalCredit: 0, 
        bookTotalDebit: 0, bookTotalCredit: 0,
        isBalanced: false,
        bankRunningBalance: 0,
        bookRunningBalance: 0,
        runningDiff: 0
      });
    }
    const rec = dateMap.get(dKey)!;
    if (type === 'bank') {
      rec.bankTotalDebit += t.debit;
      rec.bankTotalCredit += t.credit;
    } else {
      rec.bookTotalDebit += t.debit;
      rec.bookTotalCredit += t.credit;
    }
  };

  bankTxns.forEach(t => processDate(t, 'bank'));
  bookTxns.forEach(t => processDate(t, 'book'));

  let dailySummariesRaw = Array.from(dateMap.values()).map(s => ({
    ...s,
    // Bank Debit matches Book Credit, Bank Credit matches Book Debit
    isBalanced: 
      Math.abs(s.bankTotalDebit - s.bookTotalCredit) < 1 && 
      Math.abs(s.bankTotalCredit - s.bookTotalDebit) < 1
  })).sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  // Calculate Running Balances
  const dailySummaries = recalculateRunningBalances(dailySummariesRaw);

  // --- 2. Strict Matching (Date + Amount) ---
  
  const performMatching = (type: 'Debit' | 'Credit') => {
    // Group purely by Amount first.
    
    const buckets = new Map<string, { bank: Transaction[], book: Transaction[] }>();

    const bankSource = bankTxns.filter(t => (type === 'Debit' ? t.debit : t.credit) > 0);
    const bookSource = bookTxns.filter(t => (type === 'Debit' ? t.credit : t.debit) > 0); 

    // Fill Buckets (Key = Amount)
    bankSource.forEach(b => {
      const amt = type === 'Debit' ? b.debit : b.credit;
      const key = amt.toFixed(2);
      if (!buckets.has(key)) buckets.set(key, { bank: [], book: [] });
      buckets.get(key)!.bank.push(b);
    });

    bookSource.forEach(b => {
      const amt = type === 'Debit' ? b.credit : b.debit;
      const key = amt.toFixed(2);
      if (buckets.has(key)) {
        buckets.get(key)!.book.push(b);
      }
    });

    // Process each bucket
    buckets.forEach((bucket) => {
      if (bucket.bank.length === 0 || bucket.book.length === 0) return;

      interface Edge {
        bIdx: number;
        kIdx: number;
        score: number;
      }
      const edges: Edge[] = [];

      // Calculate all possible edges
      for (let b = 0; b < bucket.bank.length; b++) {
        for (let k = 0; k < bucket.book.length; k++) {
          const bankTx = bucket.bank[b];
          const bookTx = bucket.book[k];
          
          // STRICT DATE RULE: Dates must match exactly.
          if (bankTx.dateString !== bookTx.dateString) continue;

          // Calculate text similarity for disambiguation
          let textScore = calculateMatchScore(bankTx.description, bookTx.accountName || '', bookTx.narration || '', type);
          
          // Base score for Date+Amount match + Text Score
          const totalScore = 10 + textScore;

          edges.push({ bIdx: b, kIdx: k, score: totalScore });
        }
      }

      // GLOBAL OPTIMIZATION (Greedy Strategy)
      // Sort by Score Descending.
      edges.sort((a, b) => b.score - a.score);

      const matchedBankIndices = new Set<number>();
      const matchedBookIndices = new Set<number>();

      for (const edge of edges) {
        if (matchedBankIndices.has(edge.bIdx) || matchedBookIndices.has(edge.kIdx)) continue;

        const bankTx = bucket.bank[edge.bIdx];
        const bookTx = bucket.book[edge.kIdx];

        matches.push({
          bankEntry: bankTx,
          bookEntry: bookTx,
          score: edge.score,
          matchType: edge.score > 10.5 ? 'Exact Amount + Text' : 'Exact Amount'
        });

        matchedBankIndices.add(edge.bIdx);
        matchedBookIndices.add(edge.kIdx);
        
        unmatchedBankSet.delete(bankTx.id);
        unmatchedBookSet.delete(bookTx.id);
      }
    });
  };

  performMatching('Debit'); 
  performMatching('Credit');

  return {
    matches,
    unmatchedBank: bankTxns.filter(t => unmatchedBankSet.has(t.id)),
    unmatchedBook: bookTxns.filter(t => unmatchedBookSet.has(t.id)),
    entriesDone: [],
    dailySummaries
  };
};