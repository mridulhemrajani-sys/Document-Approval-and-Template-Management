import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  getDocument,
  getMyDocuments,
  submitDocument,
  updateDocument,
  createDocument,
  downloadDocument,
} from "@/services/document";

export const documentKeys = {
  all: ["documents"],
  mine: () => [...documentKeys.all, "mine"],
  detail: (id) => [...documentKeys.all, "detail", String(id)],
};

export function useMyDocuments(options = {}) {
  return useQuery({
    queryKey: documentKeys.mine(),
    queryFn: async () => {
      const data = await getMyDocuments();

      if (!Array.isArray(data)) {
        throw new Error("Unexpected response from the server.");
      }

      return data;
    },
    ...options,
  });
}

// `options` lets a screen override query behavior (e.g. the edit page turns off focus refetching).
export function useDocument(documentId, options = {}) {
  return useQuery({
    queryKey: documentKeys.detail(documentId),
    queryFn: () => getDocument(documentId),
    enabled: Boolean(documentId),
    ...options,
  });
}

// Both mutations change a document's data/status, so refresh every document query.
// Returning the promise keeps the mutation "pending" until the refetch has finished.
export function useSubmitDocument() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id) => submitDocument(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: documentKeys.all }),
  });
}

export function useUpdateDocument(documentId) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload) => updateDocument(documentId, payload),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: documentKeys.all }),
  });
}

export function useCreateDocument() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ templateVersionId, payload }) => createDocument(templateVersionId, payload),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: documentKeys.all }),
  });
}

export function useDownloadDocument() {
  return useMutation({
    mutationFn: (documentId) => downloadDocument(documentId)
  })
}