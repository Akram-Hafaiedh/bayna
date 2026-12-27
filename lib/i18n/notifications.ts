// lib/i18n/notifications.ts
// The words of every notification, in the three languages. A notification is stored with its type and what it is about
// (`data`), and put into words when it is read, so it follows the reader's language. Pure (unit tested).
import type { AccountLocale } from "@/lib/i18n/account"

export type NotificationData = Record<string, string | number>
type Text = { title: string; body: string | null }
type Words = (d: NotificationData) => Text

const only = (title: string, body: string | null = null): Text => ({ title, body })
const dt = (total: string | number) => `${String(total).replace(".", ",")} DT`

/** The platform team is stored under its English name (STAFF_PLACE in lib/access/staff-actions.ts). */
const place = (v: string | number, team: string) => (v === "the Bayna team" ? team : String(v))

const UNITS: Record<"fr" | "ar", Record<string, string>> = {
    fr: { PIECE: "pièce", BAG: "sac", BOX: "boîte", KILOGRAM: "kg", METER: "m", SQUARE_METER: "m²", CUBIC_METER: "m³", TON: "tonne", ROLL: "rouleau", LITER: "L", OTHER: "autre" },
    ar: { PIECE: "قطعة", BAG: "كيس", BOX: "علبة", KILOGRAM: "كغ", METER: "م", SQUARE_METER: "م²", CUBIC_METER: "م³", TON: "طن", ROLL: "لفة", LITER: "ل", OTHER: "وحدة أخرى" },
}

const en: Record<string, Words> = {
    "account.support.viewed": () => only("Bayna support looked at your account", "A member of our team viewed your account to help you. They could only look; nothing was changed."),
    "account.deletion.cancelled": () => only("Account deletion cancelled", "You signed in again, so your account will not be deleted."),
    "account.password.changed": () => only("Your password was changed", "If this was not you, reset your password now."),
    "account.two_factor.on": () => only("Two-step verification is on", "Signing in now asks for a code from your authenticator app."),
    "account.two_factor.off": () => only("Two-step verification is off", "If this was not you, change your password now."),
    "account.recovery.used": (d) => only("A recovery code was used to sign in", `Recovery codes left: ${d.left}. If this was not you, change your password now.`),
    "shop.application.approved": () => only("Your shop was approved", "You can now add products and manage your shop."),
    "shop.application.rejected": () => only("Your application was not approved", "You can review your details and apply again."),
    "shop.profile.reviewed": () => only("Your profile changes were reviewed", "An admin checked your shop name and location. Nothing more to do."),
    "catalog.unit.changed": (d) =>
        only(
            `Price check needed: ${d.itemName}`,
            `${d.reason}. Confirm the price of ${d.count} product${d.count === 1 ? "" : "s"}; until then ${d.count === 1 ? "it is" : "they are"} left out of comparison.`
        ),
    "stock.low": (d) => only(`Low stock: ${d.product}`, `${d.warehouse} holds ${d.quantity}, at or below its reorder point of ${d.reorderPoint}.`),
    "stock.out": (d) => only(`Out of stock: ${d.product}`, "No warehouse holds any more of it."),
    "team.member.joined": (d) => only(`${d.who} joined ${d.where}`, `They now work there as ${d.role}.`),
    "team.member.role_changed": (d) => only(`Your role in ${d.where} changed`, `You are now: ${d.role}.`),
    "team.member.suspended": (d) => only(`Your access to ${d.where} was suspended`, "You cannot work in it until an owner or manager reinstates you."),
    "team.member.reinstated": (d) => only(`Your access to ${d.where} is back`),
    "team.member.removed": (d) => only(`You were removed from ${d.where}`),
    "order.received": (d) => only(`New order ${d.number}`, "A customer ordered from your shop. Accept or decline it before it expires."),
    "order.cancelled": (d) => only(`Order ${d.number} was cancelled`, "The buyer cancelled it. If you had accepted it, its stock is back."),
    "order.placed": (d) => only(`Order ${d.number} placed`, `Total ${dt(d.total)}. The shops will confirm their part soon.`),
    "order.accepted": (d) => only(`${d.shop} accepted order ${d.number}`),
    "order.declined": (d) => only(`${d.shop} could not take order ${d.number}`, "You can order the same items from another shop."),
    "order.ready": (d) => only(`${d.shop} says order ${d.number} is ready`),
    "order.completed": (d) => only(`${d.shop} completed order ${d.number}`),
}

const frPlace = (d: NotificationData) => place(d.where, "l'équipe Bayna")
const fr: Record<string, Words> = {
    "account.support.viewed": () => only("L'assistance Bayna a consulté votre compte", "Un membre de notre équipe a consulté votre compte pour vous aider. Il pouvait seulement regarder ; rien n'a été modifié."),
    "account.deletion.cancelled": () => only("Suppression du compte annulée", "Vous vous êtes reconnecté, votre compte ne sera donc pas supprimé."),
    "account.password.changed": () => only("Votre mot de passe a été modifié", "Si ce n'était pas vous, réinitialisez votre mot de passe maintenant."),
    "account.two_factor.on": () => only("La vérification en deux étapes est activée", "La connexion demande désormais un code de votre application d'authentification."),
    "account.two_factor.off": () => only("La vérification en deux étapes est désactivée", "Si ce n'était pas vous, changez votre mot de passe maintenant."),
    "account.recovery.used": (d) => only("Un code de récupération a servi à se connecter", `Codes restants : ${d.left}. Si ce n'était pas vous, changez votre mot de passe maintenant.`),
    "shop.application.approved": () => only("Votre boutique a été approuvée", "Vous pouvez maintenant ajouter des produits et gérer votre boutique."),
    "shop.application.rejected": () => only("Votre demande n'a pas été approuvée", "Vous pouvez revoir vos informations et refaire une demande."),
    "shop.profile.reviewed": () => only("Les modifications de votre profil ont été vérifiées", "Un administrateur a vérifié le nom et l'emplacement de votre boutique. Rien d'autre à faire."),
    "catalog.unit.changed": (d) =>
        only(
            `Prix à vérifier : ${d.itemName}`,
            `${d.from && d.to ? `L'unité est passée de « ${UNITS.fr[d.from] ?? d.from} » à « ${UNITS.fr[d.to] ?? d.to} »` : "L'unité a changé"}. Confirmez le prix de ${d.count} produit${Number(d.count) > 1 ? "s" : ""} ; en attendant, ${Number(d.count) > 1 ? "ils sont exclus" : "il est exclu"} de la comparaison.`
        ),
    "stock.low": (d) => only(`Stock faible : ${d.product}`, `${d.warehouse} : ${d.quantity} en stock, pour un seuil de réapprovisionnement de ${d.reorderPoint}.`),
    "stock.out": (d) => only(`Rupture de stock : ${d.product}`, "Il n'en reste dans aucun entrepôt."),
    "team.member.joined": (d) => only(`${d.who} a rejoint ${frPlace(d)}`, `Rôle : ${d.role}.`),
    "team.member.role_changed": (d) => only(`Votre rôle a changé : ${frPlace(d)}`, `Nouveau rôle : ${d.role}.`),
    "team.member.suspended": (d) => only(`Votre accès a été suspendu : ${frPlace(d)}`, "Vous ne pouvez plus y travailler tant qu'un propriétaire ou un gérant ne vous a pas réintégré."),
    "team.member.reinstated": (d) => only(`Votre accès est rétabli : ${frPlace(d)}`),
    "team.member.removed": (d) => only(`Vous avez été retiré de l'équipe : ${frPlace(d)}`),
    "order.received": (d) => only(`Nouvelle commande ${d.number}`, "Un client a commandé dans votre boutique. Acceptez ou refusez avant l'expiration."),
    "order.cancelled": (d) => only(`Commande ${d.number} annulée`, "L'acheteur l'a annulée. Si vous l'aviez acceptée, le stock est rétabli."),
    "order.placed": (d) => only(`Commande ${d.number} envoyée`, `Total ${dt(d.total)}. Les boutiques confirmeront bientôt leur partie.`),
    "order.accepted": (d) => only(`${d.shop} a accepté la commande ${d.number}`),
    "order.declined": (d) => only(`${d.shop} n'a pas pu prendre la commande ${d.number}`, "Vous pouvez commander les mêmes articles dans une autre boutique."),
    "order.ready": (d) => only(`${d.shop} : la commande ${d.number} est prête`),
    "order.completed": (d) => only(`${d.shop} a terminé la commande ${d.number}`),
}

const arPlace = (d: NotificationData) => place(d.where, "فريق بينا")
const ar: Record<string, Words> = {
    "account.support.viewed": () => only("اطّلع دعم بينا على حسابك", "اطّلع أحد أعضاء فريقنا على حسابك لمساعدتك. كان بإمكانه المشاهدة فقط ولم يتغيّر شيء."),
    "account.deletion.cancelled": () => only("أُلغي حذف الحساب", "سجّلت الدخول من جديد، لذلك لن يُحذف حسابك."),
    "account.password.changed": () => only("تم تغيير كلمة المرور", "إن لم تكن أنت، فأعد تعيين كلمة المرور الآن."),
    "account.two_factor.on": () => only("التحقق بخطوتين مفعّل", "يطلب تسجيل الدخول الآن رمزًا من تطبيق المصادقة."),
    "account.two_factor.off": () => only("التحقق بخطوتين معطّل", "إن لم تكن أنت، فغيّر كلمة المرور الآن."),
    "account.recovery.used": (d) => only("استُخدم رمز استرداد لتسجيل الدخول", `الرموز المتبقية: ${d.left}. إن لم تكن أنت، فغيّر كلمة المرور الآن.`),
    "shop.application.approved": () => only("تمت الموافقة على متجرك", "يمكنك الآن إضافة المنتجات وإدارة متجرك."),
    "shop.application.rejected": () => only("لم تتم الموافقة على طلبك", "يمكنك مراجعة بياناتك وتقديم الطلب من جديد."),
    "shop.profile.reviewed": () => only("تمت مراجعة تعديلات ملفك", "راجع أحد المشرفين اسم متجرك وموقعه. لا شيء آخر مطلوب."),
    "catalog.unit.changed": (d) =>
        only(
            `سعر يحتاج إلى مراجعة: ${d.itemName}`,
            `${d.from && d.to ? `تغيّرت الوحدة من «${UNITS.ar[d.from] ?? d.from}» إلى «${UNITS.ar[d.to] ?? d.to}»` : "تغيّرت الوحدة"}. أكّد السعر (عدد المنتجات: ${d.count})، وإلى ذلك الحين تبقى خارج المقارنة.`
        ),
    "stock.low": (d) => only(`مخزون منخفض: ${d.product}`, `${d.warehouse}: المتوفر ${d.quantity}، وحدّ إعادة الطلب ${d.reorderPoint}.`),
    "stock.out": (d) => only(`نفد المخزون: ${d.product}`, "لم يبقَ منه شيء في أي مستودع."),
    "team.member.joined": (d) => only(`انضم ${d.who} إلى ${arPlace(d)}`, `الدور: ${d.role}.`),
    "team.member.role_changed": (d) => only(`تغيّر دورك في ${arPlace(d)}`, `دورك الآن: ${d.role}.`),
    "team.member.suspended": (d) => only(`عُلّق وصولك إلى ${arPlace(d)}`, "لا يمكنك العمل فيه حتى يعيدك أحد المالكين أو المديرين."),
    "team.member.reinstated": (d) => only(`عاد وصولك إلى ${arPlace(d)}`),
    "team.member.removed": (d) => only(`تمت إزالتك من ${arPlace(d)}`),
    "order.received": (d) => only(`طلب جديد ${d.number}`, "طلب أحد العملاء من متجرك. اقبله أو ارفضه قبل انتهاء المهلة."),
    "order.cancelled": (d) => only(`أُلغي الطلب ${d.number}`, "ألغاه المشتري. إن كنت قد قبلته فقد عاد مخزونه."),
    "order.placed": (d) => only(`أُرسل الطلب ${d.number}`, `المجموع ${dt(d.total)}. ستؤكد المتاجر أجزاءها قريبًا.`),
    "order.accepted": (d) => only(`قبل ${d.shop} الطلب ${d.number}`),
    "order.declined": (d) => only(`تعذّر على ${d.shop} قبول الطلب ${d.number}`, "يمكنك طلب المنتجات نفسها من متجر آخر."),
    "order.ready": (d) => only(`${d.shop}: الطلب ${d.number} جاهز`),
    "order.completed": (d) => only(`أكمل ${d.shop} الطلب ${d.number}`),
}

export const NOTIFICATION_WORDS: Record<AccountLocale, Record<string, Words>> = { en, fr, ar }

/** The English text, stored with the notification. */
export const englishText = (type: string, data: NotificationData = {}): Text => en[type](data)

/** What the reader sees. Rows saved before `data` existed, and unknown types, keep the text they were stored with. */
export function notificationText(lang: AccountLocale, row: { type: string; title: string; body: string | null; data: unknown }): Text {
    const words = NOTIFICATION_WORDS[lang]?.[row.type]
    if (!words || !row.data || typeof row.data !== "object" || Array.isArray(row.data)) return { title: row.title, body: row.body }
    return words(row.data as NotificationData)
}
