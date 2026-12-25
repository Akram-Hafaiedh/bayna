import AuthShell from "@/components/auth/AuthShell"

export default function InviteLayout({ children }: { children: React.ReactNode }) {
    return <AuthShell>{children}</AuthShell>
}
