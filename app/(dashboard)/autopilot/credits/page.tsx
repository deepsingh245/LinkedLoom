import { redirect } from "next/navigation";

// Old bookmark: Credits & usage now live under Settings.
export default function Page() {
    redirect("/settings/credits");
}
