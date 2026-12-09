const express = require('express');
const sql = require('mssql');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(__dirname));

const config = {
  user: 'app_taller',
  password: 'Taller2026!',
  server: 'localhost',          // si falla, prueba 'JOS16A'
  database: 'taller_mecanico',
  options: { trustServerCertificate: true, encrypt: false }
};

const poolPromise = sql.connect(config);

app.get('/api/prueba', async (req, res) => {
  try {
    const pool = await poolPromise;
    const r = await pool.request().query('SELECT COUNT(*) AS total FROM dbo.orden_servicio');
    res.json(r.recordset[0]);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ---- Consultar ----
const SELECT_ORDENES = `
  SELECT id_orden, numero, id_vehiculo, id_mecanico_responsable AS id_mecanico, id_estado,
         CONVERT(VARCHAR(10), fecha_ingreso, 23) AS fecha_ingreso,
         CONVERT(VARCHAR(10), fecha_estimada, 23) AS fecha_estimada,
         CONVERT(VARCHAR(10), fecha_entrega, 23) AS fecha_entrega,
         kilometraje, falla_reportada, observaciones, total
  FROM dbo.orden_servicio`;

app.get('/api/ordenes', async (req, res) => {
  try {
    const pool = await poolPromise;
    const r = await pool.request().query(SELECT_ORDENES + ' ORDER BY id_orden DESC');
    res.json(r.recordset);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/ordenes/:id', async (req, res) => {
  try {
    const pool = await poolPromise;
    const r = await pool.request()
      .input('id', sql.Int, req.params.id)
      .query(SELECT_ORDENES + ' WHERE id_orden = @id');
    res.json(r.recordset);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

//Codigo de ordenes 
// ---- Combos ----
app.get('/api/estados', async (req, res) => {
  try {
    const pool = await poolPromise;
    const r = await pool.request().query('SELECT id_estado AS id, nombre AS texto FROM dbo.estado_orden ORDER BY id_estado');
    res.json(r.recordset);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/mecanicos', async (req, res) => {
  try {
    const pool = await poolPromise;
    const r = await pool.request().query(
      "SELECT id_mecanico AS id, nombres + ' ' + apellidos + ' (' + ISNULL(especialidad,'') + ')' AS texto FROM dbo.mecanico ORDER BY nombres");
    res.json(r.recordset);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/vehiculos', async (req, res) => {
  try {
    const pool = await poolPromise;
    const r = await pool.request().query(
      "SELECT id_vehiculo AS id, placa + ISNULL(' (' + CAST(anio AS VARCHAR(4)) + ')','') AS texto FROM dbo.vehiculo ORDER BY placa");
    res.json(r.recordset);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ---- Guardar orden ----
app.post('/api/ordenes', async (req, res) => {
  try {
    const d = req.body;
    const pool = await poolPromise;
    const sig = await pool.request().query('SELECT ISNULL(MAX(id_orden),0)+1 AS n FROM dbo.orden_servicio');
    const numero = 'OS-' + String(sig.recordset[0].n).padStart(4, '0');

    await pool.request()
      .input('numero', sql.VarChar(15), numero)
      .input('veh', sql.Int, d.id_vehiculo)
      .input('mec', sql.Int, d.id_mecanico)
      .input('est', sql.Int, d.id_estado)
      .input('ing', sql.VarChar(10), d.fecha_ingreso)
      .input('estim', sql.VarChar(10), d.fecha_estimada || null)
      .input('ent', sql.VarChar(10), d.fecha_entrega || null)
      .input('km', sql.Int, d.kilometraje || null)
      .input('obs', sql.NVarChar(sql.MAX), d.observaciones || null)
      .input('falla', sql.VarChar(300), d.falla_reportada)
      .input('total', sql.Decimal(10, 2), d.total || 0)
      .query(`INSERT INTO dbo.orden_servicio
        (numero, id_vehiculo, id_mecanico_responsable, id_estado, fecha_ingreso, fecha_estimada,
         fecha_entrega, kilometraje, observaciones, falla_reportada, total)
        VALUES (@numero, @veh, @mec, @est, @ing, @estim, @ent, @km, @obs, @falla, @total)`);
    res.json({ ok: true, numero });
  } catch (e) { res.status(500).json({ error: e.message }); }
});


// ---- Modificar ----
app.put('/api/ordenes/:id', async (req, res) => {
  try {
    const d = req.body;
    const pool = await poolPromise;
    const r = await pool.request()
      .input('id', sql.Int, req.params.id)
      .input('veh', sql.Int, d.id_vehiculo)
      .input('mec', sql.Int, d.id_mecanico)
      .input('est', sql.Int, d.id_estado)
      .input('ing', sql.VarChar(10), d.fecha_ingreso)
      .input('estim', sql.VarChar(10), d.fecha_estimada || null)
      .input('ent', sql.VarChar(10), d.fecha_entrega || null)
      .input('km', sql.Int, d.kilometraje || null)
      .input('obs', sql.NVarChar(sql.MAX), d.observaciones || null)
      .input('falla', sql.VarChar(300), d.falla_reportada)
      .input('total', sql.Decimal(10, 2), d.total || 0)
      .query(`UPDATE dbo.orden_servicio SET
        id_vehiculo=@veh, id_mecanico_responsable=@mec, id_estado=@est,
        fecha_ingreso=@ing, fecha_estimada=@estim, fecha_entrega=@ent,
        kilometraje=@km, observaciones=@obs, falla_reportada=@falla, total=@total
        WHERE id_orden=@id`);
    res.json({ ok: r.rowsAffected[0] > 0 });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ---- Eliminar ----
app.delete('/api/ordenes/:id', async (req, res) => {
  try {
    const pool = await poolPromise;
    const r = await pool.request()
      .input('id', sql.Int, req.params.id)
      .query('DELETE FROM dbo.orden_servicio WHERE id_orden = @id');
    res.json({ ok: r.rowsAffected[0] > 0 });
  } catch (e) { res.status(500).json({ error: e.message }); }
});
//fin Codigo ordenes

// ================= CLIENTES =================
const SELECT_CLIENTES = `
  SELECT id_cliente, documento, nombres AS nombre, apellidos AS apellido_paterno,
         ISNULL(apellido_materno,'') AS apellido_materno, telefono, correo,
         ISNULL(direccion,'') AS direccion,
         CONVERT(VARCHAR(10), fecha_registro, 23) AS fecha_registro, activo
  FROM dbo.cliente`;

app.get('/api/clientes', async (req, res) => {
  try {
    const pool = await poolPromise;
    const r = await pool.request().query(SELECT_CLIENTES + ' ORDER BY id_cliente');
    res.json(r.recordset);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/clientes/:id', async (req, res) => {
  try {
    const pool = await poolPromise;
    const r = await pool.request()
      .input('id', sql.Int, req.params.id)
      .query(SELECT_CLIENTES + ' WHERE id_cliente = @id');
    res.json(r.recordset);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

function pedirCliente(req, r) {
  const d = req.body;
  return r
    .input('doc', sql.VarChar(30), d.documento)
    .input('nom', sql.NVarChar(80), d.nombre)
    .input('ape', sql.NVarChar(80), d.apellido_paterno)
    .input('mat', sql.NVarChar(60), d.apellido_materno || null)
    .input('tel', sql.VarChar(20), d.telefono)
    .input('cor', sql.VarChar(100), d.correo)
    .input('dir', sql.NVarChar(200), d.direccion || null)
    .input('fec', sql.VarChar(10), d.fecha_registro)
    .input('act', sql.Bit, d.activo ? 1 : 0);
}

function validarCliente(d) {
  if (!d.documento || !d.nombre || !d.apellido_paterno || !d.telefono || !d.correo || !d.direccion)
    return 'Completa los campos obligatorios (*).';
  if (!/^\d{10}$/.test(d.telefono)) return 'El teléfono debe tener 10 dígitos.';
  return null;
}

app.post('/api/clientes', async (req, res) => {
  const err = validarCliente(req.body);
  if (err) return res.status(400).json({ error: err });
  try {
    const pool = await poolPromise;
    await pedirCliente(req, pool.request()).query(`
      INSERT INTO dbo.cliente (documento, nombres, apellidos, apellido_materno, telefono, correo,
                               direccion, fecha_registro, activo)
      VALUES (@doc, @nom, @ape, @mat, @tel, @cor, @dir, @fec, @act)`);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.put('/api/clientes/:id', async (req, res) => {
  const err = validarCliente(req.body);
  if (err) return res.status(400).json({ error: err });
  try {
    const pool = await poolPromise;
    const r = await pedirCliente(req, pool.request().input('id', sql.Int, req.params.id)).query(`
      UPDATE dbo.cliente SET documento=@doc, nombres=@nom, apellidos=@ape, apellido_materno=@mat,
             telefono=@tel, correo=@cor, direccion=@dir, fecha_registro=@fec, activo=@act
      WHERE id_cliente=@id`);
    res.json({ ok: r.rowsAffected[0] > 0 });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/clientes/:id', async (req, res) => {
  try {
    const pool = await poolPromise;
    const r = await pool.request()
      .input('id', sql.Int, req.params.id)
      .query('DELETE FROM dbo.cliente WHERE id_cliente = @id');
    res.json({ ok: r.rowsAffected[0] > 0 });
  } catch (e) {
    const msg = /REFERENCE/i.test(e.message)
      ? 'No se puede eliminar: el cliente tiene vehículos u otros registros relacionados.'
      : e.message;
    res.status(500).json({ error: msg });
  }
});
//fin codigo clientes 
// ================= VEHÍCULOS (CRUD) =================
const SELECT_VEH = `
  SELECT id_vehiculo, id_cliente, id_modelo, placa, anio, color,
         numero_serie, kilometraje, activo
  FROM dbo.vehiculo`;

// Combo de modelos
app.get('/api/modelos', async (req, res) => {
  try {
    const pool = await poolPromise;
    const r = await pool.request().query(
      'SELECT id_modelo AS id, nombre AS texto FROM dbo.modelo ORDER BY nombre');
    res.json(r.recordset);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/gestion-vehiculos', async (req, res) => {
  try {
    const pool = await poolPromise;
    const r = await pool.request().query(SELECT_VEH + ' ORDER BY id_vehiculo');
    res.json(r.recordset);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/gestion-vehiculos/:id', async (req, res) => {
  try {
    const pool = await poolPromise;
    const r = await pool.request()
      .input('id', sql.Int, req.params.id)
      .query(SELECT_VEH + ' WHERE id_vehiculo = @id');
    res.json(r.recordset);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

function pedirVehiculo(req, r) {
  const d = req.body;
  return r
    .input('cli', sql.Int, d.id_cliente)
    .input('mod', sql.Int, d.id_modelo)
        .input('pla', sql.VarChar(10), d.placa)
    .input('anio', sql.Int, d.anio)
    .input('col', sql.VarChar(40), d.color)
    .input('ser', sql.VarChar(30), d.numero_serie)
    .input('km', sql.Int, d.kilometraje || 0)
    .input('act', sql.Bit, d.activo ? 1 : 0);
}

function validarVehiculo(d) {
  if (!d.id_cliente || !d.id_modelo || !d.placa || !d.anio || !d.color || !d.numero_serie)
    return 'Completa los campos obligatorios (*).';
  if (d.placa.length > 10) return 'La placa no puede tener más de 10 caracteres.';
  if (d.anio < 1950 || d.anio > 2030) return 'El año debe estar entre 1950 y 2030.';
  return null;
}

app.post('/api/gestion-vehiculos', async (req, res) => {
  const err = validarVehiculo(req.body);
  if (err) return res.status(400).json({ error: err });
  try {
    const pool = await poolPromise;
    await pedirVehiculo(req, pool.request()).query(`
      INSERT INTO dbo.vehiculo (id_cliente, id_modelo, placa, anio, color, numero_serie, kilometraje, activo)
      VALUES (@cli, @mod, @pla, @anio, @col, @ser, @km, @act)`);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.put('/api/gestion-vehiculos/:id', async (req, res) => {
  const err = validarVehiculo(req.body);
  if (err) return res.status(400).json({ error: err });
  try {
    const pool = await poolPromise;
    const r = await pedirVehiculo(req, pool.request().input('id', sql.Int, req.params.id)).query(`
      UPDATE dbo.vehiculo SET id_cliente=@cli, id_modelo=@mod, placa=@pla, anio=@anio,
             color=@col, numero_serie=@ser, kilometraje=@km, activo=@act
      WHERE id_vehiculo=@id`);
    res.json({ ok: r.rowsAffected[0] > 0 });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/gestion-vehiculos/:id', async (req, res) => {
  try {
    const pool = await poolPromise;
    const r = await pool.request()
      .input('id', sql.Int, req.params.id)
      .query('DELETE FROM dbo.vehiculo WHERE id_vehiculo = @id');
    res.json({ ok: r.rowsAffected[0] > 0 });
  } catch (e) {
    const msg = /REFERENCE/i.test(e.message)
      ? 'No se puede eliminar: el vehículo tiene órdenes de servicio relacionadas.'
      : e.message;
    res.status(500).json({ error: msg });
  }
});
//fin codigo clientes

    // ================= PAGOS =================
const SELECT_PAGOS = `
  SELECT id_pago, id_orden, id_metodo AS id_metodo_pago, monto,
         CONVERT(VARCHAR(10), fecha, 23) AS fecha_pago,
         ISNULL(referencia,'') AS referencia
  FROM dbo.pago`;

app.get('/api/ordenes-combo', async (req, res) => {
  try {
    const pool = await poolPromise;
    const r = await pool.request().query(
      "SELECT id_orden AS id, numero + ' (Orden #' + CAST(id_orden AS VARCHAR(10)) + ')' AS texto FROM dbo.orden_servicio ORDER BY id_orden DESC");
    res.json(r.recordset);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/metodos-pago', async (req, res) => {
  try {
    const pool = await poolPromise;
    const r = await pool.request().query(
      'SELECT id_metodo AS id, nombre AS texto FROM dbo.metodo_pago ORDER BY id_metodo');
    res.json(r.recordset);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/pagos', async (req, res) => {
  try {
    const pool = await poolPromise;
    const r = await pool.request().query(SELECT_PAGOS + ' ORDER BY id_pago DESC');
    res.json(r.recordset);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/pagos/:id', async (req, res) => {
  try {
    const pool = await poolPromise;
    const r = await pool.request()
      .input('id', sql.Int, req.params.id)
      .query(SELECT_PAGOS + ' WHERE id_pago = @id');
    res.json(r.recordset);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

function pedirPago(req, r) {
  const d = req.body;
  return r
    .input('ord', sql.Int, d.id_orden)
    .input('met', sql.Int, d.id_metodo_pago)
    .input('monto', sql.Decimal(10, 2), d.monto)
    .input('fec', sql.VarChar(10), d.fecha_pago)
    .input('ref', sql.VarChar(30), d.referencia || null);
}

function validarPago(d) {
  if (!d.id_orden || !d.id_metodo_pago || !d.monto || !d.fecha_pago)
    return 'Completa los campos obligatorios (*).';
  if (Number(d.monto) <= 0) return 'El monto debe ser mayor a 0.';
  if (d.referencia && d.referencia.length > 30)
    return 'La referencia no puede tener más de 30 caracteres.';
  return null;
}

app.post('/api/pagos', async (req, res) => {
  const err = validarPago(req.body);
  if (err) return res.status(400).json({ error: err });
  try {
    const pool = await poolPromise;
    await pedirPago(req, pool.request()).query(`
      INSERT INTO dbo.pago (id_orden, id_metodo, monto, fecha, referencia)
      VALUES (@ord, @met, @monto, @fec, @ref)`);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.put('/api/pagos/:id', async (req, res) => {
  const err = validarPago(req.body);
  if (err) return res.status(400).json({ error: err });
  try {
    const pool = await poolPromise;
    const r = await pedirPago(req, pool.request().input('id', sql.Int, req.params.id)).query(`
      UPDATE dbo.pago SET id_orden=@ord, id_metodo=@met, monto=@monto,
             fecha=@fec, referencia=@ref
      WHERE id_pago=@id`);
    res.json({ ok: r.rowsAffected[0] > 0 });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/pagos/:id', async (req, res) => {
  try {
    const pool = await poolPromise;
    const r = await pool.request()
      .input('id', sql.Int, req.params.id)
      .query('DELETE FROM dbo.pago WHERE id_pago = @id');
    res.json({ ok: r.rowsAffected[0] > 0 });
  } catch (e) { res.status(500).json({ error: e.message }); }
});
//fin codigo pagos
//codigo mecanicos 
// ================= MECÁNICOS (CRUD) =================
const SELECT_MEC = `
  SELECT id_mecanico, documento, nombres AS nombre, apellidos, telefono,
         ISNULL(especialidad,'') AS especialidad,
         CONVERT(VARCHAR(10), fecha_ingreso, 23) AS fecha_ingreso
  FROM dbo.mecanico`;

app.get('/api/gestion-mecanicos', async (req, res) => {
  try {
    const pool = await poolPromise;
    const r = await pool.request().query(SELECT_MEC + ' ORDER BY id_mecanico');
    res.json(r.recordset);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/gestion-mecanicos/:id', async (req, res) => {
  try {
    const pool = await poolPromise;
    const r = await pool.request()
      .input('id', sql.Int, req.params.id)
      .query(SELECT_MEC + ' WHERE id_mecanico = @id');
    res.json(r.recordset);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

function pedirMecanico(req, r) {
  const d = req.body;
  return r
    .input('doc', sql.VarChar(30), d.documento)
    .input('nom', sql.NVarChar(80), d.nombre)
    .input('ape', sql.NVarChar(80), d.apellidos)
    .input('tel', sql.VarChar(20), d.telefono)
    .input('esp', sql.NVarChar(100), d.especialidad)
    .input('fec', sql.VarChar(10), d.fecha_ingreso);
}

function validarMecanico(d) {
  if (!d.documento || !d.nombre || !d.apellidos || !d.telefono || !d.especialidad || !d.fecha_ingreso)
    return 'Completa los campos obligatorios (*).';
  if (!/^\d{10}$/.test(d.telefono)) return 'El teléfono debe tener 10 dígitos.';
  return null;
}

app.post('/api/gestion-mecanicos', async (req, res) => {
  const err = validarMecanico(req.body);
  if (err) return res.status(400).json({ error: err });
  try {
    const pool = await poolPromise;
    await pedirMecanico(req, pool.request()).query(`
      INSERT INTO dbo.mecanico (documento, nombres, apellidos, telefono, especialidad, fecha_ingreso)
      VALUES (@doc, @nom, @ape, @tel, @esp, @fec)`);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.put('/api/gestion-mecanicos/:id', async (req, res) => {
  const err = validarMecanico(req.body);
  if (err) return res.status(400).json({ error: err });
  try {
    const pool = await poolPromise;
    const r = await pedirMecanico(req, pool.request().input('id', sql.Int, req.params.id)).query(`
      UPDATE dbo.mecanico SET documento=@doc, nombres=@nom, apellidos=@ape,
             telefono=@tel, especialidad=@esp, fecha_ingreso=@fec
      WHERE id_mecanico=@id`);
    res.json({ ok: r.rowsAffected[0] > 0 });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/gestion-mecanicos/:id', async (req, res) => {
  try {
    const pool = await poolPromise;
    const r = await pool.request()
      .input('id', sql.Int, req.params.id)
      .query('DELETE FROM dbo.mecanico WHERE id_mecanico = @id');
    res.json({ ok: r.rowsAffected[0] > 0 });
  } catch (e) {
    const msg = /REFERENCE/i.test(e.message)
      ? 'No se puede eliminar: el mecánico tiene órdenes de servicio relacionadas.'
      : e.message;
    res.status(500).json({ error: msg });
  }
});
//fin codigo mecanicos
//inicio codigo repuestos 
// ================= REPUESTOS (CRUD) =================
const SELECT_REP = `
  SELECT id_repuesto, codigo, nombre, id_marca, stock, stock_minimo,
         precio_compra, precio_venta
  FROM dbo.repuesto`;

// Combo de marcas
app.get('/api/marcas', async (req, res) => {
  try {
    const pool = await poolPromise;
    const r = await pool.request().query(
      'SELECT id_marca AS id, nombre AS texto FROM dbo.marca ORDER BY nombre');
    res.json(r.recordset);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/repuestos', async (req, res) => {
  try {
    const pool = await poolPromise;
    const r = await pool.request().query(SELECT_REP + ' ORDER BY id_repuesto');
    res.json(r.recordset);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/repuestos/:id', async (req, res) => {
  try {
    const pool = await poolPromise;
    const r = await pool.request()
      .input('id', sql.Int, req.params.id)
      .query(SELECT_REP + ' WHERE id_repuesto = @id');
    res.json(r.recordset);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

function pedirRepuesto(req, r) {
  const d = req.body;
  return r
    .input('cod', sql.VarChar(30), d.codigo)
    .input('nom', sql.NVarChar(120), d.nombre)
    .input('mar', sql.Int, d.id_marca)
    .input('stk', sql.Int, d.stock)
    .input('min', sql.Int, d.stock_minimo)
    .input('pc', sql.Decimal(10, 2), d.precio_compra)
    .input('pv', sql.Decimal(10, 2), d.precio_venta);
}

function validarRepuesto(d) {
  if (!d.codigo || !d.nombre || !d.id_marca ||
      d.stock === '' || d.stock == null ||
      d.stock_minimo === '' || d.stock_minimo == null ||
      d.precio_compra === '' || d.precio_compra == null ||
      d.precio_venta === '' || d.precio_venta == null)
    return 'Completa los campos obligatorios (*).';
  if (Number(d.stock) < 0 || Number(d.stock_minimo) < 0)
    return 'El stock no puede ser negativo.';
  if (Number(d.precio_compra) < 0 || Number(d.precio_venta) < 0)
    return 'Los precios no pueden ser negativos.';
  if (Number(d.precio_venta) < Number(d.precio_compra))
    return 'El precio de venta no puede ser menor al de compra.';
  return null;
}

app.post('/api/repuestos', async (req, res) => {
  const err = validarRepuesto(req.body);
  if (err) return res.status(400).json({ error: err });
  try {
    const pool = await poolPromise;
    await pedirRepuesto(req, pool.request()).query(`
      INSERT INTO dbo.repuesto (codigo, nombre, id_marca, stock, stock_minimo, precio_compra, precio_venta)
      VALUES (@cod, @nom, @mar, @stk, @min, @pc, @pv)`);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.put('/api/repuestos/:id', async (req, res) => {
  const err = validarRepuesto(req.body);
  if (err) return res.status(400).json({ error: err });
  try {
    const pool = await poolPromise;
    const r = await pedirRepuesto(req, pool.request().input('id', sql.Int, req.params.id)).query(`
      UPDATE dbo.repuesto SET codigo=@cod, nombre=@nom, id_marca=@mar, stock=@stk,
             stock_minimo=@min, precio_compra=@pc, precio_venta=@pv
      WHERE id_repuesto=@id`);
    res.json({ ok: r.rowsAffected[0] > 0 });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/repuestos/:id', async (req, res) => {
  try {
    const pool = await poolPromise;
    const r = await pool.request()
      .input('id', sql.Int, req.params.id)
      .query('DELETE FROM dbo.repuesto WHERE id_repuesto = @id');
    res.json({ ok: r.rowsAffected[0] > 0 });
  } catch (e) {
    const msg = /REFERENCE/i.test(e.message)
      ? 'No se puede eliminar: el repuesto está usado en órdenes de servicio.'
      : e.message;
    res.status(500).json({ error: msg });
  }
});
//fin codigo repuestos
//inicio codigo detalle de servicios
// ================= DETALLE DE SERVICIOS (CRUD) =================
const SELECT_DET = `
  SELECT id_orden, id_tipo_servicio, id_mecanico, horas, precio,
         CAST(ISNULL(horas,0) * precio AS DECIMAL(12,2)) AS subtotal
  FROM dbo.orden_servicio_detalle`;

// Combo de tipos de servicio (con precio base)
app.get('/api/tipos-servicio', async (req, res) => {
  try {
    const pool = await poolPromise;
    const r = await pool.request().query(
      'SELECT id_tipo_servicio AS id, nombre AS texto, precio_base AS precio FROM dbo.tipo_servicio ORDER BY nombre');
    res.json(r.recordset);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/detalles', async (req, res) => {
  try {
    const pool = await poolPromise;
    const r = await pool.request().query(SELECT_DET + ' ORDER BY id_orden, id_tipo_servicio');
    res.json(r.recordset);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/detalles/:orden/:tipo', async (req, res) => {
  try {
    const pool = await poolPromise;
    const r = await pool.request()
      .input('ord', sql.Int, req.params.orden)
      .input('tip', sql.Int, req.params.tipo)
      .query(SELECT_DET + ' WHERE id_orden = @ord AND id_tipo_servicio = @tip');
    res.json(r.recordset);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

function pedirDetalle(req, r) {
  const d = req.body;
  return r
    .input('mec', sql.Int, d.id_mecanico || null)
    .input('hor', sql.Decimal(10, 2), d.horas)
    .input('pre', sql.Decimal(10, 2), d.precio);
}

function validarDetalle(d, conLlave) {
  if (conLlave && (!d.id_orden || !d.id_tipo_servicio))
    return 'Selecciona la orden y el servicio.';
  if (d.horas === '' || d.horas == null || d.precio === '' || d.precio == null)
    return 'Completa los campos obligatorios (*).';
  if (Number(d.horas) <= 0) return 'Las horas deben ser mayores a 0.';
  if (Number(d.precio) < 0) return 'El precio no puede ser negativo.';
  return null;
}

app.post('/api/detalles', async (req, res) => {
  const err = validarDetalle(req.body, true);
  if (err) return res.status(400).json({ error: err });
  try {
    const pool = await poolPromise;
    await pedirDetalle(req, pool.request()
      .input('ord', sql.Int, req.body.id_orden)
      .input('tip', sql.Int, req.body.id_tipo_servicio)).query(`
      INSERT INTO dbo.orden_servicio_detalle (id_orden, id_tipo_servicio, id_mecanico, horas, precio)
      VALUES (@ord, @tip, @mec, @hor, @pre)`);
    res.json({ ok: true });
  } catch (e) {
    const msg = /PRIMARY KEY|duplicate/i.test(e.message)
      ? 'Esa orden ya tiene ese servicio. Usa la pestaña Modificar.'
      : e.message;
    res.status(500).json({ error: msg });
  }
});

app.put('/api/detalles/:orden/:tipo', async (req, res) => {
  const err = validarDetalle(req.body, false);
  if (err) return res.status(400).json({ error: err });
  try {
    const pool = await poolPromise;
    const r = await pedirDetalle(req, pool.request()
      .input('ord', sql.Int, req.params.orden)
      .input('tip', sql.Int, req.params.tipo)).query(`
      UPDATE dbo.orden_servicio_detalle
      SET id_mecanico=@mec, horas=@hor, precio=@pre
      WHERE id_orden=@ord AND id_tipo_servicio=@tip`);
    res.json({ ok: r.rowsAffected[0] > 0 });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/detalles/:orden/:tipo', async (req, res) => {
  try {
    const pool = await poolPromise;
    const r = await pool.request()
      .input('ord', sql.Int, req.params.orden)
      .input('tip', sql.Int, req.params.tipo)
      .query('DELETE FROM dbo.orden_servicio_detalle WHERE id_orden=@ord AND id_tipo_servicio=@tip');
    res.json({ ok: r.rowsAffected[0] > 0 });
  } catch (e) { res.status(500).json({ error: e.message }); }
});
//fin codigo detalle de servicios
// ================= REPUESTOS POR ORDEN (CRUD) =================
const SELECT_OREP = `
  SELECT id_orden, id_repuesto, cantidad, precio_unitario,
         CAST(cantidad * precio_unitario AS DECIMAL(12,2)) AS subtotal
  FROM dbo.orden_repuesto`;

// Combo de repuestos con precio y stock
app.get('/api/repuestos-combo', async (req, res) => {
  try {
    const pool = await poolPromise;
    const r = await pool.request().query(
      `SELECT id_repuesto AS id, codigo + ' - ' + nombre AS texto,
              precio_venta AS precio, stock
       FROM dbo.repuesto ORDER BY nombre`);
    res.json(r.recordset);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/orden-repuestos', async (req, res) => {
  try {
    const pool = await poolPromise;
    const r = await pool.request().query(SELECT_OREP + ' ORDER BY id_orden DESC, id_repuesto');
    res.json(r.recordset);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

function validarOrep(d, conLlave) {
  if (conLlave && (!d.id_orden || !d.id_repuesto))
    return 'Selecciona la orden y el repuesto.';
  if (d.cantidad === '' || d.cantidad == null || d.precio_unitario === '' || d.precio_unitario == null)
    return 'Completa los campos obligatorios (*).';
  if (!Number.isInteger(Number(d.cantidad)) || Number(d.cantidad) <= 0)
    return 'La cantidad debe ser un entero mayor a 0.';
  if (Number(d.precio_unitario) < 0) return 'El precio no puede ser negativo.';
  return null;
}

// Insertar: descuenta stock dentro de una transacción
app.post('/api/orden-repuestos', async (req, res) => {
  const d = req.body;
  const err = validarOrep(d, true);
  if (err) return res.status(400).json({ error: err });
  const pool = await poolPromise;
  const tx = new sql.Transaction(pool);
  try {
    await tx.begin();
    const stk = await new sql.Request(tx)
      .input('rep', sql.Int, d.id_repuesto)
      .query('SELECT stock FROM dbo.repuesto WITH (UPDLOCK) WHERE id_repuesto = @rep');
    if (!stk.recordset.length) throw new Error('El repuesto no existe.');
    if (stk.recordset[0].stock < Number(d.cantidad))
      throw new Error('Stock insuficiente. Disponible: ' + stk.recordset[0].stock);

    await new sql.Request(tx)
      .input('ord', sql.Int, d.id_orden)
      .input('rep', sql.Int, d.id_repuesto)
      .input('cant', sql.Int, d.cantidad)
      .input('pre', sql.Decimal(10, 2), d.precio_unitario)
      .query(`INSERT INTO dbo.orden_repuesto (id_orden, id_repuesto, cantidad, precio_unitario)
              VALUES (@ord, @rep, @cant, @pre)`);

    await new sql.Request(tx)
      .input('rep', sql.Int, d.id_repuesto)
      .input('cant', sql.Int, d.cantidad)
      .query('UPDATE dbo.repuesto SET stock = stock - @cant WHERE id_repuesto = @rep');

    await tx.commit();
    res.json({ ok: true });
  } catch (e) {
    try { await tx.rollback(); } catch (_) {}
    const msg = /PRIMARY KEY|duplicate/i.test(e.message)
      ? 'Esa orden ya tiene ese repuesto. Usa la pestaña Modificar.'
      : e.message;
    res.status(500).json({ error: msg });
  }
});

// Modificar: ajusta el stock según la diferencia de cantidad
app.put('/api/orden-repuestos/:orden/:rep', async (req, res) => {
  const d = req.body;
  const err = validarOrep(d, false);
  if (err) return res.status(400).json({ error: err });
  const pool = await poolPromise;
  const tx = new sql.Transaction(pool);
  try {
    await tx.begin();
    const act = await new sql.Request(tx)
      .input('ord', sql.Int, req.params.orden)
      .input('rep', sql.Int, req.params.rep)
      .query('SELECT cantidad FROM dbo.orden_repuesto WHERE id_orden=@ord AND id_repuesto=@rep');
    if (!act.recordset.length) { await tx.rollback(); return res.json({ ok: false }); }

    const dif = Number(d.cantidad) - act.recordset[0].cantidad; // positivo = se necesita más stock
    const stk = await new sql.Request(tx)
      .input('rep', sql.Int, req.params.rep)
      .query('SELECT stock FROM dbo.repuesto WITH (UPDLOCK) WHERE id_repuesto = @rep');
    if (dif > 0 && stk.recordset[0].stock < dif)
      throw new Error('Stock insuficiente. Disponible: ' + stk.recordset[0].stock);

    await new sql.Request(tx)
      .input('ord', sql.Int, req.params.orden)
      .input('rep', sql.Int, req.params.rep)
      .input('cant', sql.Int, d.cantidad)
      .input('pre', sql.Decimal(10, 2), d.precio_unitario)
      .query(`UPDATE dbo.orden_repuesto SET cantidad=@cant, precio_unitario=@pre
              WHERE id_orden=@ord AND id_repuesto=@rep`);

    await new sql.Request(tx)
      .input('rep', sql.Int, req.params.rep)
      .input('dif', sql.Int, dif)
      .query('UPDATE dbo.repuesto SET stock = stock - @dif WHERE id_repuesto = @rep');

    await tx.commit();
    res.json({ ok: true });
  } catch (e) {
    try { await tx.rollback(); } catch (_) {}
    res.status(500).json({ error: e.message });
  }
});

// Eliminar: devuelve el stock
app.delete('/api/orden-repuestos/:orden/:rep', async (req, res) => {
  const pool = await poolPromise;
  const tx = new sql.Transaction(pool);
  try {
    await tx.begin();
    const act = await new sql.Request(tx)
      .input('ord', sql.Int, req.params.orden)
      .input('rep', sql.Int, req.params.rep)
      .query('SELECT cantidad FROM dbo.orden_repuesto WHERE id_orden=@ord AND id_repuesto=@rep');
    if (!act.recordset.length) { await tx.rollback(); return res.json({ ok: false }); }

    await new sql.Request(tx)
      .input('ord', sql.Int, req.params.orden)
      .input('rep', sql.Int, req.params.rep)
      .query('DELETE FROM dbo.orden_repuesto WHERE id_orden=@ord AND id_repuesto=@rep');

    await new sql.Request(tx)
      .input('rep', sql.Int, req.params.rep)
      .input('cant', sql.Int, act.recordset[0].cantidad)
      .query('UPDATE dbo.repuesto SET stock = stock + @cant WHERE id_repuesto = @rep');

    await tx.commit();
    res.json({ ok: true });
  } catch (e) {
    try { await tx.rollback(); } catch (_) {}
    res.status(500).json({ error: e.message });
  }
});
//fin codigo repuestos por orden
// ================= INDICADORES / GRÁFICAS =================
app.get('/api/indicadores', async (req, res) => {
  try {
    const pool = await poolPromise;
    const q = (txt) => pool.request().query(txt);

    const [kpiOrd, kpiIng, kpiMec, kpiRep, estados, ingresos, mecanicos] = await Promise.all([
      q('SELECT COUNT(*) AS n FROM dbo.orden_servicio'),
      q('SELECT ISNULL(SUM(monto),0) AS n FROM dbo.pago'),
      q('SELECT COUNT(*) AS n FROM dbo.mecanico'),
      q('SELECT COUNT(*) AS n FROM dbo.repuesto WHERE stock <= stock_minimo'),
      q(`SELECT e.nombre, COUNT(o.id_orden) AS total
         FROM dbo.estado_orden e
         LEFT JOIN dbo.orden_servicio o ON o.id_estado = e.id_estado
         GROUP BY e.id_estado, e.nombre ORDER BY e.id_estado`),
      q(`SELECT YEAR(fecha) AS anio, MONTH(fecha) AS mes, SUM(monto) AS total
         FROM dbo.pago GROUP BY YEAR(fecha), MONTH(fecha) ORDER BY anio, mes`),
      q(`SELECT m.nombres + ' ' + m.apellidos AS nombre, COUNT(o.id_orden) AS total
         FROM dbo.mecanico m
         LEFT JOIN dbo.orden_servicio o ON o.id_mecanico_responsable = m.id_mecanico
         GROUP BY m.id_mecanico, m.nombres, m.apellidos ORDER BY total DESC`)
    ]);

    res.json({
      ordenes: kpiOrd.recordset[0].n,
      ingresos: kpiIng.recordset[0].n,
      mecanicos: kpiMec.recordset[0].n,
      bajoStock: kpiRep.recordset[0].n,
      estados: estados.recordset,
      ingresosMes: ingresos.recordset,
      porMecanico: mecanicos.recordset
    });
  } catch (e) { res.status(500).json({ error: e.message }); }
});
//fin codigo indicadores
// ================= TIPOS DE SERVICIO (CRUD) =================
const SELECT_TS = `
  SELECT id_tipo_servicio, nombre, ISNULL(descripcion,'') AS descripcion,
         precio_base, horas_estimadas, activo
  FROM dbo.tipo_servicio`;

app.get('/api/gestion-tipos-servicio', async (req, res) => {
  try {
    const pool = await poolPromise;
    const r = await pool.request().query(SELECT_TS + ' ORDER BY id_tipo_servicio');
    res.json(r.recordset);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/gestion-tipos-servicio/:id', async (req, res) => {
  try {
    const pool = await poolPromise;
    const r = await pool.request()
      .input('id', sql.Int, req.params.id)
      .query(SELECT_TS + ' WHERE id_tipo_servicio = @id');
    res.json(r.recordset);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

function pedirTipoServicio(req, r) {
  const d = req.body;
  return r
    .input('nom', sql.NVarChar(100), d.nombre)
    .input('des', sql.NVarChar(300), d.descripcion)
    .input('pre', sql.Decimal(10, 2), d.precio_base)
    .input('hor', sql.Decimal(5, 2), d.horas_estimadas)
    .input('act', sql.Bit, d.activo ? 1 : 0);
}

function validarTipoServicio(d) {
  if (!d.nombre || !d.descripcion ||
      d.precio_base === '' || d.precio_base == null ||
      d.horas_estimadas === '' || d.horas_estimadas == null)
    return 'Completa los campos obligatorios (*).';
  if (Number(d.precio_base) < 0) return 'El precio base no puede ser negativo.';
  if (Number(d.horas_estimadas) <= 0) return 'Las horas estimadas deben ser mayores a 0.';
  if (d.descripcion.length > 300) return 'La descripción no puede tener más de 300 caracteres.';
  return null;
}

app.post('/api/gestion-tipos-servicio', async (req, res) => {
  const err = validarTipoServicio(req.body);
  if (err) return res.status(400).json({ error: err });
  try {
    const pool = await poolPromise;
    await pedirTipoServicio(req, pool.request()).query(`
      INSERT INTO dbo.tipo_servicio (nombre, descripcion, precio_base, horas_estimadas, activo)
      VALUES (@nom, @des, @pre, @hor, @act)`);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.put('/api/gestion-tipos-servicio/:id', async (req, res) => {
  const err = validarTipoServicio(req.body);
  if (err) return res.status(400).json({ error: err });
  try {
    const pool = await poolPromise;
    const r = await pedirTipoServicio(req, pool.request().input('id', sql.Int, req.params.id)).query(`
      UPDATE dbo.tipo_servicio SET nombre=@nom, descripcion=@des, precio_base=@pre,
             horas_estimadas=@hor, activo=@act
      WHERE id_tipo_servicio=@id`);
    res.json({ ok: r.rowsAffected[0] > 0 });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/gestion-tipos-servicio/:id', async (req, res) => {
  try {
    const pool = await poolPromise;
    const r = await pool.request()
      .input('id', sql.Int, req.params.id)
      .query('DELETE FROM dbo.tipo_servicio WHERE id_tipo_servicio = @id');
    res.json({ ok: r.rowsAffected[0] > 0 });
  } catch (e) {
    const msg = /REFERENCE/i.test(e.message)
      ? 'No se puede eliminar: el servicio está usado en órdenes de servicio.'
      : e.message;
    res.status(500).json({ error: msg });
  }
});
//fin codigo tipos de servicio
// ================= ESTADOS DE ORDEN (CRUD) =================
const SELECT_EST = `
  SELECT id_estado, nombre, ISNULL(descripcion,'') AS descripcion
  FROM dbo.estado_orden`;

app.get('/api/gestion-estados', async (req, res) => {
  try {
    const pool = await poolPromise;
    const r = await pool.request().query(SELECT_EST + ' ORDER BY id_estado');
    res.json(r.recordset);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/gestion-estados/:id', async (req, res) => {
  try {
    const pool = await poolPromise;
    const r = await pool.request()
      .input('id', sql.Int, req.params.id)
      .query(SELECT_EST + ' WHERE id_estado = @id');
    res.json(r.recordset);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

function pedirEstado(req, r) {
  const d = req.body;
  return r
    .input('nom', sql.NVarChar(100), d.nombre)
    .input('des', sql.NVarChar(200), d.descripcion);
}

function validarEstado(d) {
  if (!d.nombre || !d.descripcion) return 'Completa los campos obligatorios (*).';
  if (d.descripcion.length > 200) return 'La descripción no puede tener más de 200 caracteres.';
  return null;
}

app.post('/api/gestion-estados', async (req, res) => {
  const err = validarEstado(req.body);
  if (err) return res.status(400).json({ error: err });
  try {
    const pool = await poolPromise;
    await pedirEstado(req, pool.request()).query(`
      INSERT INTO dbo.estado_orden (nombre, descripcion) VALUES (@nom, @des)`);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.put('/api/gestion-estados/:id', async (req, res) => {
  const err = validarEstado(req.body);
  if (err) return res.status(400).json({ error: err });
  try {
    const pool = await poolPromise;
    const r = await pedirEstado(req, pool.request().input('id', sql.Int, req.params.id)).query(`
      UPDATE dbo.estado_orden SET nombre=@nom, descripcion=@des WHERE id_estado=@id`);
    res.json({ ok: r.rowsAffected[0] > 0 });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/gestion-estados/:id', async (req, res) => {
  try {
    const pool = await poolPromise;
    const r = await pool.request()
      .input('id', sql.Int, req.params.id)
      .query('DELETE FROM dbo.estado_orden WHERE id_estado = @id');
    res.json({ ok: r.rowsAffected[0] > 0 });
  } catch (e) {
    const msg = /REFERENCE/i.test(e.message)
      ? 'No se puede eliminar: el estado está siendo usado por órdenes de servicio.'
      : e.message;
    res.status(500).json({ error: msg });
  }
});
//fin codigo estados de orden
// ================= MODELOS (CRUD) =================
const SELECT_MOD = `
  SELECT id_modelo, nombre, id_marca
  FROM dbo.modelo`;

app.get('/api/gestion-modelos', async (req, res) => {
  try {
    const pool = await poolPromise;
    const r = await pool.request().query(SELECT_MOD + ' ORDER BY id_modelo');
    res.json(r.recordset);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/gestion-modelos/:id', async (req, res) => {
  try {
    const pool = await poolPromise;
    const r = await pool.request()
      .input('id', sql.Int, req.params.id)
      .query(SELECT_MOD + ' WHERE id_modelo = @id');
    res.json(r.recordset);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

function pedirModelo(req, r) {
  const d = req.body;
  return r
    .input('mar', sql.Int, d.id_marca)
    .input('nom', sql.NVarChar(80), d.nombre);
}

function validarModelo(d) {
  if (!d.id_marca || !d.nombre)
    return 'Completa los campos obligatorios (*).';
  if (d.nombre.length > 80) return 'El nombre no puede tener más de 80 caracteres.';
  return null;
}

app.post('/api/gestion-modelos', async (req, res) => {
  const err = validarModelo(req.body);
  if (err) return res.status(400).json({ error: err });
  try {
    const pool = await poolPromise;
    await pedirModelo(req, pool.request()).query(`
      INSERT INTO dbo.modelo (id_marca, nombre)
      VALUES (@mar, @nom)`);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.put('/api/gestion-modelos/:id', async (req, res) => {
  const err = validarModelo(req.body);
  if (err) return res.status(400).json({ error: err });
  try {
    const pool = await poolPromise;
    const r = await pedirModelo(req, pool.request().input('id', sql.Int, req.params.id)).query(`
      UPDATE dbo.modelo SET id_marca=@mar, nombre=@nom
      WHERE id_modelo=@id`);
    res.json({ ok: r.rowsAffected[0] > 0 });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/gestion-modelos/:id', async (req, res) => {
  try {
    const pool = await poolPromise;
    const r = await pool.request()
      .input('id', sql.Int, req.params.id)
      .query('DELETE FROM dbo.modelo WHERE id_modelo = @id');
    res.json({ ok: r.rowsAffected[0] > 0 });
  } catch (e) {
    const msg = /REFERENCE/i.test(e.message)
      ? 'No se puede eliminar: el modelo tiene vehículos relacionados.'
      : e.message;
    res.status(500).json({ error: msg });
  }
});
//fin codigo modelos
// ================= MARCAS (CRUD) =================
const SELECT_MAR = `
  SELECT id_marca, nombre
  FROM dbo.marca`;

app.get('/api/gestion-marcas', async (req, res) => {
  try {
    const pool = await poolPromise;
    const r = await pool.request().query(SELECT_MAR + ' ORDER BY id_marca');
    res.json(r.recordset);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/gestion-marcas/:id', async (req, res) => {
  try {
    const pool = await poolPromise;
    const r = await pool.request()
      .input('id', sql.Int, req.params.id)
      .query(SELECT_MAR + ' WHERE id_marca = @id');
    res.json(r.recordset);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

function pedirMarca(req, r) {
  const d = req.body;
  return r
    .input('nom', sql.NVarChar(80), d.nombre);
}

function validarMarca(d) {
  if (!d.nombre) return 'El nombre es obligatorio (*).';
  if (d.nombre.length > 80) return 'El nombre no puede tener más de 80 caracteres.';
  return null;
}

app.post('/api/gestion-marcas', async (req, res) => {
  const err = validarMarca(req.body);
  if (err) return res.status(400).json({ error: err });
  try {
    const pool = await poolPromise;
    await pedirMarca(req, pool.request()).query(`
      INSERT INTO dbo.marca (nombre) VALUES (@nom)`);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.put('/api/gestion-marcas/:id', async (req, res) => {
  const err = validarMarca(req.body);
  if (err) return res.status(400).json({ error: err });
  try {
    const pool = await poolPromise;
    const r = await pedirMarca(req, pool.request().input('id', sql.Int, req.params.id)).query(`
      UPDATE dbo.marca SET nombre=@nom WHERE id_marca=@id`);
    res.json({ ok: r.rowsAffected[0] > 0 });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/gestion-marcas/:id', async (req, res) => {
  try {
    const pool = await poolPromise;
    const r = await pool.request()
      .input('id', sql.Int, req.params.id)
      .query('DELETE FROM dbo.marca WHERE id_marca = @id');
    res.json({ ok: r.rowsAffected[0] > 0 });
  } catch (e) {
    const msg = /REFERENCE/i.test(e.message)
      ? 'No se puede eliminar: la marca tiene modelos o repuestos relacionados.'
      : e.message;
    res.status(500).json({ error: msg });
  }
});
//fin codigo marcas
app.listen(3000, () => console.log('Servidor en http://localhost:3000'));
