import React from "react";
import type { ProductVariant, TestReport } from "@/types/product";
import { costPerTestedGram } from "@/lib/metrics";
import { formatPricePerGram } from "@/lib/utils";

const RESULT_LABELS: Record<TestReport["result"], string> = {
  pass: "Pass",
  partial: "Partly met",
  fail: "Did not meet",
};

const dateFormat = new Intl.DateTimeFormat("en-IN", {
  month: "short",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});

export interface LabReportPanelProps {
  reports: TestReport[];
  variant: ProductVariant;
}

export const LabReportPanel: React.FC<LabReportPanelProps> = ({ reports, variant }) => {
  const relevant = reports.filter(
    (report) => !report.variant_id || report.variant_id === variant.id
  );

  return (
    <div className="flex flex-col gap-3 p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-[var(--shadow-soft-sm)] font-sans">
      <h3 className="text-xs uppercase tracking-wider text-[var(--text-muted)] font-semibold">
        Lab Reports
      </h3>

      {relevant.length === 0 ? (
        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
          We have no lab report on file for this product. That doesn&apos;t tell you anything either
          way. Everything else on this page comes from the label.
        </p>
      ) : (
        <>
          <ul className="flex flex-col gap-3">
            {relevant.map((report) => {
              const testedCost =
                report.tested_protein_g_per_100g != null
                  ? costPerTestedGram(variant, report.tested_protein_g_per_100g)
                  : null;

              return (
                <li
                  key={report.id}
                  className="flex flex-col gap-1.5 p-4 rounded-xl bg-[var(--bg-surface-subtle)] border border-[var(--border-hairline)]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-bold text-[var(--text-primary)]">
                      {report.source_name}
                    </span>
                    <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-[var(--bg-surface)] text-[var(--text-secondary)] border border-[var(--border-hairline)]">
                      {report.source_type === "independent"
                        ? "Independent test"
                        : "Supplied by the brand"}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-primary)] font-medium">
                    Report&apos;s result:{" "}
                    <span className="font-semibold text-[var(--accent-primary)]">
                      {RESULT_LABELS[report.result]}
                    </span>
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Tested {dateFormat.format(new Date(report.tested_on))}
                    {report.batch_number && (
                      <>
                        {" · Batch "}
                        <span className="font-mono tabular-nums">{report.batch_number}</span>
                      </>
                    )}
                    {report.lab_name && ` · ${report.lab_name}`}
                  </p>
                  {report.tested_protein_g_per_100g != null && (
                    <p className="text-xs text-[var(--text-primary)]">
                      Tested protein:{" "}
                      <span className="font-mono tabular-nums font-semibold">
                        {Number(report.tested_protein_g_per_100g)}g
                      </span>{" "}
                      per <span className="font-mono tabular-nums">100g</span>
                      {testedCost !== null && (
                        <>
                          {" · "}
                          <span className="font-mono tabular-nums font-semibold text-[var(--accent-primary)]">
                            {formatPricePerGram(testedCost)}
                          </span>{" "}
                          on tested protein
                        </>
                      )}
                    </p>
                  )}
                  <a
                    href={report.report_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-semibold text-[var(--accent-primary)] hover:underline w-fit mt-0.5"
                  >
                    View the report ↗
                  </a>
                </li>
              );
            })}
          </ul>
          <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
            A test covers the batch tested, not every pack. Your pack may differ.
          </p>
        </>
      )}
    </div>
  );
};
