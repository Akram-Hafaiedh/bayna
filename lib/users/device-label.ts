// lib/users/device-label.ts
// "Chrome on Windows" from a browser's User-Agent. Pure (unit tested). A guess to help people recognise their own
// devices, never something to decide on.
const BROWSERS: [RegExp, string][] = [
    [/Edg(e|A|iOS)?\//, "Edge"],
    [/OPR\/|Opera/, "Opera"],
    [/SamsungBrowser\//, "Samsung Internet"],
    [/Firefox\/|FxiOS\//, "Firefox"],
    [/Chrome\/|CriOS\//, "Chrome"],
    [/Safari\//, "Safari"],
]
const SYSTEMS: [RegExp, string][] = [
    [/iPhone/, "iPhone"],
    [/iPad/, "iPad"],
    [/Android/, "Android"],
    [/Windows/, "Windows"],
    [/Macintosh|Mac OS X/, "Mac"],
    [/CrOS/, "ChromeOS"],
    [/Linux/, "Linux"],
]

export function deviceLabel(userAgent: string | null | undefined): string {
    const find = (list: [RegExp, string][]) => list.find(([re]) => re.test(userAgent ?? ""))?.[1]
    const browser = find(BROWSERS)
    const system = find(SYSTEMS)
    return browser && system ? `${browser} · ${system}` : browser ?? system ?? "Web browser"
}
