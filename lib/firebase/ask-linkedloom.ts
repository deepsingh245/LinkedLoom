import { httpsCallable } from "firebase/functions";
import { functions } from "../firebase";
import { FirebaseFunctions } from "./functions";
import type { AskTurnRequest, AskTurnResponse } from "@/types/ask-linkedloom";

export const askLinkedLoomTurn = async (request: AskTurnRequest): Promise<AskTurnResponse> => {
  const call = httpsCallable<AskTurnRequest, AskTurnResponse>(functions, FirebaseFunctions.ASK_LINKEDLOOM);
  return (await call(request)).data;
};
