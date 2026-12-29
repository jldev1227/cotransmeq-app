import { describe, expect, it } from 'vitest';
import {
  buildNominaWorkbook,
  nominaSheetId,
  type HojaNominaDTO,
  type PeriodoNominaDTO
} from '$lib/editor/builders/nomina.builder';

describe('base prestacional del canvas', () => {
  it('incluye el concepto marcado y excluye el que sigue desactivado', () => {
    const hoja: HojaNominaDTO = {
      conductorId: 'c1', liquidacionId: 'l1', version: 1, estado: 'BORRADOR',
      nombre: 'CONDUCTOR', cedula: '1', cargo: 'CONDUCTOR', nombreHoja: 'CONDUCTOR',
      tipoVehiculo: null, placas: [], dias: [], tarifas: [], bloquesEmpresa: [],
      salarioBasico: 1750905, salarioVillanueva: 1750905, valorHora: 8337,
      horasMensualesBase: 210, totalHorasMes: 0, repartoDesprendible: [],
      repartoDisponibilidad: [], clientes: [], deducciones: [], avisos: [],
      totales: { baseCalculo: 1870905, sueldoTotal: 0 },
      devengos: [
        { clave: 'salario', nombre: 'SALARIO', cantidad: 30, valor: 1750905, editable: true },
        { clave: 'ajuste_salarial', nombre: 'NIVELACIÓN', cantidad: 30, valor: 0,
          editable: true, baseMensual: 0 },
        { clave: 'adicional:DISPONIBILIDAD PAREX', nombre: 'DISPONIBILIDAD PAREX',
          cantidad: 1, valor: 120000, editable: true, suma_base_prestacional: true },
        { clave: 'adicional:OTRO BONO', nombre: 'OTRO BONO', cantidad: 1,
          valor: 50000, editable: true, suma_base_prestacional: false }
      ]
    };
    const dto: PeriodoNominaDTO = {
      anio: 2026, mes: 12, corte: 21, etiqueta: 'DICIEMBRE 2026',
      periodo: { dias: [{ fecha: '2026-12-21', dia: 21, mes: 12, anio: 2026,
        nombreMes: 'DICIEMBRE', nombreDia: 'LUNES', esDomingo: false, indice: 0 }], semanas: [] },
      disponibilidad: { horasBase: 7, horasDescuento: 3 },
      topes: { horasSemanales: 42, horasMensuales: 210, horasExtrasMes: 44 },
      hojas: [hoja], avisos: []
    };
    const { workbook } = buildNominaWorkbook(dto);
    const cells = workbook.sheets[nominaSheetId('c1')]?.cellData ?? {};
    const row = (label: string) => Object.entries(cells).find(([, data]) =>
      Object.values(data ?? {}).some((cell) => (cell as { v?: unknown })?.v === label))?.[0];
    const baseRow = row('BASE PRESTACIONAL');
    const parexRow = row('DISPONIBILIDAD PAREX');
    const bonoRow = row('OTRO BONO');
    expect(baseRow).toBeDefined();
    expect(parexRow).toBeDefined();
    expect(bonoRow).toBeDefined();
    const formula = cells[Number(baseRow)]?.[32]?.f;
    expect(formula).toContain(`AG${Number(parexRow) + 1}`);
    expect(formula).not.toContain(`AG${Number(bonoRow) + 1}`);
  });
});
