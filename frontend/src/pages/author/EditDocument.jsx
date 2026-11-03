import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import DynamicDocumentForm from "@/components/document/DynamicDocumentForm";
import { useDocument, useUpdateDocument } from "@/hooks/useDocuments";
import { useTemplateVersion } from "@/hooks/useTemplates";

const EDITABLE_STATUSES = ["draft", "changes_requested"];

function normalizeStatus(status) {
  return String(status ?? "")
    .toLowerCase()
    .replaceAll(" ", "_")
    .replaceAll("-", "_");
}

export default function EditDocument() {
  const { documentId } = useParams();
  const navigate = useNavigate();

  // The form only reads its initial values once, so while the user is typing we must
  // never swap the page out for a loader. Background refetches are therefore turned off here.
  const documentQuery = useDocument(documentId, {
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const document = documentQuery.data ?? null;

  const notEditable =
    document !== null &&
    !EDITABLE_STATUSES.includes(normalizeStatus(document.status));

  // Use the exact template version associated with this document.
  const templateQuery = useTemplateVersion(
    notEditable ? undefined : document?.template_version_id,
    { refetchOnWindowFocus: false, refetchOnReconnect: false }
  );
  const templateVersion = templateQuery.data ?? null;

  const updateMutation = useUpdateDocument(documentId);
  const saving = updateMutation.isPending;

  const [actionError, setActionError] = useState("");

  const loadError = notEditable
    ? "This document can no longer be edited in its current status."
    : documentQuery.error
      ? documentQuery.error.message || "Unable to load the document for editing."
      : templateQuery.error
        ? templateQuery.error.message || "Unable to load the document for editing."
        : "";

  // If a cached copy of the document was shown first, wait for the fresh copy before
  // mounting the form, so it never starts from stale values. Once a save is underway the
  // page must stay put while the caches refresh.
  const waitingForFreshDocument =
    documentQuery.isFetching && !updateMutation.isPending && !updateMutation.isSuccess;

  const loading =
    !loadError &&
    (documentQuery.isPending ||
      templateQuery.isPending ||
      waitingForFreshDocument);

  function handleRetry() {
    if (documentQuery.error || notEditable) documentQuery.refetch();
    if (templateQuery.error) templateQuery.refetch();
  }

  async function handleSave(payload) {
    setActionError("");

    try {
      await updateMutation.mutateAsync(payload);

      navigate(`/author/documents/${documentId}`, {
        state: {
          success: "Document updated successfully.",
        },
      });
    } catch (err) {
      setActionError(err.message || "Unable to save your changes.");
      throw err;
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-64 items-center justify-center gap-3 text-muted-foreground">
        <RefreshCw className="size-5 animate-spin" />
        Loading document...
      </div>
    );
  }

  if (loadError || !document || !templateVersion) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <Button
          variant="ghost"
          onClick={() => navigate("/author/documents")}
        >
          <ArrowLeft className="mr-2 size-4" />
          Back to My Documents
        </Button>

        <p
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive"
        >
          {loadError || "Unable to load the document for editing."}
        </p>

        <Button variant="outline" onClick={handleRetry}>
          Try again
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <Button
        variant="ghost"
        onClick={() =>
          navigate(`/author/documents/${documentId}`)
        }
      >
        <ArrowLeft className="mr-2 size-4" />
        Back to Document
      </Button>

      <Card>
        <CardHeader>
          <CardTitle>Edit Document</CardTitle>
          <CardDescription>
            Editing version {templateVersion.version} of the template
            associated with this document.
          </CardDescription>
        </CardHeader>

        <CardContent>
          {actionError && (
            <p
              role="alert"
              className="mb-4 text-sm text-destructive"
            >
              {actionError}
            </p>
          )}

          <DynamicDocumentForm
            key={document.id}
            fieldsSchema={templateVersion.fields_schema}
            initialTitle={document.title}
            initialFields={document.fields ?? {}}
            onSubmit={handleSave}
            submitting={saving}
            submitLabel="Save Changes"
          />
        </CardContent>
      </Card>
    </div>
  );
}