import type { SheetPatch } from './sheet-session.svelte';

type Cambio = Omit<SheetPatch, 'base_version'>;
type Grupo = {
  pendientes: Map<string, { cambio: Cambio; listo: number }>;
  activo?: Cambio;
  bloqueo?: 'conflicto' | 'error';
  reloj?: ReturnType<typeof setTimeout>;
};

/**
 * La versión pertenece a toda la liquidación, incluso si se editan días distintos.
 * Solo sale una petición por liquidación; otras hojas pueden guardar en paralelo.
 */
export function crearColaNomina(opts: {
  version: (id: string) => number | undefined;
  enviar: (patch: SheetPatch) => void;
  estado: (pendientes: number, fallidas: number, conflictos: number) => void;
}) {
  const grupos = new Map<string, Grupo>();
  const demora = 300;
  let cerrada = false;

  function contar() {
    let pendientes = 0, fallidas = 0, conflictos = 0;
    for (const g of grupos.values()) {
      const n = g.pendientes.size + Number(!!g.activo);
      pendientes += n;
      if (g.bloqueo) fallidas += n;
      if (g.bloqueo === 'conflicto') conflictos++;
    }
    opts.estado(pendientes, fallidas, conflictos);
  }

  function procesar(id: string, g: Grupo) {
    if (g.reloj) clearTimeout(g.reloj);
    g.reloj = undefined;
    if (cerrada || g.activo || g.bloqueo) return;
    const siguiente = g.pendientes.entries().next().value;
    if (!siguiente) {
      grupos.delete(id);
      return;
    }
    const [campo, entrada] = siguiente;
    const espera = entrada.listo - Date.now();
    if (espera > 0) {
      g.reloj = setTimeout(() => procesar(id, g), espera);
      return;
    }
    const version = opts.version(id);
    if (version == null) {
      g.bloqueo = 'error';
      contar();
      return;
    }
    g.pendientes.delete(campo);
    g.activo = entrada.cambio;
    contar();
    opts.enviar({ ...entrada.cambio, base_version: version });
  }

  function terminar(id: string, campo: string, bloqueo?: Grupo['bloqueo']) {
    const g = grupos.get(id);
    if (!g?.activo || g.activo.field !== campo) return;
    const activo = g.activo;
    g.activo = undefined;
    if (bloqueo) {
      // Si se volvió a editar la celda, conservar el valor más reciente.
      if (!g.pendientes.has(campo)) {
        g.pendientes = new Map([[campo, { cambio: activo, listo: 0 }], ...g.pendientes]);
      }
      g.bloqueo = bloqueo;
    }
    contar();
    procesar(id, g);
  }

  return {
    agregar(cambio: Cambio) {
      if (cerrada) return;
      const id = cambio.entity_id;
      let g = grupos.get(id);
      if (!g) {
        g = { pendientes: new Map() };
        grupos.set(id, g);
      }
      g.pendientes.set(cambio.field, { cambio, listo: Date.now() + demora });
      contar();
      procesar(id, g);
    },
    acuse: (id: string, campo: string) => terminar(id, campo),
    fallo: (id: string, campo: string, conflicto = false) =>
      terminar(id, campo, conflicto ? 'conflicto' : 'error'),
    tieneCampo(id: string, campo: string) {
      const g = grupos.get(id);
      return !!g && (g.activo?.field === campo || g.pendientes.has(campo));
    },
    remoto(id: string, campo: string) {
      const g = grupos.get(id);
      if (!g || (!g.pendientes.has(campo) && g.activo?.field !== campo)) return false;
      // El acuse puede llegar después del cambio remoto. Conservar la intención
      // local para que el usuario decida si quiere volver a aplicarla.
      if (!g.pendientes.has(campo) && g.activo?.field === campo) {
        g.pendientes.set(campo, { cambio: g.activo, listo: 0 });
      }
      // Un valor remoto en la misma celda no debe quedar pisado por la cola.
      g.bloqueo = 'conflicto';
      if (g.reloj) clearTimeout(g.reloj);
      contar();
      return true;
    },
    reintentar() {
      for (const [id, g] of grupos) {
        if (!g.bloqueo) continue;
        g.bloqueo = undefined;
        procesar(id, g);
      }
      contar();
    },
    dispose() {
      cerrada = true;
      for (const g of grupos.values()) if (g.reloj) clearTimeout(g.reloj);
      grupos.clear();
    }
  };
}
