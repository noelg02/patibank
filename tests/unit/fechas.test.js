import { describe, it, expect } from 'vitest'
import {
  MESES, monthKey, hoyISO, shiftMonth, mesLabel, ultimoDia, desdeISO,
} from '../../src/lib/fechas'

// Ojo: en JS los meses van de 0 a 11, así que new Date(2026, 7, 14) es agosto.

describe('monthKey', () => {
  it('rellena el mes con cero a la izquierda', () => {
    expect(monthKey(new Date(2026, 0, 5))).toBe('2026-01')
    expect(monthKey(new Date(2026, 8, 30))).toBe('2026-09')
  })

  it('da claves ordenables como texto, que es de lo que se fía la app', () => {
    const claves = ['2026-01', '2025-12', '2026-10', '2026-02']
    expect([...claves].sort()).toEqual(['2025-12', '2026-01', '2026-02', '2026-10'])
  })
})

describe('hoyISO', () => {
  it('rellena día y mes', () => {
    expect(hoyISO(new Date(2026, 0, 3))).toBe('2026-01-03')
    expect(hoyISO(new Date(2026, 11, 25))).toBe('2026-12-25')
  })
})

describe('shiftMonth', () => {
  it('avanza y retrocede dentro del año', () => {
    expect(shiftMonth('2026-08', 1)).toBe('2026-09')
    expect(shiftMonth('2026-08', -1)).toBe('2026-07')
    expect(shiftMonth('2026-08', 0)).toBe('2026-08')
  })

  it('cruza el fin de año en los dos sentidos', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01')
    expect(shiftMonth('2026-01', -1)).toBe('2025-12')
  })

  it('salta más de un año', () => {
    expect(shiftMonth('2026-08', -12)).toBe('2025-08')
    expect(shiftMonth('2026-08', 18)).toBe('2028-02')
  })

  it('desde el día 31 no se salta un mes', () => {
    // El bug clásico: sumar meses sobre el día 31 se come febrero.
    expect(shiftMonth('2026-01', 1)).toBe('2026-02')
  })
})

describe('mesLabel', () => {
  it('escribe el mes abreviado y el año en dos cifras', () => {
    expect(mesLabel('2026-08')).toBe("Ago '26")
    expect(mesLabel('2025-01')).toBe("Ene '25")
    expect(mesLabel('2026-12')).toBe("Dic '26")
  })

  it('usa la misma tabla de meses en todos lados', () => {
    expect(MESES).toHaveLength(12)
    expect(mesLabel('2026-03')).toContain(MESES[2])
  })
})

describe('ultimoDia', () => {
  it('acierta con meses de 30 y 31', () => {
    expect(ultimoDia('2026-01')).toBe(31)
    expect(ultimoDia('2026-04')).toBe(30)
    expect(ultimoDia('2026-12')).toBe(31)
  })

  it('acierta con febrero, bisiesto o no', () => {
    expect(ultimoDia('2026-02')).toBe(28)
    expect(ultimoDia('2028-02')).toBe(29)
    expect(ultimoDia('2000-02')).toBe(29) // divisible por 400, sí es bisiesto
    expect(ultimoDia('1900-02')).toBe(28) // divisible por 100 pero no por 400
  })
})

describe('desdeISO', () => {
  it('se planta 12 meses atrás, en el día 1', () => {
    expect(desdeISO(new Date(2026, 7, 14))).toBe('2025-08-01')
  })

  it('cruza el año sin despeinarse', () => {
    expect(desdeISO(new Date(2026, 0, 31))).toBe('2025-01-01')
  })
})
