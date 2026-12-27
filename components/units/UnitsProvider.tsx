"use client"
// components/units/UnitsProvider.tsx
// The units, loaded once by the layout, for every client component below it.
import { createContext, useContext } from "react"
import type { UnitInfo } from "@/lib/catalogue/units"

const UnitsContext = createContext<UnitInfo[] | null>(null)

export function UnitsProvider({ units, children }: { units: UnitInfo[]; children: React.ReactNode }) {
    return <UnitsContext.Provider value={units}>{children}</UnitsContext.Provider>
}

export function useUnits(): UnitInfo[] {
    const units = useContext(UnitsContext)
    if (!units) throw new Error("UnitsProvider is missing")
    return units
}
