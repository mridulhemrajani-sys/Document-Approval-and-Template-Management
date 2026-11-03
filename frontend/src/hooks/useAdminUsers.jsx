import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  getUsers,
  getPendingUsers,
  approveUser,
  rejectUser,
  updateUserRole,
} from "@/services/users";

// Central place for query keys so invalidation never drifts out of sync.
export const userKeys = {
  all: ["users"],
  list: () => [...userKeys.all, "list"],
  pending: () => [...userKeys.all, "pending"],
};

export function useUsers() {
  return useQuery({ queryKey: userKeys.list(), queryFn: getUsers });
}

export function usePendingUsers() {
  return useQuery({ queryKey: userKeys.pending(), queryFn: getPendingUsers });
}

// Any user mutation can change both lists, so refresh everything under ["users"].
// Returning the promise keeps the mutation "pending" until the refetch finishes.
function useRefreshUsers() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: userKeys.all });
}

export function useApproveUser() {
  const refresh = useRefreshUsers();
  return useMutation({
    mutationFn: ({ id, role }) => approveUser(id, role),
    onSuccess: refresh,
  });
}

export function useRejectUser() {
  const refresh = useRefreshUsers();
  return useMutation({
    mutationFn: (id) => rejectUser(id),
    onSuccess: refresh,
  });
}

export function useUpdateUserRole() {
  const refresh = useRefreshUsers();
  return useMutation({
    mutationFn: ({ id, role }) => updateUserRole(id, role),
    onSuccess: refresh,
  });
}