import { jsPDF } from 'jspdf';
import { applyPlugin } from 'jspdf-autotable';
import { ReportFormData } from '@/features/daily-report/types';
import { formatDate } from '@/lib/utils';
import cedarsLogo from '@/assets/cedars-logo.png';

// Initialize autoTable plugin
applyPlugin(jsPDF);

// -------------------------------------------------------------------
// Branding Configuration (CEDARS)
// -------------------------------------------------------------------
const BRANDING = {
  companyName: 'CEDARS INTEGRATED ENGINEERING',
  state: 'ABIA STATE',
  reportTitle: 'DAILY REPORT',
};

// -------------------------------------------------------------------
// Build PDF document for a daily report.
// -------------------------------------------------------------------
// Generates a jsPDF document that matches the CEDARS reference layout:
// Structured header table, weather grid, side-by-side materials/equipment,
// stockpile, full-width work items, remark table, and sign-off section.
function buildReportPDF(data: ReportFormData) {
  const doc = new jsPDF('p', 'mm', 'a4');
  console.log('PDF doc created');
  const pageWidth = doc.internal.pageSize.width;
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  console.log('PDF params set');

  // --- 1. HEADER SECTION (Table-based layout matching reference image) ---
  let currentY = 10;

  (doc as any).autoTable({
    startY: currentY,
    margin: { left: margin, right: margin },
    theme: 'grid',
    head: [],
    body: [
      [
        {
          content: `${BRANDING.companyName}\n${BRANDING.state}`,
          styles: { fontStyle: 'bold', fontSize: 8, cellWidth: contentWidth * 0.4 },
        },
        {
          content: '',
          styles: { cellWidth: contentWidth * 0.2, halign: 'center' },
        },
        {
          content: `REPORT NO: ${data.report_no || 'DRAFT'}\nDATE: ${formatDate(data.report_date)}`,
          styles: { fontStyle: 'bold', fontSize: 9, halign: 'right', cellWidth: contentWidth * 0.4 },
        },
      ],
      [
        {
          content: 'CONSTRUCTION OF OWERRINTA ROAD =5.5KM',
          colSpan: 3,
          styles: { fontStyle: 'bold', fontSize: 9 },
        },
      ],
      [
        {
          content: BRANDING.reportTitle,
          colSpan: 3,
          styles: {
            halign: 'center',
            fontStyle: 'bold',
            fontSize: 12,
            fillColor: [240, 240, 240],
            textColor: [0, 0, 0],
          },
        },
      ],
    ],
    styles: { cellPadding: 2, textColor: [0, 0, 0], lineColor: [0, 0, 0], lineWidth: 0.2 },
    didDrawCell: (hookData: any) => {
      // Draw logo in the center cell of the first row
      if (hookData.row.index === 0 && hookData.column.index === 1) {
        try {
          doc.addImage(
            cedarsLogo,
            'PNG',
            hookData.cell.x + (hookData.cell.width - 16) / 2,
            hookData.cell.y + 1,
            16,
            14
          );
        } catch (e) {
          console.error('Failed to add logo to PDF header', e);
        }
      }
    },
  });

  currentY = (doc as any).lastAutoTable.finalY + 6;

  // --- 2. WEATHER SECTION & GRID ---
  (doc as any).autoTable({
    startY: currentY,
    margin: { left: margin, right: margin },
    theme: 'grid',
    head: [['WEATHER CONDITION']],
    body: [[data.weather]],
    styles: { fontSize: 9, halign: 'center', cellPadding: 2 },
    headStyles: { fillColor: [240, 240, 240], textColor: [0, 0, 0], fontStyle: 'bold' },
  });

  currentY = (doc as any).lastAutoTable.finalY + 6;

  // Weather Grid (SUNNY, CLOUDY, WINDY, RAIN) with gray selection fill
  const weathers = ['SUNNY', 'CLOUDY', 'WINDY', 'RAIN'];
  const cellWidth = contentWidth / 4;

  weathers.forEach((w, index) => {
    const isSelected = data.weather === w;
    const gray = isSelected ? 200 : 255;
    doc.setDrawColor(0);
    doc.setFillColor(gray, gray, gray);
    doc.rect(margin + index * cellWidth, currentY, cellWidth, 8, 'FD');
    doc.setFontSize(8);
    doc.setFont('helvetica', isSelected ? 'bold' : 'normal');
    doc.text(w, margin + index * cellWidth + cellWidth / 2, currentY + 5, { align: 'center' });
  });

  currentY += 12;

  // --- 3. MATERIALS & EQUIPMENT (Side-by-side) ---
  const halfWidth = (contentWidth - 5) / 2;

  // Materials (DELIVERY OF MATERIALS)
  (doc as any).autoTable({
    startY: currentY,
    margin: { left: margin },
    tableWidth: halfWidth,
    theme: 'grid',
    head: [['NO.', 'DELIVERY OF MATERIALS', 'UNIT', 'QTY']],
    body: data.materials.map((m, idx) => [idx + 1, m.material_name, m.unit, m.quantity]),
    styles: { fontSize: 8, cellPadding: 1.5 },
    headStyles: { fillColor: [240, 240, 240], textColor: [0, 0, 0] },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
    },
  });

  const materialsY = (doc as any).lastAutoTable.finalY;

  // Equipment (MACHINES & EQUIPMENT)
  (doc as any).autoTable({
    startY: currentY,
    margin: { left: margin + halfWidth + 5 },
    tableWidth: halfWidth,
    theme: 'grid',
    head: [['NO.', 'ID', 'CATEGORY', 'NO.', 'HTS']],
    body: data.equipment.map((e, idx) => [idx + 1, e.equipment_id, e.category, e.unit_no, e.hts]),
    styles: { fontSize: 8, cellPadding: 1.5 },
    headStyles: { fillColor: [240, 240, 240], textColor: [0, 0, 0] },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
    },
  });

  const equipmentY = (doc as any).lastAutoTable.finalY;
  currentY = Math.max(materialsY, equipmentY) + 8;

  // --- 4. STOCKPILE (MATERIAL STOCKPILE) ---
  (doc as any).autoTable({
    startY: currentY,
    margin: { left: margin },
    tableWidth: halfWidth,
    theme: 'grid',
    head: [['NO.', 'MATERIAL STOCKPILE', 'UNIT', 'QTY']],
    body: data.stockpile.map((s, idx) => [idx + 1, s.material_name, s.unit, s.quantity]),
    styles: { fontSize: 8, cellPadding: 1.5 },
    headStyles: { fillColor: [240, 240, 240], textColor: [0, 0, 0] },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
    },
  });

  currentY = (doc as any).lastAutoTable.finalY + 8;

  // --- 5. WORK DONE SECTION (DESCRIPTION OF WORK DONE) ---
  (doc as any).autoTable({
    startY: currentY,
    margin: { left: margin, right: margin },
    theme: 'grid',
    head: [['NO.', 'ITEM', 'DESCRIPTION OF WORK DONE', 'UNIT', 'QTY']],
    body: data.work.map((w, idx) => [idx + 1, w.item_no, w.work_description, w.unit, w.quantity]),
    styles: { fontSize: 8, cellPadding: 2 },
    headStyles: { fillColor: [240, 240, 240], textColor: [0, 0, 0] },
    columnStyles: {
      0: { cellWidth: 12, halign: 'center' },
      1: { cellWidth: 25 },
      2: { cellWidth: 'auto' },
      3: { cellWidth: 20 },
      4: { cellWidth: 20, halign: 'right' },
    },
  });

  currentY = (doc as any).lastAutoTable.finalY + 8;

  // --- 6. REMARK SECTION ---
  (doc as any).autoTable({
    startY: currentY,
    margin: { left: margin, right: margin },
    theme: 'grid',
    head: [['REMARK / NOTES']],
    body: [[data.remark || '—']],
    styles: { fontSize: 8, cellPadding: 2 },
    headStyles: { fillColor: [240, 240, 240], textColor: [0, 0, 0] },
  });

  currentY = (doc as any).lastAutoTable.finalY + 10;

  // --- 7. SIGN-OFF SECTION ---
  if (currentY > doc.internal.pageSize.height - 50) {
    doc.addPage();
    currentY = 20;
  }

  const boxWidth = contentWidth / 2 - 5;
  const boxHeight = 25;

  // Contractor Box
  doc.rect(margin, currentY, boxWidth, boxHeight);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.text('SUBMISSION BY THE CONTRACTOR', margin + 2, currentY + 5);
  doc.setFont('helvetica', 'normal');
  doc.text(`NAME: ${data.contractor_submitted_by || '__________________________'}`, margin + 2, currentY + 13);
  doc.text(`SIGN/DATE: ${data.contractor_submitted_at ? formatDate(data.contractor_submitted_at) : '_____________________'}`, margin + 2, currentY + 20);

  // Engineer Box
  doc.rect(pageWidth - margin - boxWidth, currentY, boxWidth, boxHeight);
  doc.setFont('helvetica', 'bold');
  doc.text('RECEIVED BY THE ENGINEER', pageWidth - margin - boxWidth + 2, currentY + 5);
  doc.setFont('helvetica', 'normal');
  doc.text(`NAME: ${data.engineer_received_by || '__________________________'}`, pageWidth - margin - boxWidth + 2, currentY + 13);
  doc.text(`SIGN/DATE: ${data.engineer_received_at ? formatDate(data.engineer_received_at) : '_____________________'}`, pageWidth - margin - boxWidth + 2, currentY + 20);

  console.log('PDF Build Finished');
  return doc;
}

// -------------------------------------------------------------------
// Export: PDF (client-side download)
// -------------------------------------------------------------------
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
export async function shareReportPDF(data: ReportFormData) {
  const doc = buildReportPDF(data);
  const pdfBlob = await doc.output('blob');
  const file = new File([pdfBlob], `report-${data.report_no || 'draft'}.pdf`, { type: 'application/pdf' });

  const downloadFallback = (message?: string) => {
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
    if (message) alert(message);
  };

  if (typeof navigator !== 'undefined' && 'share' in navigator && navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      if (!navigator.onLine) {
        downloadFallback("You're offline — PDF downloaded instead of sharing.");
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 200));
      await navigator.share({
        files: [file],
        title: `Daily Site Report — ${data.report_no || 'draft'}`,
        text: `Daily Site Report for ${data.project_name || 'project'}`,
      });
      return;
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        // User cancelled the share sheet — no message needed
        return;
      }
      downloadFallback('Share failed — PDF downloaded instead.');
    }
  } else {
    downloadFallback();
  }
}
