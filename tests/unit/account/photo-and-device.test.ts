// tests/unit/account/photo-and-device.test.ts
// Run: npm run test:unit
import { expect, test } from "vitest"
import { PHOTO_MAX_BYTES, isSmallJpeg } from "@/lib/account/photo"
import { deviceLabel } from "@/lib/users/device-label"

const jpeg = (size: number) => {
    const b = new Uint8Array(size)
    b.set([0xff, 0xd8, 0xff, 0xe0])
    b.set([0xff, 0xd9], size - 2)
    return b
}

test("only a small JPEG is a photo", () => {
    expect(isSmallJpeg(jpeg(5000))).toBe(true)
    expect(isSmallJpeg(jpeg(PHOTO_MAX_BYTES + 1))).toBe(false)
    expect(isSmallJpeg(new Uint8Array(0))).toBe(false)
    expect(isSmallJpeg(new TextEncoder().encode("<svg onload=alert(1)>".padEnd(500)))).toBe(false)
})

test("devices are named from the browser", () => {
    expect(deviceLabel("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0 Safari/537.36")).toBe("Chrome · Windows")
    expect(deviceLabel("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0 Safari/537.36 Edg/143.0")).toBe("Edge · Windows")
    expect(deviceLabel("Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 Version/19.0 Mobile/15E148 Safari/604.1")).toBe("Safari · iPhone")
    expect(deviceLabel("Mozilla/5.0 (Linux; Android 16) AppleWebKit/537.36 Chrome/143.0 Mobile Safari/537.36")).toBe("Chrome · Android")
    expect(deviceLabel(null)).toBe("Web browser")
})
