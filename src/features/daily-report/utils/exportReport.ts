import { jsPDF } from 'jspdf';
import { applyPlugin } from 'jspdf-autotable';
import { ReportFormData } from '@/features/daily-report/types';
import { formatDate } from '@/lib/utils';
import {
  distinctMaterialsCount,
  totalEquipmentCount,
  totalHTS,
  distinctWorkItemCount,
} from '@/features/daily-report/utils';
import cedarsLogo from '@/assets/cedars-logo.png';

// Initialize autoTable plugin
applyPlugin(jsPDF);

// -------------------------------------------------------------------
// Branding Configuration (CEDARS)
// -------------------------------------------------------------------
const BRANDING = {
  companyName: 'CEDARS INTEGRATED ENGINEERING',
  state: 'ABIA STATE',
  reportTitle: 'DAILY SITE REPORT',
};

// -------------------------------------------------------------------
// Build PDF document for a daily report.
// -------------------------------------------------------------------
// Generates a jsPDF document that matches the CEDARS reference layout:
// Structured header, weather grid, side-by-side materials/equipment,
// full-width work items, and sign-off section.
function buildReportPDF(data: ReportFormData) {
  const doc = new jsPDF('p', 'mm', 'a4');
  console.log('PDF doc created');
  const pageWidth = doc.internal.pageSize.width;
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  console.log('PDF params set');

  // --- 1. HEADER SECTION ---
  // Top border/box for header
  doc.setDrawColor(0);
  doc.setLineWidth(0.5);
  doc.rect(margin, 10, contentWidth, 30);
  console.log('Header box drawn');

  // Logo Area (Left)
  try {
    console.log('Attempting to add logo');
    doc.addImage(cedarsLogo, 'PNG', margin + 2, 12, 25, 26);
    console.log('Logo added');
  } catch (e) {
    console.error('Failed to load logo', e);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.text('CEDARS', margin + 5, 22);
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.text('INTEGRATED ENGINEERING', margin + 5, 26);
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text(BRANDING.state, margin + 30, 22);

  // Report Title (Middle)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(BRANDING.reportTitle, pageWidth / 2, 25, { align: 'center' });

  // Report Info (Right)
  doc.setFontSize(10);
  doc.text(`REPORT NO: ${data.report_no || 'DRAFT'}`, pageWidth - margin - 5, 20, { align: 'right' });
  doc.text(`DATE: ${formatDate(data.report_date)}`, pageWidth - margin - 5, 28, { align: 'right' });

  // --- 2. PROJECT INFO SECTION ---
  let currentY = 45;

  (doc as any).autoTable({
    startY: currentY,
    margin: { left: margin, right: margin },
    theme: 'grid',
    head: [],
    body: [
      ['PROJECT:', data.project_name],
      ['LOCATION:', data.location],
      ['CONTRACTOR:', 'CEDARS INTEGRATED ENGINEERING LTD'],
    ],
    styles: { fontSize: 9, cellPadding: 2 },
    columnStyles: {
      0: { cellWidth: 30, fontStyle: 'bold' },
      1: { cellWidth: 'auto' },
    },
  });

  currentY = (doc as any).lastAutoTable.finalY + 5;

  // --- 3. WEATHER SECTION ---
  (doc as any).autoTable({
    startY: currentY,
    margin: { left: margin, right: margin },
    theme: 'grid',
    head: [['WEATHER CONDITION']],
    body: [[data.weather]],
    styles: { fontSize: 9, halign: 'center', cellPadding: 2 },
    headStyles: { fillColor: [240, 240, 240], textColor: [0, 0, 0], fontStyle: 'bold' },
  });

  currentY = (doc as any).lastAutoTable.finalY + 10;

  // Weather Grid
  const weathers = ['SUNNY', 'CLOUDY', 'WINDY', 'RAIN'];
  const cellWidth = contentWidth / 4;

  weathers.forEach((w, index) => {
    doc.setDrawColor(0);
    doc.setFillColor(data.weather === w ? ( [200, 200, 200] as any ) : ( [255, 255, 255] as any ));
    doc.rect(margin + (index * cellWidth), currentY, cellWidth, 10, 'FD');
    doc.setFontSize(8);
    doc.text(w, margin + (index * cellWidth) + (cellWidth / 2), currentY + 6, { align: 'center' });
  });

  currentY += 15;

  // --- 4. MATERIALS & EQUIPMENT (Side-by-side if possible, or sequential) ---
  // To match the CEDARS reference better, we'll use autoTable for each.
  // We'll use half width for Materials/Stockpile and Equipment to mimic the grid look.

  const halfWidth = (contentWidth - 5) / 2;
  console.log('Building Material/Equip tables');

  // Materials
  (doc as any).autoTable({
    startY: currentY,
    margin: { left: margin },
    tableWidth: halfWidth,
    theme: 'grid',
    head: [['MATERIALS DELIVERED', 'UNIT', 'QTY']],
    body: data.materials.map(m => [m.material_name, m.unit, m.quantity]),
    styles: { fontSize: 8, cellPadding: 1.5 },
    headStyles: { fillColor: [240, 240, 240], textColor: [0, 0, 0] },
  });
  console.log('Material table drawn');

  const materialsY = (doc as any).lastAutoTable.finalY;

  // Equipment (next to materials)
  (doc as any).autoTable({
    startY: currentY,
    margin: { left: margin + halfWidth + 5 },
    tableWidth: halfWidth,
    theme: 'grid',
    head: [['EQUIPMENT ON SITE', 'NO.', 'HTS']],
    body: data.equipment.map(e => [`${e.category} (${e.equipment_id})`, e.unit_no, e.hts]),
    styles: { fontSize: 8, cellPadding: 1.5 },
    headStyles: { fillColor: [240, 240, 240], textColor: [0, 0, 0] },
  });
  console.log('Equipment table drawn');

  const equipmentY = (doc as any).lastAutoTable.finalY;
  currentY = Math.max(materialsY, equipmentY) + 10;
  console.log('Material/Equip done, drawing Stockpile');

  // Stockpile
  (doc as any).autoTable({
    startY: currentY,
    margin: { left: margin },
    tableWidth: halfWidth,
    theme: 'grid',
    head: [['STOCKPILE ON SITE', 'UNIT', 'QTY']],
    body: data.stockpile.map(s => [s.material_name, s.unit, s.quantity]),
    styles: { fontSize: 8, cellPadding: 1.5 },
    headStyles: { fillColor: [240, 240, 240], textColor: [0, 0, 0] },
  });
  console.log('Stockpile drawn');

  currentY = (doc as any).lastAutoTable.finalY + 10;
  console.log('Drawing Work Done section');
  // --- 5. WORK DONE SECTION (Full Width) ---
  (doc as any).autoTable({
    startY: currentY,
    margin: { left: margin, right: margin },
    theme: 'grid',
    head: [['ITEM NO.', 'DESCRIPTION OF WORK DONE', 'UNIT', 'QTY']],
    body: data.work.map(w => [w.item_no, w.work_description, w.unit, w.quantity]),
    styles: { fontSize: 8, cellPadding: 2 },
    headStyles: { fillColor: [240, 240, 240], textColor: [0, 0, 0] },
    columnStyles: {
      0: { cellWidth: 20 },
      1: { cellWidth: 'auto' },
      2: { cellWidth: 20 },
      3: { cellWidth: 20 },
    },
  });
  console.log('Work Done section drawn');

  currentY = (doc as any).lastAutoTable.finalY + 10;

  // --- 6. TOTALS & SIGN-OFF ---
  // Ensure enough space for sign-off, else add page
  if (currentY > doc.internal.pageSize.height - 60) {
    doc.addPage();
    currentY = 20;
  }

  // Summary Counts
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text('SUMMARY:', margin, currentY);
  doc.setFont('helvetica', 'normal');
  doc.text(`Total HTS: ${totalHTS(data.equipment)} hrs | Equipment: ${totalEquipmentCount(data.equipment)} | Materials: ${distinctMaterialsCount(data.materials)} | Work Items: ${distinctWorkItemCount(data.work)}`, margin, currentY + 5);

  currentY += 15;

  // Sign-off boxes
  const boxWidth = contentWidth / 2 - 5;
  const boxHeight = 25;

  // Contractor Box
  doc.rect(margin, currentY, boxWidth, boxHeight);
  doc.setFontSize(8);
  doc.text('CONTRACTOR\'S REPRESENTATIVE:', margin + 2, currentY + 5);
  doc.text('NAME: __________________________', margin + 2, currentY + 15);
  doc.text('SIGN/DATE: _____________________', margin + 2, currentY + 22);

  // Engineer Box
  doc.rect(pageWidth - margin - boxWidth, currentY, boxWidth, boxHeight);
  doc.text('RESIDENT ENGINEER / REPRESENTATIVE:', pageWidth - margin - boxWidth + 2, currentY + 5);
  doc.text('NAME: __________________________', pageWidth - margin - boxWidth + 2, currentY + 15);
  doc.text('SIGN/DATE: _____________________', pageWidth - margin - boxWidth + 2, currentY + 22);
  console.log('PDF Build Finished');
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
  link.style.display = 'none';
  link.setAttribute('href', url);
  link.setAttribute('download', `report-${data.report_no || 'draft'}.pdf`);
  console.log('Triggering download link');
  document.body.appendChild(link);
  link.click();
  setTimeout(() => {
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, 5000);
}

// -------------------------------------------------------------------
// Export: PDF (share via navigator.share, fallback to download)
// -------------------------------------------------------------------
// Generates the PDF and attempts to share it via the Web Share API.
// Falls through to a regular download if sharing is not supported,
// fails, or is cancelled.
export async function shareReportPDF(data: ReportFormData) {
  const doc = buildReportPDF(data);
  const pdfBlob = await doc.output('blob');
  const file = new File([pdfBlob], `report-${data.report_no || 'draft'}.pdf`, { type: 'application/pdf' });

  // Web Share API requires a secure context (HTTPS or localhost) and
  // user activation.
  if (typeof navigator !== 'undefined' && 'share' in navigator && navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      // Small delay to ensure event loop handling
      await new Promise(resolve => setTimeout(resolve, 200));
      await navigator.share({
        files: [file],
        title: `Daily Site Report — ${data.report_no || 'draft'}`,
        text: `Daily Site Report for ${data.project_name || 'project'}`,
      });
      return;
    } catch (err) {
      console.error('Sharing failed:', err);
      // Fall through to download if sharing fails or is aborted.
    }
  }

  // Fallback: regular download.
  const url = URL.createObjectURL(pdfBlob);
  const link = document.createElement('a');
  link.style.display = 'none';
  link.setAttribute('href', url);
  link.setAttribute('download', `report-${data.report_no || 'draft'}.pdf`);
  document.body.appendChild(link);
  link.click();
  setTimeout(() => {
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, 5000);
}

// -------------------------------------------------------------------
// CSV Export Helper: Shared row construction for uniformity.
// -------------------------------------------------------------------
function buildCSVRows(data: ReportFormData): string[][] {
  const headers = ['Report No', 'Project', 'Date', 'Weather', 'Location', 'Remark', 'Type', 'Name/Desc', 'Unit', 'Qty/HTS'];


  const metadataRow = [
    data.report_no || '', data.project_name || '', data.report_date || '', data.weather || '',
    data.location || '', data.remark || '', '', '', '', ''
  ];

  const contentRows = [
    ...data.materials.map(m => ['', '', '', '', '', '', 'Material', m.material_name, m.unit, String(m.quantity ?? '')]),
    ...data.equipment.map(e => ['', '', '', '', '', '', 'Equipment', e.equipment_id, 'hrs', String(e.hts ?? '')]),
    ...data.stockpile.map(s => ['', '', '', '', '', '', 'Stockpile', s.material_name, s.unit, String(s.quantity ?? '')]),
    ...data.work.map(w => ['', '', '', '', '', '', 'Work', w.work_description, w.unit, String(w.quantity ?? '')]),
  ];

  return [headers, metadataRow, ...contentRows];
}

// -------------------------------------------------------------------
// Export: CSV (client-side download)
// -------------------------------------------------------------------
// Uses buildCSVRows for consistent 10-column formatting.
export async function exportReportToCSV(data: ReportFormData) {
  const rows = buildCSVRows(data);
  const csvContent = rows.map(r => r.map(c => `"${c.replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.style.display = 'none';
  link.setAttribute('href', url);
  link.setAttribute('download', `report-${data.report_no || 'draft'}.csv`);
  document.body.appendChild(link);
  link.click();
  // Wait longer to ensure the download starts in headless environments
  await new Promise(resolve => setTimeout(resolve, 500));
  URL.revokeObjectURL(url);
}

// -------------------------------------------------------------------
// Export: CSV (share via navigator.share, fallback to download)
// -------------------------------------------------------------------
// Uses buildCSVRows for consistent 10-column formatting.
export async function shareReportCSV(data: ReportFormData) {
  const rows = buildCSVRows(data);
  const csvContent = rows.map(r => r.map(c => `"${c.replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const file = new File([blob], `report-${data.report_no || 'draft'}.csv`, { type: 'text/csv' });


  // Web Share API requires a secure context (HTTPS or localhost) and
  // user activation.
  if (typeof navigator !== 'undefined' && 'share' in navigator && navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      // Small delay to ensure event loop handling
      await new Promise(resolve => setTimeout(resolve, 200));
      await navigator.share({
        files: [file],
        title: `Daily Site Report — ${data.report_no || 'draft'}`,
        text: `Daily Site Report for ${data.project_name || 'project'}`,
      });
      return;
    } catch (err) {
      console.error('Sharing failed:', err);
      // Fall through to download if sharing fails or is aborted.
    }
  }

  // Fallback: regular download.
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.style.display = 'none';
  link.setAttribute('href', url);
  link.setAttribute('download', `report-${data.report_no || 'draft'}.csv`);
  document.body.appendChild(link);
  link.click();
  setTimeout(() => {
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, 5000);
}
