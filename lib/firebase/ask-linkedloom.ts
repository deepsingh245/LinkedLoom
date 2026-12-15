import { httpsCallable } from "firebase/functions";
import { functions } from "../firebase";
import { FirebaseFunctions } from "./functions";
import type { AskConfirmRequest, AskConfirmResponse, AskTurnRequest, AskTurnResponse } from "@/types/ask-linkedloom";

export const askLinkedLoomTurn = async (request: AskTurnRequest): Promise<AskTurnResponse> => {
  const call = httpsCallable<AskTurnRequest, AskTurnResponse>(functions, FirebaseFunctions.ASK_LINKEDLOOM);
  return (await call(request)).data;
};

/** The click behind a confirmation card: runs or cancels the one action the assistant prepared. */
export const confirmAskLinkedLoomAction = async (request: AskConfirmRequest): Promise<AskConfirmResponse> => {
  const call = httpsCallable<AskConfirmRequest, AskConfirmResponse>(functions, FirebaseFunctions.CONFIRM_ASK_LINKEDLOOM_ACTION);
  return (await call(request)).data;
};
