import { authService } from './auth';
import { TrainPath } from '../../types';

const API_URL = (import.meta as any).env?.VITE_API_URL || 'http://localhost:5050';

// shortcut: native browser download/print only (no pdfjs/jspdf); upgrade to server-side PDF when a real print driver is needed

export type ExportFormat = 'json' | 'csv' | 'pdf';

const downloadBlob = (content: BlobPart, filename: string, mime: string) => {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
};

const trainRow = (t: TrainPath) => [
  t.trainNumber, t.trainName, t.type, t.priority, t.direction || '',
  t.daysOfService?.join('|') ?? '',
  t.stops?.map(s => `${s.stationCode}@${s.arrival}`).join(';') ?? '',
];

const toCSV = (trains: TrainPath[]): string => {
  const header = 'trainNumber,trainName,type,priority,direction,days,stops';
  const escape = (v: string) => (v.includes(',') || v.includes('"') ? `"${v.replace(/"/g, '""')}"` : v);
  const rows = [header, ...trains.map(trainRow).map(r => r.map(v => escape(String(v))).join(','))];
  return rows.join('\n');
};

export const exportService = {
  /** Fetch caution orders for a shift (auth-protected endpoint). */
  async fetchCautionOrders(shift: string): Promise<any[]> {
    const res = await authService.authenticatedFetch(`/api/caution-orders?shift=${shift}`);
    if (!res.ok) throw new Error(`Failed to fetch caution orders (${res.status})`);
    return res.json();
  },

  /** Fetch line blocks for a shift (auth-protected endpoint). */
  async fetchLineBlocks(shift: string): Promise<any[]> {
    const res = await authService.authenticatedFetch(`/api/line-blocks?shift=${shift}`);
    if (!res.ok) throw new Error(`Failed to fetch line blocks (${res.status})`);
    return res.json();
  },

  /** Fetch the assembled shift handover bundle (auth-protected export endpoint). */
  async fetchShiftReport(shift: string, stationCode?: string): Promise<{ cautionOrders: any[]; lineBlocks: any[] }> {
    const qs = stationCode ? `&stationCode=${encodeURIComponent(stationCode)}` : '';
    const res = await authService.authenticatedFetch(`/api/export/shift-report?shift=${shift}${qs}`);
    if (!res.ok) throw new Error(`Shift report unavailable (${res.status})`);
    const data = await res.json();
    return { cautionOrders: data.cautionOrders, lineBlocks: data.lineBlocks };
  },

  exportJSON(trains: TrainPath[], cautionOrders: any[], lineBlocks: any[], shift: string, board: string) {
    const payload = {
      exportedAt: new Date().toISOString(),
      shift,
      board,
      trains: trains.map(t => ({ ...t, stops: t.stops?.map(s => ({ ...s, arrivalTime: s.arrivalTime?.toISOString(), departureTime: s.departureTime?.toISOString() })) })),
      cautionOrders,
      lineBlocks,
    };
    downloadBlob(JSON.stringify(payload, null, 2), `handover_${board}_${shift}.json`, 'application/json');
  },

  exportCSV(trains: TrainPath[]) {
    downloadBlob(toCSV(trains), `trains_${new Date().toISOString().slice(0, 10)}.csv`, 'text/csv');
  },

  /**
   * "PDF" export: serialize the chart SVG into a standalone document and open the
   * native print dialog (browser print-to-PDF). No libraries involved.
   */
  exportPDF(svgEl: SVGSVGElement | null, title: string, extra: { cautionOrders: any[]; lineBlocks: any[] }) {
    if (!svgEl) throw new Error('Chart SVG not ready for export');
    const clone = svgEl.cloneNode(true) as SVGSVGElement;
    const { width, height } = svgEl.getBoundingClientRect();
    clone.setAttribute('width', String(width));
    clone.setAttribute('height', String(height));
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');

    const opsBlock =
      `<pre style="font:11px monospace;white-space:pre-wrap">${
        ['CAUTION ORDERS:', ...extra.cautionOrders.map((c: any) => ` [${c.type}] ${c.stationCode} ${c.section}: ${c.reason}`), 'LINE BLOCKS:', ...extra.lineBlocks.map((b: any) => ` [${b.blockType}/${b.direction}] ${b.section} ${b.startKm}-${b.endKm} km`)].join('\n')
      }</pre>`;

    const doc = `<!DOCTYPE html><html><head><title>${title}</title></head>
      <body style="margin:0">${clone.outerHTML}${opsBlock}</body></html>`;

    const w = window.open('', '_blank', 'width=1024,height=768');
    if (!w) throw new Error('Print window blocked — allow popups to export PDF');
    w.document.write(doc);
    w.document.close();
    w.focus();
    w.print();
  },
};

export default exportService;
