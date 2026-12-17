import { redirect } from "next/navigation"

// Bare /businesses has no business named: hand off to the legacy resolver, which picks the
// person's active business and lands on /businesses/[publicBusinessId].
export default function BusinessesIndex() {
    redirect("/business")
}
