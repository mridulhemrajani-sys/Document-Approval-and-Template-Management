import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTemplates, useLatestTemplate } from "@/hooks/useTemplates";
import { useCreateDocument } from "@/hooks/useDocuments";
// import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import DynamicDocumentForm from "@/components/document/DynamicDocumentForm";
// import { createDocument } from "@/services/document";
// import { getLatestTemplate, getTemplates } from "@/services/templates";

export default function CreateDocument() {
  const navigate = useNavigate();
  const [selectedTemplateId, setSelectedTemplateId] = useState("");

  const templatesQuery = useTemplates();
  // Focus refetching is off so a version change can't remount the form while someone is typing.
  const latestQuery = useLatestTemplate(selectedTemplateId, { refetchOnWindowFocus: false });
  const createMutation = useCreateDocument();

  const templates = templatesQuery.data ?? [];
  const templateVersion = selectedTemplateId ? latestQuery.data : null;
  const loadingTemplates = templatesQuery.isPending;
  const loadingSchema = Boolean(selectedTemplateId) && latestQuery.isPending;
  const submitting = createMutation.isPending;

  const error =
    createMutation.error?.message ||
    latestQuery.error?.message ||
    templatesQuery.error?.message ||
    "";

  function handleTemplateChange(templateId) {
    setSelectedTemplateId(templateId);
    createMutation.reset(); // drop an old create error when switching templates
  }

  // Rejects on failure so DynamicDocumentForm still sees the error, as before.
  async function handleCreate(payload) {
    if (!templateVersion) {
      throw new Error("Please select a template first.");
    }

    const document = await createMutation.mutateAsync({
      templateVersionId: templateVersion.id,
      payload,
    });

    navigate("/author/documents", {
      state: {
        success: `"${document.title}" was created successfully.`,
        documentId: document.id,
      },
    });
  }
  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Create Document
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Choose a template and fill in the required information.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Choose a template</CardTitle>
          <CardDescription>
            Your document fields will be generated from the latest version.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-6">
          {loadingTemplates ? (
            <p className="text-sm text-muted-foreground">
              Loading templates...
            </p>
          ) : templates.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No templates are currently available.
            </p>
          ) : (
            <Select
              value={selectedTemplateId}
              onValueChange={handleTemplateChange}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select a template" />
              </SelectTrigger>

              <SelectContent>
                {templates.map((template) => (
                  <SelectItem key={template.id} value={String(template.id)}>
                    {template.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          {loadingSchema && (
            <p className="text-sm text-muted-foreground">
              Loading template fields...
            </p>
          )}

          {templateVersion && !loadingSchema && (
            <div className="space-y-4">
              <div className="rounded-lg border border-border p-3">
                <p className="font-medium">
                  {
                    templates.find(
                      (template) => String(template.id) === selectedTemplateId,
                    )?.name
                  }
                </p>
                <p className="text-sm text-muted-foreground">
                  Version {templateVersion.version}
                </p>
              </div>

              <DynamicDocumentForm
                key={templateVersion.id}
                fieldsSchema={templateVersion.fields_schema}
                onSubmit={handleCreate}
                submitting={submitting}
                submitLabel="Create Draft"
              />
            </div>
          )}

          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
