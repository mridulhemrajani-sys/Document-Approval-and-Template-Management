// Small helpers shared by the bulk pages.

export const STATUS_LABELS = {
  queued: "Queued",
  processing: "Generating",
  cancelling: "Cancelling",
  completed: "Completed",
  completed_with_errors: "Completed with errors",
  failed: "Failed",
  cancelled: "Cancelled",
};

export const STATUS_STYLES = {
  queued: "border-slate-500/30 bg-slate-500/10 text-slate-300",
  processing: "border-blue-500/30 bg-blue-500/10 text-blue-400",
  cancelling: "border-amber-500/30 bg-amber-500/10 text-amber-400",
  completed: "border-emerald-500/30 bg-emerald-500/10 text-emerald-400",
  completed_with_errors: "border-amber-500/30 bg-amber-500/10 text-amber-400",
  failed: "border-red-500/30 bg-red-500/10 text-red-400",
  cancelled: "border-slate-500/30 bg-slate-500/10 text-slate-400",
};

// The server stores UTC times without a timezone suffix, so add one before
// handing the value to Date or it would be read as local time.
export function formatDateTime(value) {
  if (!value) return "";

  const hasZone = /(Z|[+-]\d{2}:?\d{2})$/.test(value);
  const date = new Date(hasZone ? value : `${value}Z`);

  if (Number.isNaN(date.getTime())) return "";

  return date.toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = window.document.createElement("a");

  link.href = url;
  link.download = filename;
  window.document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
