import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { queryKeysFor } from "@/lib/ask-linkedloom/session";
import { queryKeys } from "@/lib/query/query-keys";
import type { AskConfirmRequest, AskMutatedDomain, AskTurnRequest } from "@/types/ask-linkedloom";

function useRefreshDomains(userId?: string) {
  const queryClient = useQueryClient();
  return (domains: AskMutatedDomain[] | undefined) => {
    if (!userId) return;
    for (const queryKey of queryKeysFor(userId, domains)) queryClient.invalidateQueries({ queryKey });
  };
}

export function useAskLinkedLoom(userId?: string) {
  const queryClient = useQueryClient();
  const refresh = useRefreshDomains(userId);
  return useMutation({
    mutationFn: (request: AskTurnRequest) => api.firebaseService.askLinkedLoomTurn(request),
    onSuccess: (response) => {
      if (response.kind === "created" && userId) {
        queryClient.invalidateQueries({ queryKey: queryKeys.autopilot.all(userId) });
      }
      refresh(response.mutatedDomains);
    },
  });
}

/** The Confirm / Cancel click on an action card. Refreshes whatever the action changed. */
export function useConfirmAskAction(userId?: string) {
  const refresh = useRefreshDomains(userId);
  return useMutation({
    mutationFn: (request: AskConfirmRequest) => api.firebaseService.confirmAskLinkedLoomAction(request),
    onSuccess: (response) => refresh(response.mutatedDomains),
  });
}
