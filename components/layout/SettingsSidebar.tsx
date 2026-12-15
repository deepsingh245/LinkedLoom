import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import {
    User,
    CreditCard,
    Settings as SettingsIcon,
    Settings,
    LogOut,
} from "lucide-react";
import { useRouter } from "@/lib/use-router";


interface SettingsSidebarProps extends React.HTMLAttributes<HTMLDivElement> { }

export function SettingsSidebar({ className }: SettingsSidebarProps) {
    const pathname = usePathname()
    const router = useRouter()

    const handleLogout = () => {
        localStorage.removeItem('token')
        localStorage.removeItem('user')
        router.push('/login')
    }

    return (
        <div className={cn("w-64 border-r border-border bg-background p-4 flex flex-col h-screen", className)}>
            <div className="flex items-center gap-3 mb-4 px-2">
                <div className="w-8 h-8 rounded-lg bg-linear-to-br from-primary to-primary/80 flex items-center justify-center text-primary-foreground font-bold text-lg shadow-[0_0_15px_rgba(99,212,150,0.3)]">
                    L
                </div>
                <span className="font-display font-semibold text-xl tracking-tight text-foreground">LinkedLoom</span>
            </div>

            <div className="flex-1 space-y-2 mt-4">
                <p className="px-2 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mb-4">Account</p>

                <NavItem href="/settings/profile" active={pathname === "/settings/profile" || pathname === "/settings"} icon={<User className="h-4.5 w-4.5" />}>
                    Profile
                </NavItem>
                {/* <NavItem href="/settings/billing" active={pathname === "/settings/billing"} icon={<CreditCard className="h-4.5 w-4.5" />}>
                    Billing
                </NavItem> */}
                <NavItem href="/settings/preferences" active={pathname === "/settings/preferences"} icon={<SettingsIcon className="h-4.5 w-4.5" />}>
                    Settings
                </NavItem>
            </div>

            <div className="pt-6 border-t border-border mt-auto">
                <NavItem href="/dashboard" active={pathname.startsWith("/dashboard")} icon={<Settings className="h-4.5 w-4.5" />}>
                    Dashboard
                </NavItem>
                <button
                    onClick={handleLogout}
                    className="w-full flex items-center gap-3 px-4 py-3 text-[14px] font-medium rounded-xl text-destructive hover:bg-destructive/10 transition-all duration-200 mt-2"
                >
                    <LogOut className="h-4.5 w-4.5" />
                    Logout
                </button>
            </div>
        </div>
    );
}

function NavItem({ href, icon, children, active }: { href: string; icon: React.ReactNode; children: React.ReactNode; active?: boolean }) {
    return (
        <Link
            href={href}
            className={cn(
                "flex items-center gap-3 px-4 py-3 text-[14px] font-medium rounded-xl transition-all duration-200 group",
                active
                    ? "bg-accent text-foreground shadow-[inset_2px_0_0_var(--color-primary)]"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground"
            )}
        >
            <div className={cn(
                "transition-colors",
                active ? "text-primary" : "text-muted-foreground group-hover:text-primary"
            )}>
                {icon}
            </div>
            {children}
        </Link>
    );
}
