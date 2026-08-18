import { describe, it, expect } from 'vitest'
import { cuentasDelMes, pctPresupuesto, resumenAnual, gastoPorCategoria } from '../../src/lib/calc'

const ROJO = 'var(--red)'
const AMBAR = 'var(--amber)'
const VERDE = 'var(--green)'

const cat = (id, budget) => ({ id, name: id, emoji: '·', budget })
let n = 0
const gasto = (mes, categoria, amount, dia = 5) =>
  ({ id: `t${n++}`, type: 'expense', category_id: categoria, amount, date: `${mes}-${String(dia).padStart(2, '0')}` })
const ingreso = (mes, amount, dia = 1) =>
  ({ id: `t${n++}`, type: 'income', category_id: null, amount, date: `${mes}-${String(dia).padStart(2, '0')}` })

const CATS = [cat('comida', 300), cat('ocio', 100)]

describe('pctPresupuesto', () => {
  it('calcula el porcentaje consumido', () => {
    expect(pctPresupuesto(150, 300)).toBe(50)
    expect(pctPresupuesto(300, 300)).toBe(100)
    expect(pctPresupuesto(450, 300)).toBe(150)
  })

  it('sin presupuesto, cualquier gasto se considera pasado', () => {
    expect(pctPresupuesto(0, 0)).toBe(0)
    expect(pctPresupuesto(1, 0)).toBe(101)
  })
})

describe('cuentasDelMes · mes en curso', () => {
  const base = { categories: CATS, mes: '2026-08', mesActual: '2026-08' }

  it('sin nada apuntado, el ahorro previsto es menos el presupuesto entero', () => {
    const r = cuentasDelMes({ ...base, transactions: [] })
    expect(r.ingresos).toBe(0)
    expect(r.gastado).toBe(0)
    expect(r.presupuesto).toBe(400)
    expect(r.previsto).toBe(-400)
    expect(r.estimado).toBe(-400)
  })

  it('acabar en negativo se pinta en rojo aunque no te pases de ningún presupuesto', () => {
    // Este era el fallo: solo se miraba el sobrecoste, así que salía verde.
    const r = cuentasDelMes({ ...base, transactions: [] })
    expect(r.sobrecoste).toBe(0)
    expect(r.cifra).toBe(-400)
    expect(r.colorCifra).toBe(ROJO)
  })

  it('mes que va bien: verde', () => {
    const r = cuentasDelMes({
      ...base,
      transactions: [ingreso('2026-08', 2000), gasto('2026-08', 'comida', 100)],
    })
    expect(r.previsto).toBe(1600)
    expect(r.sobrecoste).toBe(0)
    expect(r.estimado).toBe(1600)
    expect(r.colorCifra).toBe(VERDE)
  })

  it('pasarse en una categoría descuenta del estimado y pone ámbar', () => {
    const r = cuentasDelMes({
      ...base,
      transactions: [ingreso('2026-08', 2000), gasto('2026-08', 'ocio', 130)],
    })
    expect(r.sobrecoste).toBe(30)
    expect(r.previsto).toBe(1600)
    expect(r.estimado).toBe(1570)
    expect(r.colorCifra).toBe(AMBAR)
    expect(r.catsPasadas.map((c) => c.id)).toEqual(['ocio'])
  })

  it('si te pasas Y acabas en negativo, manda el rojo', () => {
    const r = cuentasDelMes({
      ...base,
      transactions: [ingreso('2026-08', 200), gasto('2026-08', 'ocio', 130)],
    })
    expect(r.sobrecoste).toBe(30)
    expect(r.estimado).toBeLessThan(0)
    expect(r.colorCifra).toBe(ROJO)
  })

  it('un gasto en categoría sin presupuesto es sobrecoste íntegro', () => {
    const r = cuentasDelMes({
      categories: [cat('otros', 0)],
      mes: '2026-08',
      mesActual: '2026-08',
      transactions: [ingreso('2026-08', 1000), gasto('2026-08', 'otros', 45)],
    })
    expect(r.sobrecoste).toBe(45)
  })

  it('reparte el gasto por categoría y no cuenta los ingresos', () => {
    const r = cuentasDelMes({
      ...base,
      transactions: [
        ingreso('2026-08', 2000),
        gasto('2026-08', 'comida', 60),
        gasto('2026-08', 'comida', 40),
        gasto('2026-08', 'ocio', 25),
      ],
    })
    expect(r.gastoPorCat).toEqual({ comida: 100, ocio: 25 })
    expect(r.gastado).toBe(125)
  })
})

describe('cuentasDelMes · sin ingresos apuntados', () => {
  const base = { categories: CATS, mes: '2026-08', mesActual: '2026-08' }

  it('avisa en vez de enseñar el presupuesto entero en negativo', () => {
    // Una cuenta recién creada tiene presupuestos pero aún no la nómina:
    // enseñarle "−400 €" es cierto pero inútil y alarma para nada.
    const r = cuentasDelMes({ ...base, transactions: [] })
    expect(r.sinIngresos).toBe(true)
  })

  it('sigue avisando aunque ya haya gastos', () => {
    const r = cuentasDelMes({ ...base, transactions: [gasto('2026-08', 'comida', 50)] })
    expect(r.sinIngresos).toBe(true)
    expect(r.gastado).toBe(50) // el gasto se sigue contando
  })

  it('en cuanto entra un ingreso, deja de avisar', () => {
    const r = cuentasDelMes({ ...base, transactions: [ingreso('2026-08', 1)] })
    expect(r.sinIngresos).toBe(false)
  })

  it('un mes cerrado nunca avisa: ahí el dato es histórico, no una previsión', () => {
    const r = cuentasDelMes({
      categories: CATS, mes: '2026-07', mesActual: '2026-08',
      transactions: [gasto('2026-07', 'comida', 50)],
    })
    expect(r.sinIngresos).toBe(false)
    expect(r.cifra).toBe(-50) // ingresos 0 − gastos 50
  })
})

describe('cuentasDelMes · aislamiento entre meses', () => {
  it('ignora lo que no es de ese mes', () => {
    const transactions = [
      ingreso('2026-08', 2000),
      gasto('2026-08', 'comida', 50),
      gasto('2026-07', 'comida', 999),
      gasto('2026-09', 'comida', 999),
      gasto('2025-08', 'comida', 999), // mismo mes, otro año
    ]
    const r = cuentasDelMes({ categories: CATS, transactions, mes: '2026-08', mesActual: '2026-08' })
    expect(r.gastado).toBe(50)
    expect(r.txsMes).toHaveLength(2)
  })
})

describe('cuentasDelMes · mes cerrado', () => {
  const base = { categories: CATS, mes: '2026-07', mesActual: '2026-08' }

  it('manda el ahorro real, no el estimado', () => {
    const r = cuentasDelMes({
      ...base,
      transactions: [ingreso('2026-07', 2000), gasto('2026-07', 'comida', 250)],
    })
    expect(r.cerrado).toBe(true)
    expect(r.real).toBe(1750)
    expect(r.cifra).toBe(1750)
    expect(r.colorCifra).toBe(VERDE)
  })

  it('un mes cerrado en negativo va en rojo', () => {
    const r = cuentasDelMes({
      ...base,
      transactions: [ingreso('2026-07', 100), gasto('2026-07', 'comida', 500)],
    })
    expect(r.cifra).toBe(-400)
    expect(r.colorCifra).toBe(ROJO)
  })

  it('en un mes cerrado el sobrecoste no tiñe de ámbar: ya no es una previsión', () => {
    const r = cuentasDelMes({
      ...base,
      transactions: [ingreso('2026-07', 2000), gasto('2026-07', 'ocio', 500)],
    })
    expect(r.sobrecoste).toBe(400)
    expect(r.colorCifra).toBe(VERDE)
  })
})

describe('cuentasDelMes · importes que llegan como texto', () => {
  it('suma bien aunque los importes vengan en cadena', () => {
    // Según cómo esté configurado PostgREST, un numeric puede llegar como '12.50'.
    const r = cuentasDelMes({
      categories: [cat('comida', '300')],
      mes: '2026-08',
      mesActual: '2026-08',
      transactions: [
        { id: 'a', type: 'income', category_id: null, amount: '1000.00', date: '2026-08-01' },
        { id: 'b', type: 'expense', category_id: 'comida', amount: '12.50', date: '2026-08-02' },
        { id: 'c', type: 'expense', category_id: 'comida', amount: '7.50', date: '2026-08-03' },
      ],
    })
    expect(r.ingresos).toBe(1000)
    expect(r.gastado).toBe(20)
    expect(r.presupuesto).toBe(300)
    expect(r.previsto).toBe(700)
  })
})

describe('resumenAnual', () => {
  const transactions = [
    ingreso('2026-01', 1000), gasto('2026-01', 'comida', 400),  // +600
    ingreso('2026-02', 1000), gasto('2026-02', 'comida', 1300), // −300
    ingreso('2026-03', 1000), gasto('2026-03', 'comida', 500),  // +500
  ]
  const r = resumenAnual({ transactions, year: 2026, hastaMes: 2 })

  it('devuelve un mes por cada uno transcurrido', () => {
    expect(r.meses).toHaveLength(3)
    expect(r.meses.map((m) => m.nombre)).toEqual(['Ene', 'Feb', 'Mar'])
  })

  it('calcula el ahorro de cada mes y el acumulado', () => {
    expect(r.ahorros).toEqual([600, -300, 500])
    expect(r.acumulado).toEqual([600, 300, 800])
    expect(r.total).toBe(800)
  })

  it('la media reparte lo acumulado entre los meses transcurridos', () => {
    expect(r.media).toBe(Math.round(800 / 3))
  })

  it('mejor y peor solo compiten entre meses cerrados', () => {
    // Marzo (500) está en curso, así que el mejor cerrado es enero.
    expect(r.mejor.nombre).toBe('Ene')
    expect(r.peor.nombre).toBe('Feb')
  })

  it('da las alturas máximas a cada lado del cero por separado', () => {
    expect(r.maxPositivo).toBe(600)
    expect(r.maxNegativo).toBe(300)
    expect(r.maxAbs).toBe(600)
  })

  it('marca qué meses tienen datos', () => {
    const vacio = resumenAnual({ transactions: [], year: 2026, hastaMes: 5 })
    expect(vacio.conDatos).toHaveLength(0)
    expect(vacio.mejor).toBeNull()
    expect(vacio.peor).toBeNull()
    expect(vacio.total).toBe(0)
    expect(vacio.maxAbs).toBe(1) // nunca 0, para no dividir entre cero
  })

  it('un mes sin movimientos cuenta como ahorro 0 y no rompe el acumulado', () => {
    const r2 = resumenAnual({
      transactions: [ingreso('2026-01', 500)],
      year: 2026,
      hastaMes: 2,
    })
    expect(r2.ahorros).toEqual([500, 0, 0])
    expect(r2.acumulado).toEqual([500, 500, 500])
    expect(r2.meses[1].hayDatos).toBe(false)
  })
})

describe('gastoPorCategoria', () => {
  const cats = [cat('comida', 300), cat('ocio', 100), cat('regalos', 50)]

  it('mira los últimos seis meses, el actual el último', () => {
    const { ventana } = gastoPorCategoria({
      categories: cats, transactions: [], mkActual: '2026-08',
    })
    expect(ventana).toEqual(['2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08'])
  })

  it('descarta las categorías sin ningún gasto en la ventana', () => {
    const { filas } = gastoPorCategoria({
      categories: cats,
      transactions: [gasto('2026-08', 'comida', 100)],
      mkActual: '2026-08',
    })
    expect(filas.map((f) => f.categoria.id)).toEqual(['comida'])
  })

  it('la media ignora los meses en los que no apuntaste nada', () => {
    // Solo hay datos en julio y agosto: la media de comida debe ser la de
    // julio (200), no 200 repartido entre los seis meses de la ventana.
    const { filas } = gastoPorCategoria({
      categories: cats,
      transactions: [
        gasto('2026-07', 'comida', 200),
        gasto('2026-08', 'comida', 100),
      ],
      mkActual: '2026-08',
    })
    const comida = filas.find((f) => f.categoria.id === 'comida')
    expect(comida.mediaPrev).toBe(200)
    expect(comida.actual).toBe(100)
    expect(comida.delta).toBe(-50)
  })

  it('sin meses anteriores con datos no hay media que comparar', () => {
    const { filas } = gastoPorCategoria({
      categories: cats,
      transactions: [gasto('2026-08', 'comida', 100)],
      mkActual: '2026-08',
    })
    expect(filas[0].mediaPrev).toBeNull()
    expect(filas[0].delta).toBeNull()
  })

  it('detecta que te has disparado respecto a tu media', () => {
    const { filas } = gastoPorCategoria({
      categories: cats,
      transactions: [
        gasto('2026-06', 'ocio', 50),
        gasto('2026-07', 'ocio', 50),
        gasto('2026-08', 'ocio', 150),
      ],
      mkActual: '2026-08',
    })
    const ocio = filas.find((f) => f.categoria.id === 'ocio')
    expect(ocio.mediaPrev).toBe(50)
    expect(ocio.delta).toBe(200)
    expect(ocio.valores).toEqual([0, 0, 0, 50, 50, 150])
  })
})
