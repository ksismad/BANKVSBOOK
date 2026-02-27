import { GoogleGenAI, Type } from "@google/genai";
import { Transaction, MatchResult } from '../types';

export const findMatchesWithAI = async (
  unmatchedBank: Transaction[], 
  unmatchedBook: Transaction[]
): Promise<MatchResult[]> => {

  const apiKey = process.env.API_KEY;
  if (!apiKey) {
    throw new Error("API_KEY not found in environment. Cannot use AI matching.");
  }

  // Optimization: Only send transactions that share an exact amount.
  // AI is best for resolving "Description mismatch", not "Amount mismatch".
  const buckets = new Map<string, { bank: Transaction[], book: Transaction[] }>();
  
  unmatchedBank.forEach(b => {
    const amt = b.debit > 0 ? b.debit : b.credit;
    const key = amt.toFixed(2);
    if (!buckets.has(key)) buckets.set(key, { bank: [], book: [] });
    buckets.get(key)!.bank.push(b);
  });

  unmatchedBook.forEach(b => {
    const amt = b.debit > 0 ? b.credit : b.debit; // Book side is opposite
    const key = amt.toFixed(2);
    if (buckets.has(key)) {
      buckets.get(key)!.book.push(b);
    }
  });

  // Prepare a prompt payload only for buckets with collisions
  const candidates: any[] = [];
  
  buckets.forEach((bucket, amt) => {
    if (bucket.bank.length > 0 && bucket.book.length > 0) {
      // Limit to avoid massive tokens if there are 100s of transactions with same amount (unlikely but safe)
      if (bucket.bank.length * bucket.book.length < 50) {
        candidates.push({
           amount: amt,
           bank_transactions: bucket.bank.map(t => ({ id: t.id, date: t.dateString, description: t.description })),
           book_transactions: bucket.book.map(t => ({ id: t.id, date: t.dateString, account: t.accountName, narration: t.narration, full_desc: t.description }))
        });
      }
    }
  });

  if (candidates.length === 0) return [];

  const ai = new GoogleGenAI({ apiKey });
  
  // Use Flash model for speed and reasoning
  const modelId = "gemini-3-flash-preview"; 

  const prompt = `
    You are an expert forensic accountant. I have a list of unmatched Bank Transactions and Book Transactions that share the same amount but failed text matching.
    
    Your task is to identify pairs that correspond to the same real-world transaction by analyzing the semantic meaning of the descriptions.
    
    Rules:
    1. Compare 'bank_transactions' description vs 'book_transactions' account/narration.
    2. Look for abbreviations (e.g., 'Mktp' = 'Marketplace', 'TRF' = 'Transfer').
    3. Look for semantic matches (e.g., 'Amazon' matches 'Amzn', 'Uber' matches 'Uber Trip').
    4. **CRITICAL**: Do NOT match unrelated names (e.g., 'Amod' does NOT match 'Sibbu'). If uncertain, do not match.
    5. Ignore minor date differences (1-3 days).
    
    Input Data:
    ${JSON.stringify(candidates)}
  `;

  try {
    const response = await ai.models.generateContent({
      model: modelId,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              bankId: { type: Type.STRING },
              bookId: { type: Type.STRING },
              reasoning: { type: Type.STRING }
            }
          }
        }
      }
    });

    const matchesJson = JSON.parse(response.text || "[]");
    
    // Convert back to MatchResult objects
    const results: MatchResult[] = [];
    
    for (const m of matchesJson) {
      const bankTx = unmatchedBank.find(b => b.id === m.bankId);
      const bookTx = unmatchedBook.find(b => b.id === m.bookId);
      
      if (bankTx && bookTx) {
        results.push({
          bankEntry: bankTx,
          bookEntry: bookTx,
          score: 100, // Artificial high score for AI
          matchType: 'AI Match',
          aiReasoning: m.reasoning
        });
      }
    }

    return results;

  } catch (error) {
    console.error("AI Reconciliation failed:", error);
    throw error;
  }
};