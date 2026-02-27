import Papa from 'papaparse';
import { parse, isValid, format } from 'date-fns';
import { Transaction, TransactionSource } from '../types';

// Helper to clean currency strings "52,536.15" -> 52536.15
const cleanAmount = (val: string | number | undefined | null): number => {
  if (!val) return 0;
  if (typeof val === 'number') return val;
  
  const strVal = val.trim();
  if (!strVal) return 0;

  // Handle explicit dash/hyphen as zero (common in provided Bank CSVs)
  // Check for various dash characters including em-dash, en-dash
  if (/^[-–—]+$/.test(strVal)) return 0;

  // Remove commas, quotes, currency symbols (₹), and handle Dr/Cr suffixes
  const cleaned = strVal
    .replace(/['"]/g, '') // Remove quotes
    .replace(/,/g, '')
    .replace(/cr/i, '')
    .replace(/dr/i, '')
    .replace(/₹/g, '')
    .trim();
  
  const floatVal = parseFloat(cleaned);
  return isNaN(floatVal) ? 0 : floatVal;
};

// Helper to parse dates based on specific formats mentioned in prompt
const parseDateString = (dateStr: string): Date | null => {
  if (!dateStr) return null;
  const cleanStr = dateStr.trim();

  const formats = [
    'dd-MMM-yy',   // 01-Dec-25, 01-Apr-25
    'd-MMM-yy',    // 1-Dec-25
    'dd-MMM-yyyy', // 01-Dec-2025
    'd-MMM-yyyy',  // 1-Dec-2025
    'dd-MM-yyyy',  // 01-01-2026
    'd-M-yyyy',
    'yyyy-MM-dd',
    'dd/MM/yyyy',  // 01/02/2026
    'd/M/yyyy',
  ];

  for (const fmt of formats) {
    const parsed = parse(cleanStr, fmt, new Date());
    if (isValid(parsed)) {
      // Basic sanity check: Year should be between 1990 and 2100
      const year = parsed.getFullYear();
      if (year > 1990 && year < 2100) return parsed;
    }
  }
  return null;
};

export const parseBankCSV = (csvText: string): Transaction[] => {
  const results = Papa.parse(csvText, { header: false, skipEmptyLines: true });
  const data = results.data as string[][];

  // Find the header row index.
  // Relaxed conditions to support:
  // 1. "TRAN DATE" ... "WITHDRAWAL(DR)" ... "DEPOSIT(CR)"
  // 2. "Transaction Date" ... "Debit (INR)" ... "Credit (INR)"
  // 3. "Tran Date" ... "Amount(INR)" ... "DR|CR"
  let headerIndex = -1;
  for (let i = 0; i < Math.min(data.length, 20); i++) {
    const rowStr = data[i].join(' ').toLowerCase();
    
    const hasDate = rowStr.includes('date');
    
    // Check for various amount headers
    const hasDebitCredit = rowStr.includes('debit') || rowStr.includes('credit') || rowStr.includes('withdrawal') || rowStr.includes('deposit');
    const hasAmountType = rowStr.includes('amount') && (rowStr.includes('dr|cr') || rowStr.includes('type') || rowStr.includes('dr/cr'));

    if (hasDate && (hasDebitCredit || hasAmountType)) {
      headerIndex = i;
      break;
    }
  }

  if (headerIndex === -1) throw new Error("Could not find Bank Statement headers. Ensure columns for Date, Description, and Amount exist.");

  const headers = data[headerIndex].map(h => h.trim().toLowerCase());
  
  // --- Column Mapping ---
  
  // Date
  let dateIdx = headers.findIndex(h => h.includes('tran') && h.includes('date'));
  if (dateIdx === -1) dateIdx = headers.findIndex(h => h.includes('txn') && h.includes('date'));
  if (dateIdx === -1) dateIdx = headers.findIndex(h => h === 'date');
  if (dateIdx === -1) dateIdx = headers.findIndex(h => h.includes('date')); // Fallback

  // Description
  const descIdx = headers.findIndex(h => h.includes('narration') || h.includes('description') || h.includes('particulars'));

  // Option A: Separate Debit/Credit columns
  const debitIdx = headers.findIndex(h => 
    h.includes('withdrawal') || 
    h.includes('debit') || 
    (h.includes('dr') && !h.includes('address') && !h.includes('drive') && !h.includes('|') && !h.includes('/'))
  );
  
  const creditIdx = headers.findIndex(h => 
    h.includes('deposit') || 
    h.includes('credit') || 
    (h.includes('cr') && !h.includes('crore') && !h.includes('create') && !h.includes('description') && !h.includes('script') && !h.includes('|') && !h.includes('/'))
  );

  // Option B: Single Amount column + Type column (DR|CR)
  const amountIdx = headers.findIndex(h => h.includes('amount'));
  const typeIdx = headers.findIndex(h => h.includes('dr|cr') || h === 'type' || h.includes('dr/cr'));

  const hasOptionA = debitIdx !== -1 && creditIdx !== -1;
  const hasOptionB = amountIdx !== -1 && typeIdx !== -1;

  if (dateIdx === -1 || descIdx === -1 || (!hasOptionA && !hasOptionB)) {
     throw new Error("Could not identify required columns (Date, Description, and Amount fields).");
  }
  
  // --- Parsing Rows ---
  const transactions: Transaction[] = [];
  
  for (let i = headerIndex + 1; i < data.length; i++) {
    const row = data[i];
    if (!row || row.length < 2) continue; // Skip empty rows

    const dateVal = row[dateIdx];
    const parsedDate = parseDateString(dateVal);

    if (!parsedDate) continue; // Skip rows without valid date

    let debitVal = 0;
    let creditVal = 0;

    if (hasOptionA) {
        debitVal = cleanAmount(row[debitIdx]);
        creditVal = cleanAmount(row[creditIdx]);
    } else if (hasOptionB) {
        const rawAmount = cleanAmount(row[amountIdx]);
        const typeStr = (row[typeIdx] || '').toUpperCase();
        
        if (typeStr.includes('DR')) {
            debitVal = rawAmount;
        } else if (typeStr.includes('CR')) {
            creditVal = rawAmount;
        }
    }

    const descVal = row[descIdx] || '';

    // Filter out rows with zero impact (sometimes 'Total' rows or spacer rows might look like data)
    if (debitVal === 0 && creditVal === 0) continue;

    transactions.push({
      id: `BANK-${i}`,
      date: parsedDate,
      dateString: format(parsedDate, 'dd MMM yyyy'),
      description: descVal,
      debit: debitVal,
      credit: creditVal,
      source: TransactionSource.BANK,
      originalRow: row
    });
  }

  return transactions;
};

export const parseBookCSV = (csvText: string): Transaction[] => {
  const results = Papa.parse(csvText, { header: false, skipEmptyLines: true });
  const data = results.data as string[][];

  // Find the header row index. Looking for "Date", "Account", "Debit", "Credit"
  let headerIndex = -1;
  for (let i = 0; i < Math.min(data.length, 20); i++) {
    const rowStr = data[i].join(' ').toLowerCase();
    if (rowStr.includes('date') && rowStr.includes('account') && (rowStr.includes('debit') || rowStr.includes('credit'))) {
      headerIndex = i;
      break;
    }
  }

  if (headerIndex === -1) throw new Error("Could not find Book Ledger headers.");

  const headers = data[headerIndex].map(h => h.trim().toLowerCase());
  const dateIdx = headers.findIndex(h => h.includes('date'));
  const accountIdx = headers.findIndex(h => h.includes('account') || h.includes('particulars'));
  const narrationIdx = headers.findIndex(h => h.includes('narration')); // Short Narration often separate
  const debitIdx = headers.findIndex(h => h.includes('debit'));
  const creditIdx = headers.findIndex(h => h.includes('credit'));

  const transactions: Transaction[] = [];
  let lastValidDate: Date | null = null;

  for (let i = headerIndex + 1; i < data.length; i++) {
    const row = data[i];
    if (!row || row.length < 2) continue;

    const dateVal = row[dateIdx];
    let parsedDate = parseDateString(dateVal);

    // Date Fill-Down Logic:
    // If current row date is valid, update lastValidDate.
    // If current row date is invalid/empty, use lastValidDate (if exists).
    if (parsedDate) {
      lastValidDate = parsedDate;
    } else if (lastValidDate) {
      // Use previous date if current is missing (Fill Down)
      // Check if description implies it's a "Total" row, which usually shouldn't inherit date
      // but if user explicitly wants fill down, we often keep it unless it's a footer.
      // We will rely on amount checks later to filter out empty rows.
      parsedDate = lastValidDate;
    }

    if (!parsedDate) continue;

    const debitVal = cleanAmount(row[debitIdx]);
    const creditVal = cleanAmount(row[creditIdx]);
    
    // Extract Account Name and Narration separately for better matching
    const accountStr = row[accountIdx] || '';
    const narrationStr = narrationIdx !== -1 ? (row[narrationIdx] || '') : '';
    const fullDesc = `${accountStr} ${narrationStr}`.trim();

    // Skip rows that have no financial impact (0 debit/credit)
    // This helps avoid adding "Total" rows that might have inherited a date but have no transaction data in debit/credit columns
    // (assuming cleanAmount returns 0 for empty strings)
    if (debitVal === 0 && creditVal === 0) continue;

    transactions.push({
      id: `BOOK-${i}`,
      date: parsedDate,
      dateString: format(parsedDate, 'dd MMM yyyy'),
      description: fullDesc,
      accountName: accountStr,
      narration: narrationStr,
      debit: debitVal,
      credit: creditVal,
      source: TransactionSource.BOOK,
      originalRow: row
    });
  }

  return transactions;
};