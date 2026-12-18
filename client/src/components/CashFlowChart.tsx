import { useState } from 'react';
import { BarChart3 } from 'lucide-react';
import type { DailyCashFlowPoint } from '../../../shared/types.ts';

interface CashFlowChartProps {
  points: DailyCashFlowPoint[];
  title?: string;
}

export function CashFlowChart({ points, title }: CashFlowChartProps) {
  const [selectedDate, setSelectedDate] = useState<string | null>(
    points[points.length - 1]?.date ?? null
  );

  if (points.length === 0) return null;

  const maxVal = Math.max(
    500,
    ...points.flatMap((p) => [p.inflow_inr, p.expense_inr, p.udhaar_inr])
  );
  const selected = points.find((p) => p.date === selectedDate) ?? points[points.length - 1];

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 print:p-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-teal-800" />
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-teal-950">
            {title || 'Daily Cash-Flow & Cost Spike Timeline'}
          </h3>
        </div>
        <div className="flex items-center gap-3 text-[10px] font-bold text-slate-600">
          <span className="inline-flex items-center gap-1">
            <span
              className="h-2.5 w-2.5 rounded-xs bg-emerald-600"
              style={{ backgroundColor: '#059669' }}
            />{' '}
            Inflow
          </span>
          <span className="inline-flex items-center gap-1">
            <span
              className="h-2.5 w-2.5 rounded-xs bg-amber-500"
              style={{ backgroundColor: '#f59e0b' }}
            />{' '}
            Expense
          </span>
          <span className="inline-flex items-center gap-1">
            <span
              className="h-2.5 w-2.5 rounded-xs bg-rose-500"
              style={{ backgroundColor: '#f43f5e' }}
            />{' '}
            Udhaar
          </span>
        </div>
      </div>

      {/* Responsive SVG Bar Chart */}
      <div className="mt-3 overflow-x-auto print:mt-1.5 print:overflow-visible">
        <div className="flex min-w-[380px] items-end gap-2 pt-3 print:min-w-0 print:gap-1 print:pt-1">
          {points.map((pt) => {
            const inflowH = Math.round((pt.inflow_inr / maxVal) * 96);
            const expenseH = Math.round((pt.expense_inr / maxVal) * 96);
            const udhaarH = Math.round((pt.udhaar_inr / maxVal) * 96);
            const active = selected?.date === pt.date;

            return (
              <button
                key={pt.date}
                type="button"
                onClick={() => setSelectedDate(pt.date)}
                className={`flex flex-1 flex-col items-center rounded-lg px-1.5 py-2 transition print:px-1 print:py-1 ${
                  active ? 'bg-teal-50 ring-1 ring-teal-300' : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex h-24 items-end gap-1 print:h-16">
                  <div
                    style={{
                      height: `${Math.max(pt.inflow_inr > 0 ? 4 : 0, inflowH)}px`,
                      backgroundColor: '#059669',
                    }}
                    className="w-2.5 rounded-t bg-emerald-600 transition-all"
                    title={`Inflow ₹${pt.inflow_inr}`}
                  />
                  <div
                    style={{
                      height: `${Math.max(pt.expense_inr > 0 ? 4 : 0, expenseH)}px`,
                      backgroundColor: '#f59e0b',
                    }}
                    className="w-2.5 rounded-t bg-amber-500 transition-all"
                    title={`Expense ₹${pt.expense_inr}`}
                  />
                  <div
                    style={{
                      height: `${Math.max(pt.udhaar_inr > 0 ? 4 : 0, udhaarH)}px`,
                      backgroundColor: '#f43f5e',
                    }}
                    className="w-2.5 rounded-t bg-rose-500 transition-all"
                    title={`Udhaar ₹${pt.udhaar_inr}`}
                  />
                </div>
                <span className="mt-1.5 font-mono text-[10px] font-bold text-slate-600">
                  {pt.date.slice(5)}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {selected && (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs">
          <span className="font-mono font-bold text-slate-700">{selected.date}</span>
          <div className="flex flex-wrap gap-3 font-mono text-[11px] font-bold">
            <span className="text-emerald-700">
              Inflow: ₹{selected.inflow_inr.toLocaleString('en-IN')}
            </span>
            <span className="text-amber-700">
              Expense: ₹{selected.expense_inr.toLocaleString('en-IN')}
            </span>
            <span className="text-rose-700">
              Udhaar: ₹{selected.udhaar_inr.toLocaleString('en-IN')}
            </span>
            <span className="text-teal-950">
              Net: ₹{selected.net_inr.toLocaleString('en-IN')}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
