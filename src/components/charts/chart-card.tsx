"use client";

import { ChartLine, Table2 } from "lucide-react";
import { useState } from "react";

export type TableData = { columns: string[]; rows: string[][] };

/** Karte mit Diagramm und gleichwertiger Tabellenansicht. */
export function ChartCard({
  title,
  subtitle,
  table,
  legend,
  children,
  className = "",
}: {
  title: string;
  subtitle?: string;
  table?: TableData;
  legend?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  const [showTable, setShowTable] = useState(false);
  return (
    <section className={`min-w-0 rounded-[22px] bg-surface p-5 ${className}`}>
      <div className="mb-4 flex items-start justify-between gap-4">
        <div>
          <h2 className="font-semibold">{title}</h2>
          {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
        </div>
        {table && (
          <button
            type="button"
            onClick={() => setShowTable((v) => !v)}
            aria-pressed={showTable}
            aria-label={`${title}: ${showTable ? "Diagramm" : "Tabelle"} anzeigen`}
            title={showTable ? "Diagramm anzeigen" : "Tabelle anzeigen"}
            className="-mt-2 -mr-2 grid size-11 shrink-0 place-items-center rounded-xl text-muted transition-colors hover:bg-raised hover:text-ink"
          >
            {showTable ? <ChartLine size={18} aria-hidden /> : <Table2 size={18} aria-hidden />}
          </button>
        )}
      </div>
      {showTable && table ? (
        <div className="max-h-72 overflow-auto">
          <DataTable {...table} />
        </div>
      ) : (
        <>
          {children}
          {legend && <div className="mt-4">{legend}</div>}
        </>
      )}
    </section>
  );
}

export function DataTable({ columns, rows }: TableData) {
  return (
    <table className="w-full text-left text-sm tabular-nums">
      <thead className="sticky top-0 bg-surface text-xs text-muted">
        <tr>
          {columns.map((c, i) => (
            <th key={c} scope="col" className={`py-2 pr-4 font-normal ${i ? "text-right" : ""}`}>
              {c}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, n) => (
          <tr key={`${n}-${r[0]}`} className="border-t border-line">
            {r.map((cell, i) => (
              <td key={columns[i]} className={`py-2 pr-4 ${i ? "text-right" : "text-muted"}`}>
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
