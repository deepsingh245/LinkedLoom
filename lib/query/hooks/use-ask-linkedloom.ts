import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { queryKeys } from "@/lib/query/query-keys";
import type { AskTurnRequest } from "@/types/ask-linkedloom";

export function useAskLinkedLoom(userId?: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: AskTurnRequest) => api.firebaseService.askLinkedLoomTurn(request),
    onSuccess: (response) => {
      if (response.kind === "created" && userId) {
        queryClient.invalidateQueries({ queryKey: queryKeys.autopilot.all(userId) });
      }
    },
  });
}
