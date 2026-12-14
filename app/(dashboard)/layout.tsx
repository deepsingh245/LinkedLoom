// app/(dashboard)/layout.tsx
import { AuthProvider } from "@/components/providers/auth-provider";
import DashboardLayout from "@/components/layout/Shell";
import { AccountNotices } from "@/components/account/AccountNotices";

export default function Layout({ children }: { children: React.ReactNode }) {
    return (
        <AuthProvider>
            <DashboardLayout>
                {/* Verify-email and LinkedIn-expiry notices, above every app page. */}
                <AccountNotices />
                {children}
            </DashboardLayout>
        </AuthProvider>
    );
}
