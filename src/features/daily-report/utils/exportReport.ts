import { jsPDF } from 'jspdf';
import { applyPlugin } from 'jspdf-autotable';
import { ReportFormData } from '@/features/daily-report/types';
import { formatDate } from '@/lib/utils';
import {
  distinctMaterialsCount,
  totalEquipmentCount,
  totalHTS,
  distinctStockpileCount,
  distinctWorkItemCount,
} from '@/features/daily-report/utils';

// Initialize autoTable plugin
applyPlugin(jsPDF);

// -------------------------------------------------------------------
// Build PDF document for a daily report.
// -------------------------------------------------------------------
// Generates a jsPDF document containing: project header, all four
// sections (Materials, Equipment, Stockpile, Work), and zero-safe
// totals. Returns the jsPDF instance so callers can either save it
// directly (exportReportToPDF) or share it via navigator.share
// (shareReportPDF).
function buildReportPDF(data: ReportFormData) {
  const doc = new jsPDF();

  // Header
  doc.setFontSize(18);
  doc.text('Daily Site Report', 14, 20);
  doc.setFontSize(12);
  doc.text(`Project: ${data.project_name}`, 14, 30);
  doc.text(`Location: ${data.location}`, 14, 36);
  doc.text(`Report No: ${data.report_no}`, 14, 42);
  doc.text(`Date: ${formatDate(data.report_date)}`, 14, 48);
  doc.text(`Weather: ${data.weather}`, 14, 54);

  // Helper to add table
  const addTable = (title: string, head: string[], body: any[][], startY: number) => {
    doc.setFontSize(14);
    doc.text(title, 14, startY);
    (doc as any).autoTable({
      startY: startY + 5,
      head: [head],
      body: body,
    });
    return (doc as any).lastAutoTable.finalY;
  };

  let y = 65;

  // Materials
  y =
    addTable(
      'Material Deliveries',
      ['Material', 'Unit', 'Qty'],
      data.materials.map(m => [m.material_name, m.unit, m.quantity.toString()]),
      y
    ) + 10;

  // Equipment
  y =
    addTable(
      'Equipment',
      ['ID', 'Category', 'No.', 'HTS (hrs)'],
      data.equipment.map(e => [e.equipment_id, e.category, e.unit_no, e.hts.toString()]),
      y
    ) + 10;

  // Stockpile
  y =
    addTable(
      'Stockpile',
      ['Material', 'Unit', 'Qty'],
      data.stockpile.map(s => [s.material_name, s.unit, s.quantity.toString()]),
      y
    ) + 10;

  // Work
  y =
    addTable(
      'Work Done',
      ['Item No', 'Description', 'Unit', 'Qty'],
      data.work.map(w => [
        w.item_no.toString(),
        w.work_description,
        w.unit,
        w.quantity.toString(),
      ]),
      y
    ) + 10;

  // Totals (zero-safe: empty sections total to 0)
  doc.setFontSize(12);
  doc.text('Totals:', 14, y);
  doc.text(`HTS (hrs): ${totalHTS(data.equipment)}`, 14, y + 7);
  doc.text(`Equipment Count: ${totalEquipmentCount(data.equipment)}`, 14, y + 14);
  doc.text(`Materials Count: ${distinctMaterialsCount(data.materials)}`, 14, y + 21);
  doc.text(`Stockpile Count: ${distinctStockpileCount(data.stockpile)}`, 14, y + 28);
  doc.text(`Work Items Count: ${distinctWorkItemCount(data.work)}`, 14, y + 35);

  return doc;
}

// -------------------------------------------------------------------
// Export: PDF (client-side download)
// -------------------------------------------------------------------
// Generates the PDF and triggers a browser download named
// `report-<report_no>.pdf`. Offline-capable via jsPDF.
export async function exportReportToPDF(data: ReportFormData) {
  console.log('exportReportToPDF triggered');
  const doc = buildReportPDF(data);
  const pdfBlob = await doc.output('blob');
  const url = URL.createObjectURL(pdfBlob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `report-${data.report_no || 'draft'}.pdf`);
  console.log('Triggering download link');
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 100);
}

// -------------------------------------------------------------------
// Export: PDF to Blob (for navigator.share fallback)
// -------------------------------------------------------------------
// Returns the PDF as a Blob so it can be shared via the Web Share API
// on mobile. Falls through to a regular download if sharing is not
// supported or fails.
export async function shareReportPDF(data: ReportFormData) {
  const doc = buildReportPDF(data);
  const pdfBlob = await doc.output('blob');
  const file = new File([pdfBlob], `report-${data.report_no || 'draft'}.pdf`, { type: 'application/pdf' });

  if (typeof navigator !== 'undefined' && 'share' in navigator) {
    try {
      await navigator.share({
        title: `Daily Site Report — ${data.report_no || 'draft'}`,
        text: `Daily Site Report for ${data.project_name || 'project'}`,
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
  link.setAttribute('download', `report-${data.report_no || 'draft'}.pdf`);
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 100);
}

// -------------------------------------------------------------------
// Export: CSV (client-side download)
// -------------------------------------------------------------------
// Flat rows per section: Type, Name/Desc, Unit, Qty/HTS.
// Zero-safe: empty sections yield zero rows (header only).
export function exportReportToCSV(data: ReportFormData) {
  const headers = ['Type', 'Name/Desc', 'Unit', 'Qty/HTS'];
  const rows = [
    ...data.materials.map(m => ['Material', m.material_name, m.unit, m.quantity]),
    ...data.equipment.map(e => ['Equipment', e.equipment_id, 'hrs', e.hts]),
    ...data.stockpile.map(s => ['Stockpile', s.material_name, s.unit, s.quantity]),
    ...data.work.map(w => ['Work', w.work_description, w.unit, w.quantity]),
  ];

  const csvContent = [headers, ...rows].map(e => e.join(',')).join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `report-${data.report_no || 'draft'}.csv`);
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 100);
}
