/** Convierte un Excel o CSV en productos listos para importar. Todo ocurre en el celular; el archivo no se sube. */
import type { NuevoProducto } from '@colca/contratos';
import { aCentimos, aMilesimas, type Celda, ErrorDeDato, leerUnidad, type Mapa, normalizar } from '@colca/reglas';

export interface HojaLeida { nombre: string; filas: Celda[][] }

export async function leerArchivo(archivo: File): Promise<HojaLeida[]> {
  if (archivo.size > 10 * 1024 * 1024) throw new ErrorDeDato('El archivo pasa de 10 MB.');
  if (/\.csv$/i.test(archivo.name)) return [{ nombre: archivo.name, filas: leerCsv(await textoDe(archivo)) }];
  if (!/\.xlsx$/i.test(archivo.name)) throw new ErrorDeDato('Sube un archivo .xlsx o .csv. Si es .xls, ábrelo en Excel y guárdalo como .xlsx.');
  try {
    const { default: leerExcel } = await import('read-excel-file/browser');
    return (await leerExcel(archivo)).map((h) => ({ nombre: h.sheet, filas: h.data as Celda[][] }));
  } catch {
    throw new ErrorDeDato('No pudimos leer ese Excel. Ábrelo, guárdalo de nuevo como .xlsx y súbelo otra vez.');
  }
}

/** Excel en español suele guardar los CSV en la codificación antigua de Windows. */
async function textoDe(archivo: File): Promise<string> {
  const datos = await archivo.arrayBuffer();
  const texto = new TextDecoder().decode(datos);
  return texto.includes('\uFFFD') ? new TextDecoder('windows-1252').decode(datos) : texto;
}

export function leerCsv(texto: string): string[][] {
  const primera = texto.split(/\r?\n/, 1)[0] ?? '';
  const separador = [';', '\t', ','].reduce((a, b) => (primera.split(b).length > primera.split(a).length ? b : a));
  const filas: string[][] = [[]];
  let celda = '';
  let comillas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i]!;
    if (comillas) {
      if (c !== '"') celda += c;
      else if (texto[i + 1] === '"') { celda += '"'; i++; } else comillas = false;
    } else if (c === '"' && !celda) comillas = true;
    else if (c === separador || c === '\n') {
      filas.at(-1)!.push(celda);
      celda = '';
      if (c === '\n') filas.push([]);
    } else if (c !== '\r') celda += c;
  }
  filas.at(-1)!.push(celda);
  return filas;
}

export interface Revision { validas: NuevoProducto[]; problemas: { fila: number; nombre: string; que: string }[] }

/** El número de fila es el que se ve en Excel. */
export function revisar(hoja: HojaLeida, mapa: Mapa, yaHay: readonly { nombre: string; codigoBarras: string | null }[]): Revision {
  const r: Revision = { validas: [], problemas: [] };
  const nombres = new Set<string>();
  const codigos = new Set<string>();
  const existentes = new Set(yaHay.flatMap((p) => [`n:${normalizar(p.nombre)}`, ...(p.codigoBarras ? [`c:${p.codigoBarras}`] : [])]));
  hoja.filas.slice(1).forEach((fila, i) => {
    const celda = (campo: keyof Mapa) => { const c = fila[mapa[campo]]; return c == null ? '' : String(c).trim(); };
    if (fila.every((c) => c == null || String(c).trim() === '')) return;
    const nombre = celda('nombre').replace(/\s+/g, ' ');
    const problema = (que: string) => r.problemas.push({ fila: i + 2, nombre, que });
    try {
      const precioC = aCentimos(celda('precio'), 'El precio');
      const costoC = aCentimos(celda('costo'), 'El costo');
      const stockMil = aMilesimas(celda('stock'), 'El stock') ?? 0;
      const stockMinMil = aMilesimas(celda('stockMin'), 'El stock mínimo') ?? 0;
      const codigo = celda('codigo').replace(/\s/g, '') || null;
      const clave = normalizar(nombre);
      if (!nombre) return problema('Falta el nombre.');
      if (nombre.length > 120) return problema('El nombre pasa de 120 letras.');
      if (precioC === null) return problema('Falta el precio.');
      if (precioC < 0 || precioC > 100_000_000 || (costoC ?? 0) < 0 || (costoC ?? 0) > 100_000_000) return problema('El precio o el costo no es válido.');
      if (stockMil < 0 || stockMinMil < 0 || Math.max(stockMil, stockMinMil) > 1_000_000_000) return problema('El stock no es válido.');
      if (codigo && !/^[0-9A-Za-z-]{3,32}$/.test(codigo)) return problema('El código de barras no es válido.');
      if (nombres.has(clave) || (codigo && codigos.has(codigo))) return problema('Está repetido en el archivo.');
      if (existentes.has(`n:${clave}`) || (codigo && existentes.has(`c:${codigo}`))) return problema('Ya está en tu inventario.');
      nombres.add(clave);
      if (codigo) codigos.add(codigo);
      r.validas.push({
        id: crypto.randomUUID(), nombre, codigoBarras: codigo, categoria: celda('categoria').slice(0, 40) || null,
        unidad: leerUnidad(celda('unidad')), precioC, costoC, stockMil, stockMinMil,
      });
    } catch (e) {
      if (!(e instanceof ErrorDeDato)) throw e;
      problema(e.message);
    }
  });
  return r;
}
