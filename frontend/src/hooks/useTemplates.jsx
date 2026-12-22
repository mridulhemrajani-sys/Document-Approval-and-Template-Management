import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  getTemplates,
  getLatestTemplate,
  getTemplateVersions,
  getTemplateVersionById,
  createTemplate,
  createTemplateVersion,
} from "@/services/templates";

export const templateKeys = {
  all: ["templates"],
  list: () => [...templateKeys.all, "list"],
  latest: (templateId) => [...templateKeys.all, "latest", String(templateId)],
  versions: (templateId) => [...templateKeys.all, "versions", String(templateId)],
  version: (versionId) => [...templateKeys.all, "version", String(versionId)],
};

async function fetchTemplates() {
  const data = await getTemplates();
  return Array.isArray(data) ? data : [];
}

export function useTemplates(options = {}) {
  return useQuery({ queryKey: templateKeys.list(), queryFn: fetchTemplates, ...options });
}

// The API has no "get one template" call, so this picks it out of the shared list.
// Resolves to `null` (not an error) when the template isn't in the list.
export function useTemplate(templateId) {
  return useQuery({
    queryKey: templateKeys.list(),
    queryFn: fetchTemplates,
    select: (templates) =>
      templates.find((item) => String(item.id) === String(templateId)) ?? null,
  });
}

export function useLatestTemplate(templateId, options = {}) {
  return useQuery({
    queryKey: templateKeys.latest(templateId),
    queryFn: () => getLatestTemplate(templateId),
    enabled: Boolean(templateId),
    ...options,
  });
}

// Newest version first, so versions[0] is always the latest.
export function useTemplateVersions(templateId) {
  return useQuery({
    queryKey: templateKeys.versions(templateId),
    queryFn: async () => {
      const data = await getTemplateVersions(templateId);
      return Array.isArray(data)
        ? [...data].sort((a, b) => b.version - a.version)
        : [];
    },
    enabled: Boolean(templateId),
  });
}

// A template version is immutable, so it's safe to cache it for a long time.
export function useTemplateVersion(versionId, options = {}) {
  return useQuery({
    queryKey: templateKeys.version(versionId),
    queryFn: () => getTemplateVersionById(versionId),
    enabled: versionId != null,
    staleTime: 5 * 60 * 1000,
    ...options,
  });
}

export function useCreateTemplate() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload) => createTemplate(payload),
    // "all" also refetches the list while its page isn't mounted, so the new template
    // is already there when the admin lands back on it.
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: templateKeys.list(),
        refetchType: "all",
      }),
  });
}

export function useCreateTemplateVersion(templateId) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload) => createTemplateVersion(templateId, payload),
    onSuccess: () =>
      Promise.all([
        // Fresh history before navigating back to it.
        queryClient.invalidateQueries({
          queryKey: templateKeys.versions(templateId),
          refetchType: "all",
        }),
        // Only mark stale; the next screen that needs it refetches on mount.
        queryClient.invalidateQueries({
          queryKey: templateKeys.latest(templateId),
          refetchType: "none",
        }),
      ]),
  });
}