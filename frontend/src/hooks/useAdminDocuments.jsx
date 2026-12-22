import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getSubmittedDocuments, getReviewers, assignDocument } from "@/services/admin";
import { documentKeys } from "./useDocuments";
import { reviewKeys } from "./useReviews";

export const adminKeys = {
  all: ["admin"],
  submitted: () => [...adminKeys.all, "submitted"],
  reviewers: () => [...adminKeys.all, "reviewers"],
};

const toArray = (data) => (Array.isArray(data) ? data : []);

export function useSubmittedDocuments(options = {}) {
  return useQuery({
    queryKey: adminKeys.submitted(),
    queryFn: async () => toArray(await getSubmittedDocuments()),
    ...options,
  });
}

export function useReviewers(options = {}) {
  return useQuery({
    queryKey: adminKeys.reviewers(),
    queryFn: async () => toArray(await getReviewers()),
    ...options,
  });
}

// Assigning removes the document from the submitted list and puts it in a reviewer's
// queue / changes its status for the author, so all three areas are refreshed.
export function useAssignDocument() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ documentId, reviewerId }) => assignDocument(documentId, reviewerId),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: adminKeys.all }),
        queryClient.invalidateQueries({ queryKey: reviewKeys.all }),
        queryClient.invalidateQueries({ queryKey: documentKeys.all }),
      ]),
  });
}