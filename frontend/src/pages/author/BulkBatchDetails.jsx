import { useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowUpRight,
  CircleCheck,
  CircleX,
  Download,
  FileSpreadsheet,
  RefreshCw,
  Send,
  TriangleAlert,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import { IssuesTable, Stat, StatusBadge } from "@/components/bulk/BulkParts";
import { formatDateTime, triggerDownload } from "@/lib/bulkUI";
import {
  ACTIVE_STATUSES,
  TERMINAL_STATUSES,
  useBatchProgress,
  useBulkBatch,
  useCancelBulk,
  useDiscardBulk,
  useDownloadBulkZip,
  useStartBulk,
  useSubmitBulk,
} from "@/hooks/useBulk";

const HEADLINES = {
  queued: "Waiting for a worker...",
  processing: "Generating documents...",
  cancelling: "Cancelling...",
  completed: "All documents were created",
  completed_with_errors: "Finished with some errors",
  failed: "No documents could be created",
  cancelled: "Cancelled",
};

function formatDocumentStatus(status) {
  return String(status ?? "")
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

// One bulk batch in any state. Everything shown here comes from the server,
// so the page can be left and reopened (or refreshed) at any time.
export default function BulkBatchDetails() {
  const { batchId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();

  // Only known right after an upload; not stored on the server
  const ignoredColumns = location.state?.ignoredColumns ?? [];

  const [notice, setNotice] = useState("");
  const [actionError, setActionError] = useState("");

  const detailQuery = useBulkBatch(batchId);
  const detail = detailQuery.data;

  const startMutation = useStartBulk();
  const discardMutation = useDiscardBulk();
  const cancelMutation = useCancelBulk();
  const submitMutation = useSubmitBulk();
  const zipMutation = useDownloadBulkZip();

  const isActive = Boolean(detail) && ACTIVE_STATUSES.includes(detail.status);
  const { progress, connectionError } = useBatchProgress(
    isActive ? batchId : null,
  );

  // Live numbers while the worker runs, saved numbers otherwise
  const view = isActive && progress ? progress : detail;
  const detailFinal = Boolean(detail) && TERMINAL_STATUSES.includes(detail.status);
  const finishedOk =
    detailFinal &&
    (detail.status === "completed" || detail.status === "completed_with_errors");

  const viewTerminal = Boolean(view) && TERMINAL_STATUSES.includes(view.status);
  const processed = view ? view.created + view.failed : 0;
  const percent =
    view && view.total > 0
      ? Math.min(100, Math.round((processed / view.total) * 100))
      : 0;

  function handleStart() {
    setActionError("");

    startMutation.mutate(batchId, {
      onError: (error) =>
        setActionError(error.message || "Unable to start generation."),
    });
  }

  function handleDiscard() {
    // Either way the person wants to leave this upload behind
    discardMutation.mutate(batchId, {
      onSettled: () => navigate("/author/bulk/new"),
    });
  }

  function handleCancelRun() {
    const confirmed = window.confirm(
      "Cancel this batch? Every document created so far in this batch will be deleted.",
    );

    if (!confirmed) return;

    setActionError("");

    cancelMutation.mutate(batchId, {
      onError: (error) =>
        setActionError(error.message || "Unable to cancel this batch."),
    });
  }

  function handleSubmitAll() {
    const count = detail.draft_count;
    const confirmed = window.confirm(
      `Submit ${count} draft${count === 1 ? "" : "s"} from this batch?`,
    );

    if (!confirmed) return;

    setActionError("");
    setNotice("");

    submitMutation.mutate(batchId, {
      onSuccess: (data) =>
        setNotice(
          `${data.submitted} document${data.submitted === 1 ? "" : "s"} submitted.`,
        ),
      onError: (error) =>
        setActionError(error.message || "Unable to submit the documents."),
    });
  }

  function handleDownloadZip() {
    setActionError("");

    zipMutation.mutate(batchId, {
      onSuccess: (blob) => triggerDownload(blob, `batch-${batchId}.zip`),
      onError: (error) =>
        setActionError(error.message || "Unable to download the ZIP."),
    });
  }

  const backButton = (
    <Button variant="ghost" onClick={() => navigate("/author/bulk")}>
      <ArrowLeft className="mr-2 size-4" />
      All batches
    </Button>
  );

  if (detailQuery.isPending) {
    return (
      <div className="mx-auto flex min-h-48 w-full max-w-3xl flex-col items-center justify-center gap-3 text-muted-foreground">
        <RefreshCw className="size-6 animate-spin" />
        <p className="text-sm">Loading batch...</p>
      </div>
    );
  }

  if (detailQuery.error || !detail) {
    return (
      <div className="mx-auto w-full max-w-3xl space-y-4">
        <div
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive"
        >
          {detailQuery.error?.message || "Batch not found."}
        </div>
        {backButton}
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight">
              Batch #{detail.batch_id}
            </h1>
            {detail.status !== "validated" && (
              <StatusBadge status={view.status} />
            )}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {detail.template_name} v{detail.template_version} ·{" "}
            {formatDateTime(detail.created_at)}
          </p>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Title pattern: <code>{detail.title_pattern}</code>
          </p>
        </div>

        {backButton}
      </div>

      {/* ------------------------------------------------------------ */}
      {/* Uploaded and checked, not started yet                          */}
      {/* ------------------------------------------------------------ */}
      {detail.status === "validated" && (
        <Card>
          <CardHeader>
            <CardTitle>Review before generating</CardTitle>
            <CardDescription>
              Rows with problems are skipped. Nothing has been created yet.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-6">
            <div className="grid gap-3 sm:grid-cols-3">
              <Stat label="Rows in file" value={detail.total_rows} />
              <Stat
                label="Ready to generate"
                value={detail.total}
                tone="text-emerald-400"
              />
              <Stat
                label="Will be skipped"
                value={detail.invalid}
                tone={detail.invalid > 0 ? "text-amber-400" : ""}
              />
            </div>

            {ignoredColumns.length > 0 && (
              <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-400">
                <TriangleAlert className="mt-0.5 size-4 shrink-0" />
                <span>
                  These columns don't match any field and will be ignored:{" "}
                  {ignoredColumns.join(", ")}
                </span>
              </div>
            )}

            <IssuesTable
              title="Rows that will be skipped"
              issues={detail.validation_errors}
            />

            {actionError && (
              <p role="alert" className="text-sm text-destructive">
                {actionError}
              </p>
            )}

            <div className="flex flex-wrap gap-2">
              <Button
                onClick={handleStart}
                disabled={startMutation.isPending || discardMutation.isPending}
              >
                {startMutation.isPending ? (
                  <RefreshCw className="mr-2 size-4 animate-spin" />
                ) : (
                  <FileSpreadsheet className="mr-2 size-4" />
                )}
                Generate {detail.total} document{detail.total === 1 ? "" : "s"}
              </Button>

              <Button
                variant="outline"
                onClick={handleDiscard}
                disabled={startMutation.isPending || discardMutation.isPending}
              >
                Choose a different file
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* ------------------------------------------------------------ */}
      {/* Running or finished                                            */}
      {/* ------------------------------------------------------------ */}
      {detail.status !== "validated" && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              {!viewTerminal && <RefreshCw className="size-4 animate-spin" />}
              {view.status === "completed" && (
                <CircleCheck className="size-5 text-emerald-400" />
              )}
              {view.status === "completed_with_errors" && (
                <TriangleAlert className="size-5 text-amber-400" />
              )}
              {(view.status === "failed" || view.status === "cancelled") && (
                <CircleX className="size-5 text-red-400" />
              )}
              {HEADLINES[view.status] ?? view.status}
            </CardTitle>
            <CardDescription>
              {viewTerminal
                ? view.status === "cancelled"
                  ? "No documents from this batch were kept."
                  : `${view.created} of ${view.total} documents created.`
                : "You can leave this page; generation continues in the background."}
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-6">
            {view.status !== "cancelled" && (
              <div className="space-y-2">
                <div
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={percent}
                  className="h-2.5 w-full overflow-hidden rounded-full bg-muted"
                >
                  <div
                    className={`h-full transition-all duration-300 ${
                      view.failed > 0 ? "bg-amber-400" : "bg-emerald-500"
                    }`}
                    style={{ width: `${percent}%` }}
                  />
                </div>
                <p className="text-sm text-muted-foreground">
                  {view.created} of {view.total} created
                  {view.failed > 0 && `, ${view.failed} failed`}
                  {detail.invalid > 0 && `, ${detail.invalid} skipped`}
                </p>
              </div>
            )}

            {connectionError && !viewTerminal && (
              <p role="alert" className="text-sm text-amber-400">
                Having trouble reaching the server ({connectionError}).
                Retrying...
              </p>
            )}

            <IssuesTable
              title="Rows that failed during generation"
              issues={view.row_errors}
            />
            {viewTerminal && (
              <IssuesTable
                title="Rows skipped during validation"
                issues={detail.validation_errors}
              />
            )}

            {notice && (
              <div
                role="status"
                className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-400"
              >
                {notice}
              </div>
            )}

            {actionError && (
              <p role="alert" className="text-sm text-destructive">
                {actionError}
              </p>
            )}

            <div className="flex flex-wrap gap-2">
              {!viewTerminal && (
                <Button
                  variant="outline"
                  className="text-destructive"
                  onClick={handleCancelRun}
                  disabled={
                    view.status === "cancelling" || cancelMutation.isPending
                  }
                >
                  Cancel batch
                </Button>
              )}

              {finishedOk && (
                <>
                  <Button
                    onClick={handleSubmitAll}
                    disabled={
                      submitMutation.isPending || detail.draft_count === 0
                    }
                  >
                    <Send className="mr-2 size-4" />
                    {submitMutation.isPending
                      ? "Submitting..."
                      : detail.draft_count > 0
                        ? `Submit all (${detail.draft_count})`
                        : "All submitted"}
                  </Button>

                  <Button
                    variant="outline"
                    onClick={handleDownloadZip}
                    disabled={zipMutation.isPending || detail.created === 0}
                  >
                    <Download className="mr-2 size-4" />
                    {zipMutation.isPending ? "Preparing..." : "Download ZIP"}
                  </Button>
                </>
              )}

              {viewTerminal && (
                <Button
                  variant="ghost"
                  onClick={() => navigate("/author/bulk/new")}
                >
                  Start another batch
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* ------------------------------------------------------------ */}
      {/* The batch's documents                                          */}
      {/* ------------------------------------------------------------ */}
      {detailFinal && detail.documents.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Documents in this batch</CardTitle>
            <CardDescription>
              {detail.documents.length} document
              {detail.documents.length === 1 ? "" : "s"}
            </CardDescription>
          </CardHeader>

          <CardContent>
            <div className="max-h-96 overflow-auto rounded-lg border border-border">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 bg-muted text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 font-medium">Document</th>
                    <th className="px-3 py-2 font-medium">Status</th>
                    <th className="px-3 py-2 text-right font-medium">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {detail.documents.map((document) => (
                    <tr
                      key={document.id}
                      className="border-t border-border/60"
                    >
                      <td className="max-w-xs px-3 py-2">
                        <span className="block truncate font-medium">
                          {document.title}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          #{document.id}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-muted-foreground">
                        {formatDocumentStatus(document.status)}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            navigate(`/author/documents/${document.id}`)
                          }
                        >
                          View
                          <ArrowUpRight className="ml-2 size-3.5" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
