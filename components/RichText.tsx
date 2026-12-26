// components/RichText.tsx
// A translated sentence with links in it: "See the [Privacy policy](/privacy)". Only links inside the site.
import Link from "next/link"

export default function RichText({ text }: { text: string }) {
    return text.split(/(\[[^\]]+\]\(\/[^)\s]*\))/).map((part, i) => {
        const link = part.match(/^\[([^\]]+)\]\((\/[^)\s]*)\)$/)
        return link ? (
            <Link key={i} href={link[2]} className="font-medium text-ink underline underline-offset-2">
                {link[1]}
            </Link>
        ) : (
            part
        )
    })
}
