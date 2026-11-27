import React, { useEffect, useMemo, useState } from 'react';
import { AuthUser } from '../services/auth';
import exportService from '../services/export';
import { TrainPath } from '../../types';
import { Conflict } from '../utils/conflictEngine';

type Stage = 'PREPARATION' | 'CONFIRMATION' | 'HANDOFF' | 'ARCHIVE';
const STAGES: Stage[] = ['PREPARATION', 'CONFIRMATION', 'HANDOFF', 'ARCHIVE'];

interface HandoverPanelProps {
  user: AuthUser | null;
  trains: TrainPath[];
  conflicts: Conflict[];
  board: string;
  onClose: () => void;
}

const HandoverPanel: React.FC<HandoverPanelProps> = ({ user, trains, conflicts, board, onClose }) => {
  const [stage, setStage] = useState<Stage>('PREPARATION');
  const [confirmed, setConfirmed] = useState<Record<string, boolean>>({});
  const [archived, setArchived] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [report, setReport] = useState<{ cautionOrders: any[]; lineBlocks: any[] } | null>(null);

  const shift = user?.shift;
  const activeConflicts = useMemo(() => conflicts.filter(c => c.severity === 'critical'), [conflicts]);

  useEffect(() => {
    if (!shift) return;
    exportService.fetchShiftReport(shift).then(setReport).catch(e => setError((e as Error).message));
  }, [shift]);

  if (!user) {
    return (
      <div className="p-6 text-xs text-slate-500 font-bold uppercase">Login to start shift handover</div>
    );
  }

  const conflictKey = (c: Conflict) => `${c.train1}x${c.train2}@${c.location.x.toFixed(0)}`;
  const allAcknowledged = activeConflicts.length === 0 || activeConflicts.every(c => confirmed[conflictKey(c)]);
  const canHandoff = allAcknowledged;

  const doExport = async (fmt: 'json' | 'csv' | 'pdf') => {
    setBusy(true);
    setError('');
    try {
      const ops = report ?? { cautionOrders: [], lineBlocks: [] };
      if (fmt === 'pdf') {
        // shortcut: grab the visible chart SVG from the DOM instead of plumbing a ref through MasterChart
        const svg = document.querySelector('main svg') as SVGSVGElement | null;
        exportService.exportPDF(svg, `Handover ${board} ${shift}`, ops);
      } else if (fmt === 'csv') {
        exportService.exportCSV(trains);
      } else {
        exportService.exportJSON(trains, ops.cautionOrders, ops.lineBlocks, shift, board);
      }
      if (fmt === 'pdf') setArchived(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex h-full">
      {/* Stage rail */}
      <div className="w-24 flex flex-col gap-1 p-3 bg-slate-50 border-r border-slate-200">
        {STAGES.map(s => {
          const idx = STAGES.indexOf(s);
          const active = idx <= STAGES.indexOf(stage) && (s !== 'ARCHIVE' || archived);
          return (
            <button
              key={s}
              disabled={s === 'HANDOFF' ? !canHandoff : s === 'ARCHIVE' ? stage !== 'HANDOFF' : false}
              onClick={() => setStage(s)}
              className={`text-[9px] font-black uppercase tracking-wider px-2 py-2 rounded-lg text-left transition-colors ${
                s === stage ? 'bg-indigo-600 text-white' : active ? 'text-indigo-600 hover:bg-indigo-50' : 'text-slate-300'
              }`}
            >
              {idx + 1}. {s}
            </button>
          );
        })}
      </div>

      {/* Stage body */}
      <div className="flex-1 p-4 overflow-y-auto custom-scrollbar">
        {error && <div className="mb-3 text-[10px] font-bold text-rose-600 bg-rose-50 rounded-lg p-2">{error}</div>}

        {stage === 'PREPARATION' && (
          <div className="space-y-4">
            <h3 className="text-[11px] font-black uppercase tracking-widest text-slate-500">Verify board state</h3>
            <div className="grid grid-cols-2 gap-2 text-[10px] font-bold">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">Active blocks: <span className="text-indigo-600">{report?.lineBlocks.length ?? '…'}</span></div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">Caution orders: <span className="text-amber-600">{report?.cautionOrders.length ?? '…'}</span></div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">Trains on chart: <span className="text-indigo-600">{trains.length}</span></div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">Critical conflicts: <span className="text-rose-600">{activeConflicts.length}</span></div>
            </div>
            <button disabled={!report} onClick={() => setStage('CONFIRMATION')}
              className="w-full py-2.5 bg-indigo-600 text-white font-black text-[10px] uppercase rounded-lg disabled:opacity-40">
              Continue to Confirmation
            </button>
          </div>
        )}

        {stage === 'CONFIRMATION' && (
          <div className="space-y-4">
            <h3 className="text-[11px] font-black uppercase tracking-widest text-slate-500">Acknowledge conflicts</h3>
            {activeConflicts.length === 0 ? (
              <p className="text-xs text-slate-500 font-bold">No critical conflicts on this board.</p>
            ) : (
              activeConflicts.map(c => (
                <label key={conflictKey(c)} className="flex items-start gap-2 p-2 rounded-lg bg-slate-50 border border-slate-200 text-[11px] font-bold cursor-pointer">
                  <input type="checkbox" checked={!!confirmed[conflictKey(c)]}
                    onChange={e => setConfirmed(prev => ({ ...prev, [conflictKey(c)]: e.target.checked }))}
                    className="mt-0.5 accent-indigo-600" />
                  <span>{c.train1} × {c.train2} ({c.type}) — acknowledged</span>
                </label>
              ))
            )}
            <button disabled={!allAcknowledged} onClick={() => setStage('HANDOFF')}
              className="w-full py-2.5 bg-indigo-600 text-white font-black text-[10px] uppercase rounded-lg disabled:opacity-40">
              {allAcknowledged ? 'Continue to Handoff' : `${activeConflicts.filter(c => !confirmed[conflictKey(c)]).length} conflict(s) unacknowledged`}
            </button>
          </div>
        )}

        {stage === 'HANDOFF' && (
          <div className="space-y-3">
            <h3 className="text-[11px] font-black uppercase tracking-widest text-slate-500">Hand to {user.userId} ({user.shift})</h3>
            <div className="flex gap-2">
              <button disabled={busy} onClick={() => doExport('json')} className="flex-1 py-2 bg-slate-800 text-white text-[10px] font-black uppercase rounded-lg disabled:opacity-40">JSON</button>
              <button disabled={busy} onClick={() => doExport('csv')} className="flex-1 py-2 bg-slate-800 text-white text-[10px] font-black uppercase rounded-lg disabled:opacity-40">CSV</button>
              <button disabled={busy || archived} onClick={() => doExport('pdf')} className="flex-1 py-2 bg-indigo-600 text-white text-[10px] font-black uppercase rounded-lg disabled:opacity-40">
                {archived ? 'Archived' : 'Print/PDF'}
              </button>
            </div>
            <button disabled={!archived} onClick={() => setStage('ARCHIVE')}
              className="w-full py-2.5 bg-emerald-600 text-white font-black text-[10px] uppercase rounded-lg disabled:opacity-40">
                {archived ? 'Complete Handover' : 'Export report to continue'}
              </button>
          </div>
        )}

        {stage === 'ARCHIVE' && (
          <div className="text-center py-8 space-y-3">
            <div className="w-12 h-12 mx-auto rounded-full bg-emerald-100 flex items-center justify-center text-2xl">✓</div>
            <p className="text-xs font-black text-slate-700 uppercase">Handover archived for {shift}</p>
            <button onClick={onClose} className="px-4 py-2 bg-slate-800 text-white text-[10px] font-black uppercase rounded-lg">Close</button>
          </div>
        )}
      </div>

      <button onClick={onClose} className="p-3 text-slate-400 hover:text-rose-500 text-lg">✕</button>
    </div>
  );
};

export default HandoverPanel;
