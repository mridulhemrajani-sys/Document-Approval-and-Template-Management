import { useNavigate } from "react-router-dom";
import { ArrowUpRight, FileSpreadsheet, Plus, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import { StatusBadge } from "@/components/bulk/BulkParts";
import { formatDateTime } from "@/lib/bulkUI";
import { useBulkBatches } from "@/hooks/useBulk";

// Stable reference so renders don't see a new array while data is undefined.
const EMPTY = [];

export default function BulkBatches() {
  const navigate = useNavigate();

  const batchesQuery = useBulkBatches();

  const batches = batchesQuery.data ?? EMPTY;
  const loading = batchesQuery.isPending;
  const refreshing = batchesQuery.isFetching && !loading;
  const error = batchesQuery.error
    ? batchesQuery.error.message || "Unable to load your batches."
    : "";

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6">
      <div className="flex flex-col gap-4 p-[10px] sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Bulk Batches
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Your bulk generation runs. Open one to download its ZIP, submit its
            documents or review errors.
          </p>
        </div>

        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() => batchesQuery.refetch()}
            disabled={batchesQuery.isFetching}
          >
            <RefreshCw
              className={`mr-2 size-4 ${refreshing ? "animate-spin" : ""}`}
            />
            Refresh
          </Button>
          <Button onClick={() => navigate("/author/bulk/new")}>
            <Plus className="mr-2 size-4" />
            New bulk batch
          </Button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive sm:flex-row sm:items-center sm:justify-between"
        >
          <span>{error}</span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => batchesQuery.refetch()}
            disabled={batchesQuery.isFetching}
          >
            Try again
          </Button>
        </div>
      )}

      <Card className="m-[10px] border-border/70 bg-card">
        <CardHeader>
          <CardTitle className="text-lg">History</CardTitle>
          <p className="text-sm text-muted-foreground">
            {batches.length} batch{batches.length === 1 ? "" : "es"}, newest
            first
          </p>
        </CardHeader>

        <CardContent>
          {loading ? (
            <div className="flex min-h-48 flex-col items-center justify-center gap-3 text-muted-foreground">
              <RefreshCw className="size-6 animate-spin" />
              <p className="text-sm">Loading your batches...</p>
            </div>
          ) : batches.length === 0 && !error ? (
            <div className="flex min-h-64 flex-col items-center justify-center text-center">
              <div className="mb-4 rounded-full bg-muted p-4">
                <FileSpreadsheet className="size-7 text-muted-foreground" />
              </div>
              <h3 className="font-medium">No batches yet</h3>
              <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                Upload a CSV or Excel file to create many documents from one
                template at once.
              </p>
              <Button
                className="mt-4"
                onClick={() => navigate("/author/bulk/new")}
              >
                <Plus className="mr-2 size-4" />
                Start your first batch
              </Button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[800px] text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-muted-foreground">
                    <th className="px-3 py-3 font-medium">Batch</th>
                    <th className="px-3 py-3 font-medium">Template</th>
                    <th className="px-3 py-3 font-medium">Title pattern</th>
                    <th className="px-3 py-3 font-medium">Created</th>
                    <th className="px-3 py-3 font-medium">Status</th>
                    <th className="px-3 py-3 font-medium">Documents</th>
                    <th className="px-3 py-3 text-right font-medium">
                      Actions
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {batches.map((batch) => (
                    <tr
                      key={batch.batch_id}
                      className="border-b border-border/60 transition-colors last:border-0 hover:bg-muted/30"
                    >
                      <td className="px-3 py-4 text-muted-foreground">
                        #{batch.batch_id}
                      </td>

                      <td className="px-3 py-4">
                        <span className="font-medium">
                          {batch.template_name}
                        </span>
                        <span className="ml-1.5 text-muted-foreground">
                          v{batch.template_version}
                        </span>
                      </td>

                      <td className="max-w-xs px-3 py-4">
                        <span className="block truncate text-muted-foreground">
                          {batch.title_pattern}
                        </span>
                      </td>

                      <td className="whitespace-nowrap px-3 py-4 text-muted-foreground">
                        {formatDateTime(batch.created_at)}
                      </td>

                      <td className="px-3 py-4">
                        <StatusBadge status={batch.status} />
                      </td>

                      <td className="px-3 py-4 text-muted-foreground">
                        {batch.status === "cancelled" ? (
                          "None kept"
                        ) : (
                          <>
                            {batch.created} of {batch.total}
                            {batch.failed > 0 && (
                              <span className="text-amber-400">
                                {" "}
                                · {batch.failed} failed
                              </span>
                            )}
                            {batch.invalid > 0 && (
                              <span> · {batch.invalid} skipped</span>
                            )}
                          </>
                        )}
                      </td>

                      <td className="px-3 py-4">
                        <div className="flex justify-end">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() =>
                              navigate(`/author/bulk/${batch.batch_id}`)
                            }
                          >
                            Open
                            <ArrowUpRight className="ml-2 size-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
