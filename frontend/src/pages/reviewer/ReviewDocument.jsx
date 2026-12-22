import { useState } from "react";
import { Link, useParams } from "react-router-dom";

import {
  useReviewDocument,
  useReviewDecision,
  useDownloadReviewDocument,
} from "@/hooks/useReviews";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

function normalizeStatus(status) {
  return String(status ?? "").toLowerCase().split(".").pop();
}

function formatLabel(value) {
  return String(value)
    .replaceAll("_", " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/^./, (char) => char.toUpperCase());
}

function StatusBadge({ status }) {
  const normalized = normalizeStatus(status);

  const styles = {
    submitted: "border-blue-500/30 bg-blue-500/10 text-blue-400",
    in_review: "border-amber-500/30 bg-amber-500/10 text-amber-400",
    approved: "border-emerald-500/30 bg-emerald-500/10 text-emerald-400",
    rejected: "border-red-500/30 bg-red-500/10 text-red-400",
    changes_requested:
      "border-orange-500/30 bg-orange-500/10 text-orange-400",
  };

  return (
    <span
      className={`inline-flex rounded-full border px-3 py-1 text-xs font-medium capitalize ${
        styles[normalized] ??
        "border-border bg-muted text-muted-foreground"
      }`}
    >
      {formatLabel(normalized || "unknown")}
    </span>
  );
}

function formatValue(value) {
  if (value === null || value === undefined || value === "") {
    return "—";
  }

  if (typeof value === "boolean") {
    return value ? "Yes" : "No";
  }

  if (Array.isArray(value)) {
    return value.map((item) => formatValue(item)).join(", ");
  }

  if (typeof value === "object") {
    return JSON.stringify(value, null, 2);
  }

  return String(value);
}

export default function ReviewDocument() {
  const { documentId } = useParams();

  const documentQuery = useReviewDocument(documentId);
  const decisionMutation = useReviewDecision();
  const downloadMutation = useDownloadReviewDocument();

  const docData = documentQuery.data ?? null;

  const loading = documentQuery.isPending;
  const actionLoading = decisionMutation.isPending;
  const downloading = downloadMutation.isPending;

  const [comment, setComment] = useState("");
  const [actionError, setActionError] = useState("");
  const [success, setSuccess] = useState("");

  const loadError = documentQuery.error
    ? documentQuery.error.message || "Unable to load this document."
    : "";

  const downloadError = downloadMutation.error
    ? downloadMutation.error.message || "Unable to download this document."
    : "";

  const error = actionError || loadError || downloadError;

  function handleAction(decision, successMessage) {
    if (actionLoading) return;

    const trimmedComment = comment.trim();

    if (
      ["request_changes", "reject"].includes(decision) &&
      !trimmedComment
    ) {
      setActionError(
        "Please provide a comment before requesting changes or rejecting the document."
      );
      return;
    }

    const confirmed = window.confirm(
      `Are you sure you want to ${successMessage.toLowerCase()}?`
    );

    if (!confirmed) return;

    setActionError("");
    setSuccess("");

    decisionMutation.mutate(
      {
        decision,
        id: Number(documentId),
        comment: trimmedComment || null,
      },
      {
        onSuccess: () => {
          setSuccess(successMessage);
          setComment("");
        },
        onError: (err) => {
          setActionError(
            err.message || "The review action failed."
          );
        },
      }
    );
  }

  async function handleDownload() {
    if (downloading) return;

    setActionError("");
    setSuccess("");

    try {
      const blob = await downloadMutation.mutateAsync(
        Number(documentId)
      );

      const url = window.URL.createObjectURL(blob);
      const link = window.document.createElement("a");

      const safeTitle = (docData.title || "document")
        .replace(/[<>:"/\\|?*]/g, "_")
        .trim();

      link.href = url;
      link.download = `${safeTitle || "document"}.docx`;

      window.document.body.appendChild(link);
      link.click();
      link.remove();

      window.URL.revokeObjectURL(url);
    } catch (err) {
      setActionError(
        err.message || "Failed to download document."
      );
    }
  }

  if (loading) {
    return (
      <div className="py-12 text-center text-sm text-muted-foreground">
        Loading document...
      </div>
    );
  }

  if (loadError && !docData) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-red-400">{loadError}</p>

        <Button
          variant="outline"
          onClick={() => documentQuery.refetch()}
          disabled={documentQuery.isFetching}
        >
          Try Again
        </Button>

        <Button
          variant="ghost"
          render={<Link to="/reviewer/queue" />}
        >
          Back to queue
        </Button>
      </div>
    );
  }

  if (!docData) return null;

  const status = normalizeStatus(docData.status);
  const canReview = status === "in_review";
  const fields = docData.fields ?? {};

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Page heading */}
      <div>
        <Button
          variant="ghost"
          render={<Link to="/reviewer/queue" />}
          className="mb-3 -ml-3"
        >
          ← Back to review queue
        </Button>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">
              {docData.title}
            </h1>

            <p className="mt-1 text-sm text-muted-foreground">
              Document #{docData.id}
            </p>
          </div>

          <StatusBadge status={docData.status} />
        </div>
      </div>

      {/* Feedback messages */}
      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400">
          {error}
        </div>
      )}

      {success && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-400">
          {success}
        </div>
      )}

      {/* Document information */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Document Information
          </CardTitle>
        </CardHeader>

        <CardContent className="grid gap-5 sm:grid-cols-2">
          <Metadata label="Document ID" value={docData.id} />
          <Metadata label="Author ID" value={docData.author_id} />

          <Metadata
            label="Template Version ID"
            value={docData.template_version_id}
          />

          <Metadata
            label="Status"
            value={formatLabel(status)}
          />
        </CardContent>
      </Card>

      {/* Download document */}
      <Card>
        <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-medium">Generated Document</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Download the completed Word document to review its formatting and content.
            </p>
          </div>

          <Button
            variant="outline"
            onClick={handleDownload}
            disabled={downloading}
          >
            {downloading ? "Downloading..." : "Download DOCX"}
          </Button>
        </CardContent>
      </Card>

      {/* Previous reviewer feedback */}
      {docData.reviewer_comment && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Previous Reviewer Feedback
            </CardTitle>
          </CardHeader>

          <CardContent>
            <p className="whitespace-pre-wrap text-sm text-muted-foreground">
              {docData.reviewer_comment}
            </p>
          </CardContent>
        </Card>
      )}
      {/* Document fields */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Document Content
          </CardTitle>
        </CardHeader>

        <CardContent>
          {Object.keys(fields).length === 0 ? (
            <p className="text-sm text-muted-foreground">
              This document has no saved fields.
            </p>
          ) : (
            <div className="space-y-0 divide-y divide-border">
              {Object.entries(fields).map(([key, value]) => (
                <div
                  key={key}
                  className="grid gap-2 py-4 sm:grid-cols-[200px_1fr]"
                >
                  <p className="text-sm font-medium text-muted-foreground">
                    {formatLabel(key)}
                  </p>

                  <div className="min-w-0 whitespace-pre-wrap break-words text-sm">
                    {typeof value === "object" &&
                    value !== null &&
                    !Array.isArray(value) ? (
                      <pre className="overflow-x-auto rounded-md bg-muted p-3 text-xs">
                        {formatValue(value)}
                      </pre>
                    ) : (
                      formatValue(value)
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Review decision */}
      {canReview ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Review Decision
            </CardTitle>
          </CardHeader>

          <CardContent className="space-y-4">
            <div className="space-y-2">
              <label
                htmlFor="reviewer-comment"
                className="text-sm font-medium"
              >
                Reviewer Comments
              </label>

              <Textarea
                id="reviewer-comment"
                placeholder="Enter your feedback for the author..."
                value={comment}
                onChange={(event) => setComment(event.target.value)}
                rows={4}
                disabled={actionLoading}
              />

              <p className="text-xs text-muted-foreground">
                Required when requesting changes or rejecting. Optional when approving.
              </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <Button
                disabled={actionLoading}
                onClick={() =>
                  handleAction(
                    "approve",
                    "Document approved successfully."
                  )
                }
              >
                {actionLoading ? "Processing..." : "Approve"}
              </Button>

              <Button
                variant="outline"
                disabled={actionLoading}
                onClick={() =>
                  handleAction(
                    "request_changes",
                    "Changes requested successfully."
                  )
                }
              >
                Request Changes
              </Button>

              <Button
                variant="destructive"
                disabled={actionLoading}
                onClick={() =>
                  handleAction(
                    "reject",
                    "Document rejected successfully."
                  )
                }
              >
                Reject
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <p className="text-sm text-muted-foreground">
          This document is no longer awaiting a review decision.
        </p>
      )}
    </div>
  );
}

function Metadata({ label, value }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 break-words text-sm font-medium">
        {value ?? "—"}
      </p>
    </div>
  );
}