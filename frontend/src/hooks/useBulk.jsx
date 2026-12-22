import { useEffect, useState } from "react";
import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import {
  bulkEventsUrl,
  cancelBulkBatch,
  discardBulkBatch,
  downloadBulkZip,
  getBulkBatch,
  listBulkBatches,
  startBulkBatch,
  submitBulkBatch,
  uploadBulkFile,
} from "@/services/bulk";
import { documentKeys } from "@/hooks/useDocuments";

export const TERMINAL_STATUSES = [
  "completed",
  "completed_with_errors",
  "failed",
  "cancelled",
];

// A batch the worker is (or is about to be) busy with
export const ACTIVE_STATUSES = ["queued", "processing", "cancelling"];

export const bulkKeys = {
  all: ["bulk"],
  list: () => [...bulkKeys.all, "list"],
  detail: (id) => [...bulkKeys.all, "detail", String(id)],
};

// History of the author's batches. Refreshes itself while any batch is running.
export function useBulkBatches(options = {}) {
  return useQuery({
    queryKey: bulkKeys.list(),
    queryFn: listBulkBatches,
    refetchInterval: (query) =>
      query.state.data?.some((batch) => ACTIVE_STATUSES.includes(batch.status))
        ? 3000
        : false,
    ...options,
  });
}

// One batch in any state (preview, running or finished) with its documents.
export function useBulkBatch(batchId, options = {}) {
  return useQuery({
    queryKey: bulkKeys.detail(batchId),
    queryFn: () => getBulkBatch(batchId),
    enabled: Boolean(batchId),
    ...options,
  });
}

export function useUploadBulk() {
  return useMutation({
    mutationFn: ({ templateVersionId, file, titlePattern }) =>
      uploadBulkFile(templateVersionId, file, titlePattern),
  });
}

export function useStartBulk() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (batchId) => startBulkBatch(batchId),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: bulkKeys.all }),
  });
}

export function useDiscardBulk() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (batchId) => discardBulkBatch(batchId),
    onSuccess: (_data, batchId) => {
      // The batch no longer exists, so don't refetch it
      queryClient.removeQueries({ queryKey: bulkKeys.detail(batchId) });
      queryClient.invalidateQueries({ queryKey: bulkKeys.list() });
    },
  });
}

// Cancelling removes the batch's documents, so refresh documents as well.
export function useCancelBulk() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (batchId) => cancelBulkBatch(batchId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: bulkKeys.all });
      queryClient.invalidateQueries({ queryKey: documentKeys.all });
    },
  });
}

export function useSubmitBulk() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (batchId) => submitBulkBatch(batchId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: bulkKeys.all });
      queryClient.invalidateQueries({ queryKey: documentKeys.all });
    },
  });
}

export function useDownloadBulkZip() {
  return useMutation({
    mutationFn: (batchId) => downloadBulkZip(batchId),
  });
}

// Live progress for one batch. Uses Server-Sent Events and falls back to
// polling GET /bulk/{id} if the stream cannot be opened or drops.
// Pass null to stay idle. When the batch reaches a final state the saved
// batch data and the document lists are refreshed.
export function useBatchProgress(batchId) {
  const queryClient = useQueryClient();

  // Results are tagged with the batch id so a previous batch never leaks in.
  const [snapshot, setSnapshot] = useState({ id: null, data: null });
  const [failure, setFailure] = useState({ id: null, message: "" });

  useEffect(() => {
    if (!batchId) return undefined;

    let finished = false;
    let source = null;
    let timer = null;

    const finish = () => {
      if (finished) return;
      finished = true;
      source?.close();
      clearInterval(timer);
      queryClient.invalidateQueries({ queryKey: bulkKeys.all });
      queryClient.invalidateQueries({ queryKey: documentKeys.all });
    };

    const publish = (data) => {
      setSnapshot({ id: batchId, data });
      setFailure({ id: null, message: "" });

      if (TERMINAL_STATUSES.includes(data.status)) finish();
    };

    const startPolling = () => {
      if (finished || timer) return;

      const tick = async () => {
        try {
          publish(await getBulkBatch(batchId));
        } catch (error) {
          if (finished) return;

          setFailure({
            id: batchId,
            message: error.message || "Lost connection to the server.",
          });

          // These will not fix themselves, so stop trying
          if ([401, 403, 404].includes(error.status)) finish();
        }
      };

      tick();
      timer = setInterval(tick, 2000);
    };

    source = new EventSource(bulkEventsUrl(batchId), { withCredentials: true });

    source.addEventListener("progress", (event) => {
      try {
        publish(JSON.parse(event.data));
      } catch {
        // Ignore a malformed event; the next one replaces it
      }
    });

    source.addEventListener("done", finish);

    source.onerror = () => {
      if (finished) return;
      source.close();
      startPolling();
    };

    return () => {
      finished = true;
      source?.close();
      clearInterval(timer);
    };
  }, [batchId, queryClient]);

  return {
    progress: snapshot.id === batchId ? snapshot.data : null,
    connectionError: failure.id === batchId ? failure.message : "",
  };
}
