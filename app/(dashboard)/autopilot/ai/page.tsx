import { redirect } from "next/navigation";

// Old bookmark: AI keys now live under Settings.
export default function Page() {
    redirect("/settings/ai-keys");
}
