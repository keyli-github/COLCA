/** “Café  Altomayo” → “cafe altomayo”: para detectar duplicados y buscar. */
export function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
}
