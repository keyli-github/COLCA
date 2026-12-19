/** Las tres colcas. El nombre va siempre al lado. */
export function Marca() {
  return (
    <span className="inline-flex items-center gap-2 font-titulo text-2xl font-semibold">
      <svg viewBox="0 0 64 64" className="size-9" aria-hidden="true">
        <path d="M8 56V41A7 7 0 0 1 22 41V56Z" fill="currentColor" />
        <path d="M25 56V29A7 7 0 0 1 39 29V56Z" fill="currentColor" />
        <path d="M42 56V17A7 7 0 0 1 56 17V56Z" className="fill-primario" />
      </svg>
      Colca
    </span>
  );
}
