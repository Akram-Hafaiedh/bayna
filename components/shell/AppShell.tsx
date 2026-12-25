// components/shell/AppShell.tsx
// The back-office application shell: fixed 272px sidebar on the left (full height),
// and on the right a column with the WorkspaceBar on top and the scrollable main
// area below. Used by every shop and business page.
//
//   <AppShell sidebar={<BackofficeSidebar .../>} bar={<WorkspaceBar .../>}>
//       {children}
//   </AppShell>
//
// The sidebar slot may return a fragment (the mobile strip + the aside); on small
// screens the shell stacks vertically so the strip lands above the bar.
import type { ReactNode } from "react"

export default function AppShell({
    sidebar,
    bar,
    children,
    contentClassName = "mx-auto w-full max-w-4xl px-4 py-8 sm:max-w-5xl md:max-w-6xl lg:max-w-7xl xl:max-w-screen-xl 2xl:max-w-screen-2xl",
}: {
    sidebar: ReactNode
    bar?: ReactNode
    children: ReactNode
    /** Classes of the centered container inside the scrollable main area */
    contentClassName?: string
}) {
    return (
        <div className="flex h-screen flex-col overflow-hidden min-[720px]:flex-row">
            {sidebar}
            <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                {bar && <div className="shrink-0">{bar}</div>}
                <main className="flex-1 overflow-y-auto bg-[#F1EEE5]">
                    <div className={contentClassName}>{children}</div>
                </main>
            </div>
        </div>
    )
}
