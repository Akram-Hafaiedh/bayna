import AuthShell from "@/components/auth/AuthShell"

// Onboarding sits outside (auth) on purpose: these steps run after the account
// exists, so the signed-in AuthGate must not bounce the user away.
export default function OnboardingLayout({ children }: { children: React.ReactNode }) {
    return <AuthShell>{children}</AuthShell>
}
