// tests/unit/shared/languages.test.ts
// Every page text exists in the three languages, with the same {placeholders}. Run: npm run test:unit
import { expect, test } from "vitest"
import { PUBLIC_STRINGS, publicT } from "@/lib/i18n/public-pages"
import { STOREFRONT_STRINGS } from "@/lib/i18n/storefront"
import { CONTACT_TOPICS } from "@/lib/contact"
import { COMPARISON_GROUPS, rowLabel } from "@/lib/plans/plans"

const holes = (s: string) => [...s.matchAll(/\{\w+\}|\]\(\/[^)]*\)/g)].map((m) => m[0]).sort()

for (const [name, strings] of Object.entries({ PUBLIC_STRINGS, STOREFRONT_STRINGS })) {
    test(`${name}: nothing is missing in French or Arabic`, () => {
        for (const lang of ["fr", "ar"] as const) {
            expect(Object.keys(strings[lang]).sort()).toEqual(Object.keys(strings.en).sort())
            for (const [key, english] of Object.entries(strings.en)) {
                expect(strings[lang][key], `${lang} ${key}`).toBeTruthy()
                if (english) expect(holes(strings[lang][key]), `${lang} ${key}`).toEqual(holes(english))
            }
        }
    })
}

test("the plan table and the contact topics have their words", () => {
    for (const lang of ["en", "fr", "ar"] as const) {
        for (const g of COMPARISON_GROUPS) for (const key of [g.title, ...g.rows.map((r) => rowLabel(r, lang))]) expect(publicT(lang, key)).not.toMatch(/^plan\./)
        for (const { value } of CONTACT_TOPICS) expect(publicT(lang, `contact.topic.${value}`)).not.toMatch(/^contact\./)
    }
})
