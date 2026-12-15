import { jsPDF } from 'jspdf';
import 'jspdf-autotable';
import { LedgerEntry } from '@/lib/types';
import { formatDate } from '@/lib/utils';

export interface LedgerTotals {
  totalIncome: number;
  totalExpense: number;
  netBalance: number;
}

function buildLedgerPDF(entries: LedgerEntry[], totals: LedgerTotals) {
  const doc = new jsPDF();

  doc.setFontSize(18);
  doc.text('Private Cash Ledger', 14, 20);

  doc.setFontSize(12);
  doc.text(`Total Income: ${totals.totalIncome.toFixed(2)}`, 14, 30);
  doc.text(`Total Expense: ${totals.totalExpense.toFixed(2)}`, 14, 36);
  doc.text(`Net Balance: ${totals.netBalance.toFixed(2)}`, 14, 42);

  (doc as any).autoTable({
    startY: 50,
    head: [['Date', 'Type', 'Category', 'Description', 'Amount']],
    body: entries.map(e => [
      formatDate(e.entry_date),
      e.type,
      e.category,
      e.description,
      e.amount.toFixed(2)
    ]),
  });

  return doc;
}

export function exportLedgerToPDF(entries: LedgerEntry[], totals: LedgerTotals) {
  const doc = buildLedgerPDF(entries, totals);
  doc.save('cash-ledger.pdf');
}

export async function shareLedgerPDF(entries: LedgerEntry[], totals: LedgerTotals) {
  const doc = buildLedgerPDF(entries, totals);
  const pdfBlob = await doc.output('blob');
  const file = new File([pdfBlob], 'cash-ledger.pdf', { type: 'application/pdf' });

  if (typeof navigator !== 'undefined' && 'share' in navigator) {
    try {
      await navigator.share({
        title: 'Private Cash Ledger',
        text: 'Private Cash Ledger Export',
        files: [file],
      });
      return;
    } catch {
      // User cancelled or sharing failed — fall through to download.
    }
  }

  // Fallback: regular download.
  const url = URL.createObjectURL(pdfBlob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', 'cash-ledger.pdf');
  link.click();
}

export function exportLedgerToCSV(entries: LedgerEntry[]) {
  const headers = ['Date', 'Type', 'Category', 'Description', 'Amount', 'Payment Method', 'Ref'];
  const rows = entries.map(e => [
    e.entry_date,
    e.type,
    e.category,
    e.description,
    e.amount,
    e.payment_method || '',
    e.reference_no || ''
  ]);

  const csvContent = [headers, ...rows].map(e => e.join(',')).join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', 'cash-ledger.csv');
  link.click();
}
