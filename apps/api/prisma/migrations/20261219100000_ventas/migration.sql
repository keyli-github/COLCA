-- Fase 1: stock por local, kardex, ventas y avisos “por revisar”.
-- Cantidades en milésimas enteras (*_mil). Lo que ya pasó no se edita ni se borra: se anula con otro movimiento.

ALTER TABLE productos
  ADD COLUMN categoria     text,
  ADD COLUMN stock_min_mil integer NOT NULL DEFAULT 0 CHECK (stock_min_mil >= 0),
  ADD COLUMN activo        boolean NOT NULL DEFAULT true;

-- Siempre igual a la suma de movimientos_stock. Puede quedar en negativo: una venta que ocurrió no se rechaza.
CREATE TABLE existencias (
  negocio_id  uuid NOT NULL REFERENCES negocios(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  local_id    uuid NOT NULL,
  producto_id uuid NOT NULL,
  stock_mil   integer NOT NULL DEFAULT 0,
  PRIMARY KEY (local_id, producto_id),
  FOREIGN KEY (negocio_id, local_id) REFERENCES locales (negocio_id, id) ON DELETE RESTRICT ON UPDATE CASCADE,
  FOREIGN KEY (negocio_id, producto_id) REFERENCES productos (negocio_id, id) ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX existencias_negocio_id_producto_id_idx ON existencias (negocio_id, producto_id);
INSERT INTO existencias (negocio_id, local_id, producto_id)
  SELECT p.negocio_id, l.id, p.id FROM productos p JOIN locales l ON l.negocio_id = p.negocio_id;

CREATE TABLE ventas (
  id               uuid PRIMARY KEY,
  negocio_id       uuid NOT NULL REFERENCES negocios(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  local_id         uuid NOT NULL,
  usuario_id       uuid NOT NULL REFERENCES usuarios(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  dia              date NOT NULL,                    -- fecha de Lima en que se hizo
  hecha            timestamptz(3) NOT NULL,          -- hora del celular
  creada           timestamptz(3) NOT NULL DEFAULT now(),
  sin_senal        boolean NOT NULL,
  total_c          integer NOT NULL CHECK (total_c >= 0),
  recibido_c       integer CHECK (recibido_c >= total_c),
  anulada          timestamptz(3),
  anulada_por      uuid REFERENCES usuarios(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  motivo_anulacion text,
  CHECK ((anulada IS NULL) = (anulada_por IS NULL)),
  FOREIGN KEY (negocio_id, local_id) REFERENCES locales (negocio_id, id) ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX ventas_negocio_id_id_key ON ventas (negocio_id, id);
CREATE INDEX ventas_negocio_id_dia_hecha_idx ON ventas (negocio_id, dia, hecha);

-- Nombre, precio y costo del momento: cambiar el producto después no altera la venta.
CREATE TABLE venta_items (
  negocio_id   uuid NOT NULL,
  venta_id     uuid NOT NULL,
  n            integer NOT NULL,
  producto_id  uuid,                                 -- vacío en la venta rápida por monto
  nombre       text NOT NULL,
  unidad       text NOT NULL CHECK (unidad IN ('u', 'kg', 'l')),
  cantidad_mil integer NOT NULL CHECK (cantidad_mil > 0),
  precio_c     integer NOT NULL CHECK (precio_c >= 0),
  costo_c      integer CHECK (costo_c >= 0),
  subtotal_c   integer NOT NULL CHECK (subtotal_c >= 0),
  PRIMARY KEY (venta_id, n),
  FOREIGN KEY (negocio_id, venta_id) REFERENCES ventas (negocio_id, id) ON DELETE RESTRICT ON UPDATE CASCADE,
  FOREIGN KEY (negocio_id, producto_id) REFERENCES productos (negocio_id, id) ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX venta_items_negocio_id_producto_id_idx ON venta_items (negocio_id, producto_id);

CREATE TABLE cobros (
  negocio_id uuid NOT NULL,
  venta_id   uuid NOT NULL,
  metodo     text NOT NULL CHECK (metodo IN ('efectivo', 'yape', 'plin', 'tarjeta')),
  monto_c    integer NOT NULL CHECK (monto_c >= 0),
  PRIMARY KEY (venta_id, metodo),
  FOREIGN KEY (negocio_id, venta_id) REFERENCES ventas (negocio_id, id) ON DELETE RESTRICT ON UPDATE CASCADE
);

-- Kardex.
CREATE TABLE movimientos_stock (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  negocio_id   uuid NOT NULL,
  local_id     uuid NOT NULL,
  producto_id  uuid NOT NULL,
  tipo         text NOT NULL CHECK (tipo IN ('inicial', 'importacion', 'ajuste', 'venta', 'anulacion')),
  cantidad_mil integer NOT NULL,
  motivo       text,
  venta_id     uuid,
  usuario_id   uuid NOT NULL REFERENCES usuarios(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  creado       timestamptz(3) NOT NULL DEFAULT now(),
  FOREIGN KEY (negocio_id, local_id) REFERENCES locales (negocio_id, id) ON DELETE RESTRICT ON UPDATE CASCADE,
  FOREIGN KEY (negocio_id, producto_id) REFERENCES productos (negocio_id, id) ON DELETE RESTRICT ON UPDATE CASCADE,
  FOREIGN KEY (negocio_id, venta_id) REFERENCES ventas (negocio_id, id) ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX movimientos_stock_negocio_id_producto_id_creado_idx ON movimientos_stock (negocio_id, producto_id, creado);

-- Lo que el dueño o el encargado deben mirar.
CREATE TABLE revisiones (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  negocio_id   uuid NOT NULL REFERENCES negocios(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  venta_id     uuid NOT NULL,                        -- sin relación: una venta descartada no llegó a guardarse
  motivo       text NOT NULL CHECK (motivo IN ('precio', 'producto', 'hora', 'descartada')),
  detalle      jsonb NOT NULL,
  usuario_id   uuid NOT NULL REFERENCES usuarios(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  creada       timestamptz(3) NOT NULL DEFAULT now(),
  resuelta     timestamptz(3),
  resuelta_por uuid REFERENCES usuarios(id) ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX revisiones_negocio_id_venta_id_motivo_key ON revisiones (negocio_id, venta_id, motivo);
CREATE INDEX revisiones_negocio_id_resuelta_creada_idx ON revisiones (negocio_id, resuelta, creada);

ALTER TABLE existencias ENABLE ROW LEVEL SECURITY;
ALTER TABLE ventas ENABLE ROW LEVEL SECURITY;
ALTER TABLE venta_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE cobros ENABLE ROW LEVEL SECURITY;
ALTER TABLE movimientos_stock ENABLE ROW LEVEL SECURITY;
ALTER TABLE revisiones ENABLE ROW LEVEL SECURITY;
CREATE POLICY del_negocio ON existencias USING (negocio_id = negocio_actual());
CREATE POLICY del_negocio ON ventas USING (negocio_id = negocio_actual());
CREATE POLICY del_negocio ON venta_items USING (negocio_id = negocio_actual());
CREATE POLICY del_negocio ON cobros USING (negocio_id = negocio_actual());
CREATE POLICY del_negocio ON movimientos_stock USING (negocio_id = negocio_actual());
CREATE POLICY del_negocio ON revisiones USING (negocio_id = negocio_actual());

-- De una venta solo se puede escribir su anulación; de un aviso, que ya se revisó.
GRANT SELECT, INSERT ON ventas, venta_items, cobros, movimientos_stock, revisiones TO colca_app;
GRANT UPDATE (anulada, anulada_por, motivo_anulacion) ON ventas TO colca_app;
GRANT UPDATE (resuelta, resuelta_por) ON revisiones TO colca_app;
GRANT SELECT, INSERT, UPDATE ON existencias TO colca_app;
