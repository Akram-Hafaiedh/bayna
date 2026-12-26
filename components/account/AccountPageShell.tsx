// components/account/AccountPageShell.tsx
// A settings page of the account: the form, with its info cards beside it on a wide screen and below it otherwise.
// The menu and the site header come from the layout.
export default function AccountPageShell({ children }: { children: React.ReactNode }) {
    return <div className="grid items-start gap-8 xl:grid-cols-[minmax(0,1fr)_300px]">{children}</div>
}
