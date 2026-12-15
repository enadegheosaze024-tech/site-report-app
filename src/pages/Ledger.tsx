import { useState, useMemo } from 'react';
import { LedgerEntry } from '@/lib/types';
import { exportLedgerToPDF, exportLedgerToCSV, shareLedgerPDF } from '@/features/cash-ledger/utils/exportLedger';
import { Button } from '@/components/ui/Button';
import { Download, FileText, Share2 } from 'lucide-react';
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';

export default function Ledger() {
  const [entries] = useState<LedgerEntry[]>([]);

  const totals = useMemo(() => ({
    totalIncome: entries.filter(e => e.type === 'INCOME').reduce((sum, e) => sum + e.amount, 0),
    totalExpense: entries.filter(e => e.type === 'EXPENSE').reduce((sum, e) => sum + e.amount, 0),
    netBalance: entries.reduce((sum, e) => e.type === 'INCOME' ? sum + e.amount : sum - e.amount, 0),
  }), [entries]);

  const shortcuts = useMemo(() => ({
    p: () => exportLedgerToPDF(entries, totals),
  }), [entries, totals]);

  useKeyboardShortcuts(shortcuts);

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="flex justify-between items-center mb-8">
        <h1 className="text-3xl font-bold">Private Cash Ledger</h1>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => exportLedgerToCSV(entries)} aria-label="Export Ledger to CSV" className="no-print">
            <Download className="mr-2 h-4 w-4" /> CSV
          </Button>
          <Button onClick={() => exportLedgerToPDF(entries, totals)} aria-label="Export Ledger to PDF" className="no-print">
            <FileText className="mr-2 h-4 w-4" /> PDF
          </Button>
          <Button variant="outline" onClick={() => shareLedgerPDF(entries, totals)} aria-label="Share Ledger PDF" className="no-print">
            <Share2 className="mr-2 h-4 w-4" /> Share
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-4 mb-8">
        <div className="bg-green-50 p-4 rounded-lg border border-green-100">
          <p className="text-sm text-green-600 font-medium">Total Income</p>
          <p className="text-2xl font-bold text-green-700">${totals.totalIncome.toFixed(2)}</p>
        </div>
        <div className="bg-red-50 p-4 rounded-lg border border-red-100">
          <p className="text-sm text-red-600 font-medium">Total Expense</p>
          <p className="text-2xl font-bold text-red-700">${totals.totalExpense.toFixed(2)}</p>
        </div>
        <div className="bg-gray-50 p-4 rounded-lg border border-gray-100">
          <p className="text-sm text-gray-600 font-medium">Net Balance</p>
          <p className="text-2xl font-bold text-gray-700">${totals.netBalance.toFixed(2)}</p>
        </div>
      </div>

      <div className="bg-white rounded-lg shadow overflow-hidden">
        <table className="w-full text-left">
          <thead className="bg-gray-50 border-b">
            <tr>
              <th className="px-6 py-3 font-semibold text-gray-600">Date</th>
              <th className="px-6 py-3 font-semibold text-gray-600">Type</th>
              <th className="px-6 py-3 font-semibold text-gray-600">Category</th>
              <th className="px-6 py-3 font-semibold text-gray-600">Description</th>
              <th className="px-6 py-3 font-semibold text-gray-600 text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            {entries.map(entry => (
              <tr key={entry.id} className="border-b last:border-0 hover:bg-gray-50">
                <td className="px-6 py-4">{entry.entry_date}</td>
                <td className="px-6 py-4">
                  <span className={`px-2 py-1 rounded-full text-xs font-medium ${entry.type === 'INCOME' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                    {entry.type}
                  </span>
                </td>
                <td className="px-6 py-4">{entry.category}</td>
                <td className="px-6 py-4">{entry.description}</td>
                <td className="px-6 py-4 text-right font-mono">${entry.amount.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
