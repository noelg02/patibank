import { describe, it, expect } from 'vitest'
import { recurrentesPendientes } from '../../src/lib/calc'

const nomina = {
  id: 'r-nomina', type: 'income', name: 'Nómina',
  amount: 2100, day_of_month: 1, category_id: null, active: true,
}
const alquiler = {
  id: 'r-alquiler', type: 'expense', name: 'Alquiler',
  amount: 750, day_of_month: 3, category_id: 'casa', active: true,
}

const yaRegistrado = (recurringId, fecha) =>
  ({ id: 'tx', recurring_id: recurringId, date: fecha, type: 'income', amount: 1, category_id: null })

// 14 de agosto de 2026: ya pasaron los días 1 y 3.
const HOY = new Date(2026, 7, 14)

describe('recurrentesPendientes', () => {
  it('propone los que ya tocaron y no están apuntados', () => {
    const r = recurrentesPendientes([nomina, alquiler], [], HOY)
    expect(r.map((x) => x.recurring_id)).toEqual(['r-nomina', 'r-alquiler'])
  })

  it('no repite uno ya registrado este mes', () => {
    const r = recurrentesPendientes(
      [nomina, alquiler],
      [yaRegistrado('r-nomina', '2026-08-01')],
      HOY,
    )
    expect(r.map((x) => x.recurring_id)).toEqual(['r-alquiler'])
  })

  it('que estuviera registrado el mes pasado no cuenta: toca otra vez', () => {
    const r = recurrentesPendientes(
      [nomina],
      [yaRegistrado('r-nomina', '2026-07-01')],
      HOY,
    )
    expect(r).toHaveLength(1)
    expect(r[0].date).toBe('2026-08-01')
  })

  it('no adelanta los que aún no han llegado a su día', () => {
    const gym = { ...alquiler, id: 'r-gym', name: 'Gimnasio', day_of_month: 20 }
    const r = recurrentesPendientes([gym], [], HOY)
    expect(r).toHaveLength(0)
  })

  it('el mismo día del mes ya cuenta', () => {
    const gym = { ...alquiler, id: 'r-gym', day_of_month: 14 }
    expect(recurrentesPendientes([gym], [], HOY)).toHaveLength(1)
  })

  it('ignora los pausados', () => {
    const r = recurrentesPendientes([{ ...nomina, active: false }, alquiler], [], HOY)
    expect(r.map((x) => x.recurring_id)).toEqual(['r-alquiler'])
  })

  it('un ingreso nunca lleva categoría, aunque el recurrente la tuviera', () => {
    const raro = { ...nomina, category_id: 'casa' }
    const [fila] = recurrentesPendientes([raro], [], HOY)
    expect(fila.category_id).toBeNull()
  })

  it('un gasto conserva su categoría', () => {
    const [fila] = recurrentesPendientes([alquiler], [], HOY)
    expect(fila.category_id).toBe('casa')
  })

  it('la fecha lleva el día del recurrente, con cero delante', () => {
    const [fila] = recurrentesPendientes([nomina], [], HOY)
    expect(fila.date).toBe('2026-08-01')
  })

  it('deja la fila lista para insertar, sin user_id', () => {
    const [fila] = recurrentesPendientes([alquiler], [], HOY)
    expect(fila).toEqual({
      type: 'expense',
      amount: 750,
      category_id: 'casa',
      date: '2026-08-03',
      note: 'Alquiler',
      recurring_id: 'r-alquiler',
    })
  })

  it('en enero mira enero, no arrastra diciembre', () => {
    const enero = new Date(2027, 0, 5)
    const r = recurrentesPendientes([nomina], [yaRegistrado('r-nomina', '2026-12-01')], enero)
    expect(r).toHaveLength(1)
    expect(r[0].date).toBe('2027-01-01')
  })

  it('sin recurrentes no propone nada', () => {
    expect(recurrentesPendientes([], [], HOY)).toEqual([])
  })
})
