// import { Link, useParams } from "react-router-dom";
// import {
//   useTemplate,
//   useTemplateVersion,
//   useTemplateVersions,
// } from "@/hooks/useTemplates";
// import { Button } from "@/components/ui/button";
// import {
//   Card,
//   CardContent,
//   CardDescription,
//   CardHeader,
//   CardTitle,
// } from "@/components/ui/card";
// import { Badge } from "@/components/ui/badge";
// import {
//   Table,
//   TableBody,
//   TableCell,
//   TableHead,
//   TableHeader,
//   TableRow,
// } from "@/components/ui/table";
// import {
//   ArrowLeft,
//   FileText,
//   GitBranch,
//   Loader2,
// } from "lucide-react";

// export default function TemplateVersionDetails() {
//   const { templateId, versionId } = useParams();

//   const templateQuery = useTemplate(templateId);
//   const versionQuery = useTemplateVersion(versionId);
//   // Only used for the "Latest" badge. If it fails, the page still works without it.
//   const versionsQuery = useTemplateVersions(templateId);

//   const template = templateQuery.data ?? null;
//   const version = versionQuery.data ?? null;
//   const latestVersionId = versionsQuery.data?.[0]?.id ?? null;

//   const loading = templateQuery.isPending || versionQuery.isPending;

//   let error = "";

//   if (templateQuery.error || versionQuery.error) {
//     error =
//       (templateQuery.error ?? versionQuery.error).message ||
//       "Unable to load template version.";
//   } else if (!loading) {
//     if (!template) {
//       error = "Template not found or unavailable.";
//     } else if (
//       String(version.template_id) !== String(templateId) ||
//       String(version.id) !== String(versionId)
//     ) {
//       error = "This version does not belong to the selected template.";
//     }
//   }

//   if (loading) {
//     return (
//       <div className="flex items-center justify-center gap-2 py-20 text-sm text-muted-foreground">
//         <Loader2 className="h-5 w-5 animate-spin" />
//         Loading version details...
//       </div>
//     );
//   }

//   if (error || !version || !template) {
//     return (
//       <div className="mx-auto max-w-4xl space-y-4">
//         <Button variant="ghost" render={<Link to={`/admin/templates/${templateId}/versions`}/>}>
          
//             <ArrowLeft className="mr-2 h-4 w-4" />
//             Back to Version History
          
//         </Button>

//         <Card>
//           <CardContent className="py-8 text-center">
//             <p className="text-sm text-destructive">
//               {error || "Version details could not be loaded."}
//             </p>
//           </CardContent>
//         </Card>
//       </div>
//     );
//   }

//   const fields = Array.isArray(version.fields_schema)
//     ? version.fields_schema
//     : [];

//   const isLatest = latestVersionId === version.id;

//   return (
//     <div className="mx-auto max-w-5xl space-y-6">
//       <div>
//         <Button
//           variant="ghost"
//           size="sm"
//           render={ <Link to={`/admin/templates/${templateId}/versions`}/>}
//           className="mb-3 -ml-3"
//         > 
//             <ArrowLeft className="mr-2 h-4 w-4" />
//             Back to Version History
//         </Button>

//         <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
//           <div>
//             <div className="flex flex-wrap items-center gap-2">
//               <GitBranch className="h-6 w-6 text-muted-foreground" />
//               <h1 className="text-2xl font-bold tracking-tight">
//                 Version {version.version}
//               </h1>

//               <Badge variant={isLatest ? "default" : "secondary"}>
//                 {isLatest ? "Latest" : "Historical"}
//               </Badge>
//             </div>

//             <p className="mt-2 text-sm text-muted-foreground">
//               {template.name} · Version record #{version.id}
//             </p>
//           </div>

//           <Button variant="outline" render={<Link to={`/admin/templates/${templateId}/versions/new`}/>}>
            
//               <GitBranch className="mr-2 h-4 w-4" />
//               Create New Version
//           </Button>
//         </div>
//       </div>

//       <div className="grid gap-4 sm:grid-cols-2">
//         <Card>
//           <CardHeader className="pb-2">
//             <CardDescription>Version Number</CardDescription>
//             <CardTitle className="text-3xl">
//               v{version.version}
//             </CardTitle>
//           </CardHeader>
//         </Card>

//         <Card>
//           <CardHeader className="pb-2">
//             <CardDescription>Schema Fields</CardDescription>
//             <CardTitle className="text-3xl">
//               {fields.length}
//             </CardTitle>
//           </CardHeader>
//         </Card>
//       </div>

//       <Card>
//         <CardHeader>
//           <CardTitle>Version Information</CardTitle>
//           <CardDescription>
//             Metadata associated with this version record.
//           </CardDescription>
//         </CardHeader>

//         <CardContent className="grid gap-5 sm:grid-cols-2">
//           <div className="space-y-1">
//             <p className="text-sm text-muted-foreground">Template</p>
//             <p className="font-medium">{template.name}</p>
//           </div>

//           <div className="space-y-1">
//             <p className="text-sm text-muted-foreground">Version</p>
//             <p className="font-medium">v{version.version}</p>
//           </div>

//           <div className="space-y-1 sm:col-span-2">
//             <p className="text-sm text-muted-foreground">Change Reason</p>
//             <p className="whitespace-pre-wrap">
//               {version.change_reason || "No change reason provided."}
//             </p>
//           </div>

//           <div className="space-y-1">
//             <p className="text-sm text-muted-foreground">
//               Created By (User ID)
//             </p>
//             <p className="font-medium">{version.created_by}</p>
//           </div>

//           <div className="space-y-1">
//             <p className="text-sm text-muted-foreground">
//               Version Record ID
//             </p>
//             <p className="font-mono text-sm">{version.id}</p>
//           </div>
//         </CardContent>
//       </Card>

//       <Card>
//         <CardHeader>
//           <CardTitle>Field Schema</CardTitle>
//           <CardDescription>
//             These are the fields defined for this exact version.
//             Historical schemas are displayed without modification.
//           </CardDescription>
//         </CardHeader>

//         <CardContent>
//           {fields.length === 0 ? (
//             <div className="flex flex-col items-center gap-3 py-10 text-center">
//               <FileText className="h-10 w-10 text-muted-foreground" />
//               <p className="text-sm text-muted-foreground">
//                 This version has no schema fields.
//               </p>
//             </div>
//           ) : (
//             <div className="overflow-x-auto">
//               <Table>
//                 <TableHeader>
//                   <TableRow>
//                     <TableHead>Field Name</TableHead>
//                     <TableHead>Display Label</TableHead>
//                     <TableHead>Type</TableHead>
//                     <TableHead>Required</TableHead>
//                   </TableRow>
//                 </TableHeader>

//                 <TableBody>
//                   {fields.map((field, index) => (
//                     <TableRow key={`${field.name}-${index}`}>
//                       <TableCell className="font-mono text-sm">
//                         {field.name}
//                       </TableCell>

//                       <TableCell className="font-medium">
//                         {field.label}
//                       </TableCell>

//                       <TableCell>
//                         <Badge variant="outline">
//                           {field.type}
//                         </Badge>
//                       </TableCell>

//                       <TableCell>
//                         <Badge
//                           variant={
//                             field.required ? "default" : "secondary"
//                           }
//                         >
//                           {field.required ? "Required" : "Optional"}
//                         </Badge>
//                       </TableCell>
//                     </TableRow>
//                   ))}
//                 </TableBody>
//               </Table>
//             </div>
//           )}
//         </CardContent>
//       </Card>

//       <div className="flex justify-end">
//         <Button variant="outline" render={<Link to={`/admin/templates/${templateId}/versions`}/>}>
          
//             <ArrowLeft className="mr-2 h-4 w-4" />
//             Back to Version History
//         </Button>
//       </div>
//     </div>
//   );
// }

import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";

import {
  useTemplate,
  useTemplateVersion,
  useTemplateVersions,
} from "@/hooks/useTemplates";

import { updateTemplateFields } from "@/services/templates";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import { Badge } from "@/components/ui/badge";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import {
  ArrowLeft,
  FileText,
  GitBranch,
  Loader2,
  Save,
  Settings2,
} from "lucide-react";


const FIELD_TYPES = [
  { value: "string", label: "Text" },
  { value: "integer", label: "Integer" },
  { value: "float", label: "Decimal" },
  { value: "boolean", label: "Yes / No" },
  { value: "date", label: "Date" },
  { value: "dropdown", label: "Dropdown" },
];


function normalizeFields(fields) {
  return fields.map((field) => ({
    ...field,
    options: field.options ?? [],
    optionsInput: (field.options ?? []).join(", "),
  }));
}


export default function TemplateVersionDetails() {
  const { templateId, versionId } = useParams();

  const templateQuery = useTemplate(templateId);
  const versionQuery = useTemplateVersion(versionId);
  const versionsQuery = useTemplateVersions(templateId);

  const template = templateQuery.data ?? null;
  const version = versionQuery.data ?? null;

  const latestVersionId = versionsQuery.data?.[0]?.id ?? null;

  const [fields, setFields] = useState([]);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loading = templateQuery.isPending || versionQuery.isPending;

  // Load editable fields whenever the selected version changes.
  useEffect(() => {
    if (version?.fields_schema) {
      setFields(normalizeFields(version.fields_schema));
    }
  }, [version]);

  const updateMutation = useMutation({
    mutationFn: (payload) =>
      updateTemplateFields(versionId, payload),

    onSuccess: async () => {
      await versionQuery.refetch();

      setSuccess("Field configuration saved successfully.");
      setError("");
    },

    onError: (err) => {
      setError(err.message || "Unable to update field configuration.");
      setSuccess("");
    },
  });

  function updateField(index, key, value) {
    setFields((currentFields) =>
      currentFields.map((field, fieldIndex) =>
        fieldIndex === index
          ? { ...field, [key]: value }
          : field
      )
    );

    setSuccess("");
  }

  const updateDropdownOptions = (fieldName, value) => {
    setFields((current) =>
      current.map((field) =>
        field.name === fieldName ? { ...field, optionsInput: value } : field,
      ),
    );
  };

  function handleSave() {
    setError("");
    setSuccess("");

    const parsedFields = [];

    for (let index = 0; index < fields.length; index++) {
      const field = fields[index];

      if (!field.label.trim()) {
        setError(`Enter a display label for ${field.name}.`);
        return;
      }

      const parsedOptions =
      field.type === "dropdown"
        ? (field.optionsInput ?? "")
            .split(",")
            .map((option) => option.trim())
            .filter(Boolean)
        : [];

      if (
        field.type === "dropdown" &&
        parsedOptions.length === 0
      ) {
        // console.log(field.options)
        setError(`Add at least one option for ${field.name}.`);
        return;
      }

      parsedFields.push({
      name: field.name,
      label: field.label.trim(),
      type: field.type,
      required: field.required,
      ...(field.type === "dropdown" ? { options: parsedOptions } : {}),
    });
  }

    const payload = {
      fields_schema: fields.map((field) => ({
        name: field.name,
        label: field.label.trim(),
        type: field.type,
        required: field.required,
        ...(field.type === "dropdown"
          ? {
              options: (field.optionsInput ?? "")
                .split(",")
                .map((option) => option.trim())
                .filter(Boolean),
            }
          : {}),
      })),
    };

    updateMutation.mutate(payload);
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-20 text-sm text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" />
        Loading version details...
      </div>
    );
  }

  let pageError = "";

  if (templateQuery.error || versionQuery.error) {
    pageError =
      (templateQuery.error ?? versionQuery.error).message ||
      "Unable to load template version.";
  } else if (!template) {
    pageError = "Template not found or unavailable.";
  } else if (!version) {
    pageError = "Template version not found.";
  } else if (
    String(version.template_id) !== String(templateId) ||
    String(version.id) !== String(versionId)
  ) {
    pageError = "This version does not belong to the selected template.";
  }

  if (pageError) {
    return (
      <div className="mx-auto max-w-4xl space-y-4">
        <Button
          variant="ghost"
          render={
            <Link to={`/admin/templates/${templateId}/versions`} />
          }
        >
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Version History
        </Button>

        <Card>
          <CardContent className="py-8 text-center">
            <p className="text-sm text-destructive">
              {pageError}
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const isLatest = latestVersionId === version.id;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Page Header */}
      <div>
        <Button
          variant="ghost"
          size="sm"
          render={
            <Link to={`/admin/templates/${templateId}/versions`} />
          }
          className="mb-3 -ml-3"
        >
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Version History
        </Button>

        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <GitBranch className="h-6 w-6 text-muted-foreground" />

              <h1 className="text-2xl font-bold tracking-tight">
                Version {version.version}
              </h1>

              <Badge variant={isLatest ? "default" : "secondary"}>
                {isLatest ? "Latest" : "Historical"}
              </Badge>
            </div>

            <p className="mt-2 text-sm text-muted-foreground">
              {template.name} · Version record #{version.id}
            </p>
          </div>

          <Button
            variant="outline"
            render={
              <Link to={`/admin/templates/${templateId}/versions/new`} />
            }
          >
            <GitBranch className="mr-2 h-4 w-4" />
            Create New Version
          </Button>
        </div>
      </div>

      {/* Summary */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Version Number</CardDescription>
            <CardTitle className="text-3xl">
              v{version.version}
            </CardTitle>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Schema Fields</CardDescription>
            <CardTitle className="text-3xl">
              {fields.length}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      {/* Version Information */}
      <Card>
        <CardHeader>
          <CardTitle>Version Information</CardTitle>
          <CardDescription>
            Metadata associated with this version.
          </CardDescription>
        </CardHeader>

        <CardContent className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-1">
            <p className="text-sm text-muted-foreground">Template</p>
            <p className="font-medium">{template.name}</p>
          </div>

          <div className="space-y-1">
            <p className="text-sm text-muted-foreground">Version</p>
            <p className="font-medium">v{version.version}</p>
          </div>

          <div className="space-y-1 sm:col-span-2">
            <p className="text-sm text-muted-foreground">Change Reason</p>
            <p className="whitespace-pre-wrap">
              {version.change_reason || "No change reason provided."}
            </p>
          </div>

          <div className="space-y-1">
            <p className="text-sm text-muted-foreground">
              Created By (User ID)
            </p>
            <p className="font-medium">{version.created_by}</p>
          </div>

          <div className="space-y-1">
            <p className="text-sm text-muted-foreground">
              Version Record ID
            </p>
            <p className="font-mono text-sm">{version.id}</p>
          </div>
        </CardContent>
      </Card>

      {/* Field Configuration */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Settings2 className="h-5 w-5 text-muted-foreground" />
            <CardTitle>Field Configuration</CardTitle>
          </div>

          <CardDescription>
            Configure how authors will enter values for each placeholder.
            Placeholder names are taken directly from the Word document
            and cannot be changed here.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-5">
          {fields.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-10 text-center">
              <FileText className="h-10 w-10 text-muted-foreground" />

              <p className="text-sm text-muted-foreground">
                This version has no placeholders.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {fields.map((field, index) => (
                <div
                  key={field.name}
                  className="space-y-4 rounded-lg border bg-muted/20 p-4"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="font-medium">
                      Field {index + 1}
                    </h3>

                    <Badge variant="outline">
                      {field.name}
                    </Badge>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    {/* Placeholder name */}
                    <div className="space-y-2">
                      <Label>Placeholder Name</Label>

                      <Input
                        value={`{{${field.name}}}`}
                        disabled
                        className="font-mono"
                      />

                      <p className="text-xs text-muted-foreground">
                        Cannot be changed because it is defined in the DOCX.
                      </p>
                    </div>
                    {/* Display label */}
                    <div className="space-y-2">
                      <Label htmlFor={`label-${index}`}>
                        Display Label
                      </Label>

                      <Input
                        id={`label-${index}`}
                        value={field.label}
                        onChange={(event) =>
                          updateField(index, "label", event.target.value)
                        }
                        placeholder="Enter display label"
                      />
                    </div>

                    {/* Field type */}
                    <div className="space-y-2">
                      <Label>Input Type</Label>

                      <Select
                        value={field.type}
                        onValueChange={(value) => {
                          updateField(index, "type", value);

                          if (value !== "dropdown") {
                            updateField(index, "options", []);
                          }
                        }}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select field type" />
                        </SelectTrigger>

                        <SelectContent>
                          {FIELD_TYPES.map((type) => (
                            <SelectItem
                              key={type.value}
                              value={type.value}
                            >
                              {type.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    {/* Required */}
                    <div className="flex items-center gap-3 sm:pt-7">
                      <Checkbox
                        id={`required-${index}`}
                        checked={field.required}
                        onCheckedChange={(checked) =>
                          updateField(index, "required", checked === true)
                        }
                      />

                      <Label
                        htmlFor={`required-${index}`}
                        className="cursor-pointer"
                      >
                        Required field
                      </Label>
                    </div>
                  </div>

                  {/* Dropdown options */}
                  {field.type === "dropdown" && (
                    <div className="space-y-2">
                      <Label htmlFor={`options-${index}`}>
                        Dropdown Options
                      </Label>

                      <Input
                        id={`options-${index}`}
                        value={field.optionsInput ?? ""}
                        onChange={(e) =>
                          updateDropdownOptions(field.name, e.target.value)
                        }
                        placeholder="Engineering, HR, Finance"
                      />

                      <p className="text-xs text-muted-foreground">
                        Separate options using commas.
                      </p>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
            >
              {error}
            </div>
          )}

          {success && (
            <div
              role="status"
              className="rounded-md border border-green-500/30 bg-green-500/10 p-3 text-sm text-green-600"
            >
              {success}
            </div>
          )}

          <div className="flex justify-end">
            <Button
              onClick={handleSave}
              disabled={updateMutation.isPending || fields.length === 0}
            >
              {updateMutation.isPending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Save className="mr-2 h-4 w-4" />
              )}

              {updateMutation.isPending
                ? "Saving..."
                : "Save Configuration"}
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button
          variant="outline"
          render={
            <Link to={`/admin/templates/${templateId}/versions`} />
          }
        >
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Version History
        </Button>
      </div>
    </div>
  );
}