import { useState, useMemo } from 'react';
import { LedgerEntry } from '@/lib/types';
import { exportLedgerToPDF, exportLedgerToCSV, shareLedgerPDF } from '@/features/cash-ledger/utils/exportLedger';
import { Button } from '@/components/ui/Button';
import { Download, FileText, Share2, ArrowUpRight, ArrowDownRight, Wallet } from 'lucide-react';
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';
import { motion } from 'framer-motion';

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
    <div className="min-h-screen bg-slate-50/70 p-4 sm:p-8">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-2xl shadow-sm border border-slate-200/80">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold mb-2">
              Private Ledger Isolation
            </div>
            <h1 className="text-2xl font-bold text-slate-900">Private Cash Ledger</h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Secure, RLS-isolated income and expense tracking for project financials.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={() => exportLedgerToCSV(entries)} aria-label="Export Ledger to CSV" className="no-print rounded-xl text-xs font-semibold">
              <Download className="mr-1.5 h-4 w-4" /> CSV
            </Button>
            <Button onClick={() => exportLedgerToPDF(entries, totals)} aria-label="Export Ledger to PDF" className="no-print rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700">
              <FileText className="mr-1.5 h-4 w-4" /> PDF
            </Button>
            <Button variant="outline" onClick={() => shareLedgerPDF(entries, totals)} aria-label="Share Ledger PDF" className="no-print rounded-xl text-xs font-semibold">
              <Share2 className="mr-1.5 h-4 w-4" /> Share
            </Button>
          </div>
        </div>

        {/* Totals Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm relative overflow-hidden"
          >
            <div className="absolute top-4 right-4 p-2.5 rounded-xl bg-emerald-50 text-emerald-600">
              <ArrowUpRight className="w-5 h-5" />
            </div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Income</p>
            <p className="text-3xl font-bold text-slate-900 mt-2 font-mono">
              ${totals.totalIncome.toFixed(2)}
            </p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 }}
            className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm relative overflow-hidden"
          >
            <div className="absolute top-4 right-4 p-2.5 rounded-xl bg-rose-50 text-rose-600">
              <ArrowDownRight className="w-5 h-5" />
            </div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Expense</p>
            <p className="text-3xl font-bold text-slate-900 mt-2 font-mono">
              ${totals.totalExpense.toFixed(2)}
            </p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm relative overflow-hidden"
          >
            <div className="absolute top-4 right-4 p-2.5 rounded-xl bg-emerald-50 text-emerald-600">
              <Wallet className="w-5 h-5" />
            </div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Net Balance</p>
            <p className={`text-3xl font-bold mt-2 font-mono ${totals.netBalance >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
              ${totals.netBalance.toFixed(2)}
            </p>
          </motion.div>
        </div>

        {/* Ledger Table */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200/80 overflow-hidden">
          <div className="p-4 border-b border-slate-100 font-semibold text-slate-800 text-sm">
            Ledger Entries
          </div>
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50/70 border-b border-slate-200/60">
              <tr>
                <th className="px-6 py-3.5 font-semibold text-slate-600 text-xs uppercase tracking-wider">Date</th>
                <th className="px-6 py-3.5 font-semibold text-slate-600 text-xs uppercase tracking-wider">Type</th>
                <th className="px-6 py-3.5 font-semibold text-slate-600 text-xs uppercase tracking-wider">Category</th>
                <th className="px-6 py-3.5 font-semibold text-slate-600 text-xs uppercase tracking-wider">Description</th>
                <th className="px-6 py-3.5 font-semibold text-slate-600 text-xs uppercase tracking-wider text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {entries.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-slate-400 text-sm">
                    No ledger entries recorded yet.
                  </td>
                </tr>
              ) : (
                entries.map(entry => (
                  <tr key={entry.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="px-6 py-4 text-slate-700 font-medium">{entry.entry_date}</td>
                    <td className="px-6 py-4">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${entry.type === 'INCOME' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                        {entry.type}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-slate-700">{entry.category}</td>
                    <td className="px-6 py-4 text-slate-600">{entry.description}</td>
                    <td className={`px-6 py-4 text-right font-mono font-bold ${entry.type === 'INCOME' ? 'text-emerald-600' : 'text-slate-900'}`}>
                      ${entry.amount.toFixed(2)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
