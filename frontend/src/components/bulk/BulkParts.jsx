import { STATUS_STYLES, STATUS_LABELS } from "@/lib/bulkUI";

export function StatusBadge({ status }) {
  return (
    <span
      className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-medium ${
        STATUS_STYLES[status] ?? "border-border bg-muted text-muted-foreground"
      }`}
    >
      {STATUS_LABELS[status] ?? status}
    </span>
  );
}

// Table of per-row problems. Row numbers match the spreadsheet (header = row 1).
export function IssuesTable({ title, issues }) {
  if (!issues || issues.length === 0) return null;

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">{title}</p>
      <div className="max-h-64 overflow-auto rounded-lg border border-border">
        <table className="w-full text-left text-sm">
          <thead className="sticky top-0 bg-muted text-muted-foreground">
            <tr>
              <th className="w-20 px-3 py-2 font-medium">Row</th>
              <th className="px-3 py-2 font-medium">Problem</th>
            </tr>
          </thead>
          <tbody>
            {issues.map((issue) => (
              <tr key={issue.row} className="border-t border-border/60">
                <td className="px-3 py-2 align-top text-muted-foreground">
                  {issue.row}
                </td>
                <td className="px-3 py-2">
                  <ul className="space-y-0.5">
                    {issue.errors.map((error, index) => (
                      <li key={index}>
                        {error.field && (
                          <code className="mr-1.5 rounded bg-muted px-1.5 py-0.5 text-xs">
                            {error.field}
                          </code>
                        )}
                        {error.message}
                      </li>
                    ))}
                  </ul>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function Stat({ label, value, tone = "" }) {
  return (
    <div className="rounded-lg border border-border p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={`mt-1 text-2xl font-semibold tracking-tight ${tone}`}>
        {value}
      </p>
    </div>
  );
}
