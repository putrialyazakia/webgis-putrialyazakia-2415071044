const express = require('express');
const { Pool } = require('pg');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(__dirname));

const pool = new Pool({
  user: 'postgres',
  host: 'localhost',
  database: 'webgis_db',
  password: 'Alya2007',
  port: 5432,
});

app.get('/', (req, res) => res.json({ message: 'WebGIS Lampung API' }));

app.get('/api/wilayah', async (req, res) => {
  try {
    const result = await pool.query(`SELECT id_wilayah, nama_kabupaten, nama_bupati, ST_AsGeoJSON(geom)::json AS geometry FROM wilayah`);
    res.json({ type:'FeatureCollection', features: result.rows.map(r => ({ type:'Feature', geometry: r.geometry, properties:{ id: r.id_wilayah, nama: r.nama_kabupaten, bupati: r.nama_bupati }}))});
  } catch(e){ res.status(500).json({error:e.message}); }
});

app.get('/api/jalan', async (req, res) => {
  try {
    const result = await pool.query(`SELECT id_jalan, nama_jalan, ST_AsGeoJSON(geom)::json AS geometry FROM jalan`);
    res.json({ type:'FeatureCollection', features: result.rows.map(r => ({ type:'Feature', geometry: r.geometry, properties:{ id: r.id_jalan, nama: r.nama_jalan }}))});
  } catch(e){ res.status(500).json({error:e.message}); }
});

app.get('/api/tower', async (req, res) => {
  try {
    const result = await pool.query(`SELECT t.id_tower, p.provider, p.jenis_jaringan, p.produk, p.alamat_kantor_pusat, ST_X(t.geom) as lng, ST_Y(t.geom) as lat FROM tower_seluler t JOIN provider p ON t.id_provider = p.id_provider`);
    res.json({ type:'FeatureCollection', features: result.rows.map(r => ({ type:'Feature', geometry:{ type:'Point', coordinates:[r.lng, r.lat] }, properties:{ id: r.id_tower, provider: r.provider, jaringan: r.jenis_jaringan, produk: r.produk, alamat: r.alamat_kantor_pusat }}))});
  } catch(e){ res.status(500).json({error:e.message}); }
});

app.get('/api/lahan', async (req, res) => {
  try {
    const result = await pool.query(`SELECT id_lahan, penggunaan_lahan, ST_AsGeoJSON(geom)::json AS geometry FROM penggunaan_lahan`);
    res.json({ type:'FeatureCollection', features: result.rows.map(r => ({ type:'Feature', geometry: r.geometry, properties:{ id: r.id_lahan, jenis: r.penggunaan_lahan }}))});
  } catch(e){ res.status(500).json({error:e.message}); }
});

app.get('/api/provider', async (req, res) => {
  try {
    const result = await pool.query(`SELECT p.id_provider, p.provider, p.jenis_jaringan, p.pemilik_saham, p.produk, p.alamat_kantor_pusat, COUNT(t.id_tower) as jumlah_tower FROM provider p LEFT JOIN tower_seluler t ON p.id_provider = t.id_provider GROUP BY p.id_provider, p.provider, p.jenis_jaringan, p.pemilik_saham, p.produk, p.alamat_kantor_pusat ORDER BY p.provider`);
    res.json(result.rows);
  } catch(e){ res.status(500).json({error:e.message}); }
});

app.get('/api/statistik', async (req, res) => {
  try {
    const tower = await pool.query('SELECT COUNT(*) FROM tower_seluler');
    const wilayah = await pool.query('SELECT COUNT(*) FROM wilayah');
    const jalan = await pool.query('SELECT COUNT(*) FROM jalan');
    const lahan = await pool.query('SELECT COUNT(*) FROM penggunaan_lahan');
    const provider = await pool.query('SELECT COUNT(*) FROM provider');
    res.json({ tower: tower.rows[0].count, wilayah: wilayah.rows[0].count, jalan: jalan.rows[0].count, lahan: lahan.rows[0].count, provider: provider.rows[0].count });
  } catch(e){ res.status(500).json({error:e.message}); }
});

// SAVE JALAN (linestring)
app.post('/api/save/jalan', async (req, res) => {
  try {
    const { nama_jalan, geojson } = req.body;
    const result = await pool.query(
      `INSERT INTO jalan (id_jalan, nama_jalan, geom) VALUES ((SELECT LPAD((COALESCE(MAX(id_jalan::int),9)+1)::text,2,'0') FROM jalan), $1, ST_SetSRID(ST_GeomFromGeoJSON($2),4326)) RETURNING id_jalan`,
      [nama_jalan, JSON.stringify(geojson)]
    );
    res.json({ success: true, id: result.rows[0].id_jalan });
  } catch(e){ res.status(500).json({error:e.message}); }
});

// SAVE WILAYAH (polygon)
app.post('/api/save/wilayah', async (req, res) => {
  try {
    const { nama_kabupaten, nama_bupati, geojson } = req.body;
    const result = await pool.query(
      `INSERT INTO wilayah (id_wilayah, nama_kabupaten, nama_bupati, geom) VALUES ((SELECT LPAD((COALESCE(MAX(id_wilayah::int),9)+1)::text,2,'0') FROM wilayah), $1, $2, ST_SetSRID(ST_GeomFromGeoJSON($3),4326)) RETURNING id_wilayah`,
      [nama_kabupaten, nama_bupati, JSON.stringify(geojson)]
    );
    res.json({ success: true, id: result.rows[0].id_wilayah });
  } catch(e){ res.status(500).json({error:e.message}); }
});

// SAVE LAHAN (polygon)
app.post('/api/save/lahan', async (req, res) => {
  try {
    const { penggunaan_lahan, geojson } = req.body;
    const result = await pool.query(
      `INSERT INTO penggunaan_lahan (id_lahan, penggunaan_lahan, geom) VALUES ((SELECT LPAD((COALESCE(MAX(id_lahan::int),9)+1)::text,2,'0') FROM penggunaan_lahan), $1, ST_SetSRID(ST_GeomFromGeoJSON($2),4326)) RETURNING id_lahan`,
      [penggunaan_lahan, JSON.stringify(geojson)]
    );
    res.json({ success: true, id: result.rows[0].id_lahan });
  } catch(e){ res.status(500).json({error:e.message}); }
});

// SAVE TOWER (point)
app.post('/api/save/tower', async (req, res) => {
  try {
    const { id_provider, geojson } = req.body;
    const result = await pool.query(
      `INSERT INTO tower_seluler (id_tower, id_provider, geom) VALUES ((SELECT LPAD((COALESCE(MAX(id_tower::int),9)+1)::text,2,'0') FROM tower_seluler), $1, ST_SetSRID(ST_GeomFromGeoJSON($2),4326)) RETURNING id_tower`,
      [id_provider, JSON.stringify(geojson)]
    );
    res.json({ success: true, id: result.rows[0].id_tower });
  } catch(e){ res.status(500).json({error:e.message}); }
});

app.listen(3000, () => console.log('Server WebGIS Lampung: http://localhost:3000'));