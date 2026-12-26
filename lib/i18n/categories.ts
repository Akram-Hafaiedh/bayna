// lib/i18n/categories.ts
// French and Arabic names of the categories Bayna ships with, by slug. The database only holds the English name
// (and an Arabic one when an admin typed it, which wins). A category added later shows its database name.
import type { AuthLocale } from "@/lib/i18n/auth"

const NAMES: Record<string, { fr: string; ar: string }> = {
    "construction-materials": { fr: "Matériaux de construction", ar: "مواد البناء" },
    "cement-concrete-binders": { fr: "Ciment, béton et liants", ar: "الإسمنت والخرسانة والمواد الرابطة" },
    "reinforcing-steel-metal": { fr: "Fer à béton et produits métalliques", ar: "حديد التسليح والمنتجات المعدنية" },
    "bricks-blocks-masonry": { fr: "Briques, blocs et maçonnerie", ar: "الآجر والطوب والبناء" },
    "sand-gravel-aggregates": { fr: "Sable, gravier et granulats", ar: "الرمل والحصى والركام" },
    "waterproofing-insulation": { fr: "Étanchéité et isolation", ar: "العزل المائي والحراري" },
    "plasterboard-ceilings": { fr: "Plaques de plâtre et faux plafonds", ar: "ألواح الجبس والأسقف المعلقة" },
    "tiles-coverings": { fr: "Carrelage et revêtements", ar: "البلاط والتكسية" },
    "plumbing-sanitary": { fr: "Plomberie et sanitaire", ar: "السباكة والأدوات الصحية" },
    electrical: { fr: "Électricité", ar: "الكهرباء" },
    "paint-decoration": { fr: "Peinture et décoration", ar: "الدهن والديكور" },
    "doors-windows-joinery": { fr: "Portes, fenêtres et menuiserie", ar: "الأبواب والنوافذ والنجارة" },
    "roofing-facade-exterior": { fr: "Toiture, façade et extérieur", ar: "الأسقف والواجهات والخارج" },
    "wood-site-carpentry": { fr: "Bois et charpente de chantier", ar: "الخشب ونجارة الحضائر" },
    "fixings-hardware": { fr: "Fixations et quincaillerie", ar: "أدوات التثبيت والخردوات" },
    "tools-site-equipment": { fr: "Outillage et matériel de chantier", ar: "الأدوات ومعدات الحضائر" },
    "garden-outdoor": { fr: "Jardin et aménagement extérieur", ar: "الحدائق والتهيئة الخارجية" },
    "auto-parts": { fr: "Pièces auto", ar: "قطع غيار السيارات" },
    "auto-electrical-lighting": { fr: "Électricité et éclairage auto", ar: "كهرباء السيارات والإنارة" },
    "auto-engine-timing": { fr: "Moteur et distribution", ar: "المحرك وتوقيته" },
    "auto-oils-fluids": { fr: "Huiles et fluides", ar: "الزيوت والسوائل" },
    "auto-brakes": { fr: "Freinage", ar: "الفرامل" },
    "auto-body-accessories": { fr: "Carrosserie et accessoires", ar: "الهيكل والإكسسوارات" },
    "auto-cooling-heating": { fr: "Refroidissement et chauffage", ar: "التبريد والتدفئة" },
    "auto-suspension-steering": { fr: "Suspension et direction", ar: "التعليق والتوجيه" },
    "auto-clutch-transmission": { fr: "Embrayage et transmission", ar: "القابض ونقل الحركة" },
    "auto-exhaust": { fr: "Échappement", ar: "العادم" },
    "auto-tyres-wheels": { fr: "Pneus et roues", ar: "الإطارات والعجلات" },
    "auto-filters": { fr: "Filtres", ar: "المصافي" },
}

export function categoryName(lang: AuthLocale, c: { slug: string; name: string; nameAr?: string | null }): string {
    if (lang === "en") return c.name
    if (lang === "ar" && c.nameAr) return c.nameAr
    return NAMES[c.slug]?.[lang] ?? c.name
}
