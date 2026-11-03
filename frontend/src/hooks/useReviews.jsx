import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  getReviewQueue,
  getReviewDocument,
  requestDocumentChanges,
  approveDocument,
  rejectDocument,
} from "@/services/reviews";

export const reviewKeys = {
  all: ["reviews"],
  queue: () => [...reviewKeys.all, "queue"],
  document: (id) => [...reviewKeys.all, "document", String(id)],
};

export function useReviewQueue() {
  return useQuery({
    queryKey: reviewKeys.queue(),
    queryFn: async () => {
      const data = await getReviewQueue();
      return Array.isArray(data) ? data : [];
    },
  });
}

export function useReviewDocument(documentId) {
  return useQuery({
    queryKey: reviewKeys.document(documentId),
    queryFn: () => getReviewDocument(documentId),
    enabled: Boolean(documentId),
  });
}

const DECISIONS = {
  approve: approveDocument,
  request_changes: requestDocumentChanges,
  reject: rejectDocument,
};

// One mutation for all three decisions: decision is "approve" | "request_changes" | "reject".
// A decision changes the document's status and the queue's counts, so refresh everything under ["reviews"].
export function useReviewDecision() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ decision, id }) => DECISIONS[decision](id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: reviewKeys.all }),
  });
}