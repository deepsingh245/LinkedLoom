import { Suspense } from "react";
import { PostEditor } from "@/components/features/editor/post-editor";

export default function CreatePostPage() {
    // The editor reads ?date= (a day picked in the calendar); useSearchParams needs a Suspense boundary at build time.
    return (
        <div className="h-full flex flex-col space-y-4">
            <Suspense fallback={null}>
                <PostEditor />
            </Suspense>
        </div>
    )
}
