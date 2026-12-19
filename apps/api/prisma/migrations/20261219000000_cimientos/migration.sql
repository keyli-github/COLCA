-- Reglas: dinero en céntimos enteros (*_c) y todo dato de un negocio lleva negocio_id.
-- El rol colca_app lo crea scripts/preparar-bd.mjs; no es dueño de las tablas ni puede saltarse la seguridad por fila.

CREATE TABLE usuarios (
  id      uuid PRIMARY KEY,
  correo  text NOT NULL UNIQUE,
  creado  timestamptz(3) NOT NULL DEFAULT now()
);

CREATE TABLE sesiones (
  huella     text PRIMARY KEY,
  usuario_id uuid NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE ON UPDATE CASCADE,
  vence      timestamptz(3) NOT NULL,
  creada     timestamptz(3) NOT NULL DEFAULT now()
);
CREATE INDEX sesiones_usuario_id_idx ON sesiones (usuario_id);

CREATE TABLE negocios (
  id      uuid PRIMARY KEY,
  nombre  text NOT NULL,
  ciudad  text,
  rubro   text NOT NULL CHECK (rubro IN ('bodega', 'minimarket')),
  modo    text NOT NULL CHECK (modo IN ('simple', 'avanzado')),
  metodos text[] NOT NULL CHECK (cardinality(metodos) > 0 AND metodos <@ ARRAY['efectivo', 'yape', 'plin', 'tarjeta']),
  creado  timestamptz(3) NOT NULL DEFAULT now()
);

CREATE TABLE miembros (
  negocio_id uuid NOT NULL REFERENCES negocios(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  usuario_id uuid NOT NULL REFERENCES usuarios(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  rol        text NOT NULL CHECK (rol IN ('dueno', 'encargado', 'cajero', 'lector')),
  creado     timestamptz(3) NOT NULL DEFAULT now(),
  PRIMARY KEY (negocio_id, usuario_id)
);
CREATE INDEX miembros_usuario_id_idx ON miembros (usuario_id);

CREATE TABLE locales (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  negocio_id uuid NOT NULL REFERENCES negocios(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  nombre     text NOT NULL,
  creado     timestamptz(3) NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX locales_negocio_id_id_key ON locales (negocio_id, id);

CREATE TABLE productos (
  id            uuid PRIMARY KEY,
  negocio_id    uuid NOT NULL REFERENCES negocios(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  nombre        text NOT NULL,
  nombre_norm   text NOT NULL,
  codigo_barras text,
  unidad        text NOT NULL CHECK (unidad IN ('u', 'kg', 'l')),
  precio_c      integer NOT NULL CHECK (precio_c >= 0),
  costo_c       integer CHECK (costo_c >= 0),
  creado        timestamptz(3) NOT NULL DEFAULT now(),
  actualizado   timestamptz(3) NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX productos_negocio_id_id_key ON productos (negocio_id, id);
CREATE UNIQUE INDEX productos_negocio_id_nombre_norm_key ON productos (negocio_id, nombre_norm);
CREATE UNIQUE INDEX productos_negocio_id_codigo_barras_key ON productos (negocio_id, codigo_barras);

-- Segunda barrera entre negocios. El servidor fija app.negocio_id y app.usuario_id en cada transacción.
-- Sin ellos, estas consultas no devuelven nada.
CREATE FUNCTION negocio_actual() RETURNS uuid LANGUAGE sql STABLE
  AS $$ SELECT nullif(current_setting('app.negocio_id', true), '')::uuid $$;
CREATE FUNCTION usuario_actual() RETURNS uuid LANGUAGE sql STABLE
  AS $$ SELECT nullif(current_setting('app.usuario_id', true), '')::uuid $$;

ALTER TABLE negocios ENABLE ROW LEVEL SECURITY;
ALTER TABLE miembros ENABLE ROW LEVEL SECURITY;
ALTER TABLE locales ENABLE ROW LEVEL SECURITY;
ALTER TABLE productos ENABLE ROW LEVEL SECURITY;

CREATE POLICY del_negocio ON miembros USING (negocio_id = negocio_actual());
-- Cada persona puede leer en qué negocios trabaja; escribir, solo dentro del negocio activo.
CREATE POLICY propias ON miembros FOR SELECT USING (usuario_id = usuario_actual());
CREATE POLICY del_negocio ON negocios USING (id = negocio_actual());
CREATE POLICY donde_trabaja ON negocios FOR SELECT
  USING (EXISTS (SELECT 1 FROM miembros m WHERE m.negocio_id = negocios.id AND m.usuario_id = usuario_actual()));
CREATE POLICY del_negocio ON locales USING (negocio_id = negocio_actual());
CREATE POLICY del_negocio ON productos USING (negocio_id = negocio_actual());

-- Sin DELETE en los datos del negocio: nada se borra.
GRANT USAGE ON SCHEMA public TO colca_app;
GRANT SELECT, INSERT, UPDATE ON usuarios, negocios, miembros, locales, productos TO colca_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON sesiones TO colca_app;
