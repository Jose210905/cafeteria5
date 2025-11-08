const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');
const { app } = require('electron');

// ===============================================
// CONFIGURACIÓN DE LA BASE DE DATOS
// ===============================================
const userDataPath = app.getPath('userData');
const dbPath = path.join(userDataPath, 'dbloom-pos.db');
const backupPath = path.join(userDataPath, 'backups');

// Crear carpeta de backups si no existe
if (!fs.existsSync(backupPath)) {
  fs.mkdirSync(backupPath, { recursive: true });
}

// Crear/conectar base de datos
const db = new Database(dbPath, { verbose: console.log });

// Habilitar foreign keys
db.pragma('foreign_keys = ON');

console.log('Database initialized at:', dbPath);

// ===============================================
// INICIALIZAR TABLAS
// ===============================================
function initializeDatabase() {
  // ============================================
  // TABLA: products
  // ============================================
  db.exec(`
    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT,
      price REAL NOT NULL,
      category TEXT NOT NULL,
      active INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Índices para products
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_products_category ON products(category);
    CREATE INDEX IF NOT EXISTS idx_products_active ON products(active);
  `);

  // ============================================
  // TABLA: categories
  // ============================================
  db.exec(`
    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      icon TEXT,
      sort_order INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // ============================================
  // TABLA: sales
  // ============================================
  db.exec(`
    CREATE TABLE IF NOT EXISTS sales (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      table_id INTEGER,
      customer_name TEXT,
      subtotal REAL NOT NULL,
      iva REAL NOT NULL,
      total REAL NOT NULL,
      payment_method TEXT NOT NULL,
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Índices para sales
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_sales_date ON sales(created_at);
    CREATE INDEX IF NOT EXISTS idx_sales_payment ON sales(payment_method);
  `);

  // ============================================
  // TABLA: sale_items
  // ============================================
  db.exec(`
    CREATE TABLE IF NOT EXISTS sale_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sale_id INTEGER NOT NULL,
      product_id INTEGER,
      product_name TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      unit_price REAL NOT NULL,
      subtotal REAL NOT NULL,
      modifiers TEXT,
      FOREIGN KEY (sale_id) REFERENCES sales(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL
    )
  `);

  // Índice para sale_items
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_sale_items_sale ON sale_items(sale_id);
  `);

  // ============================================
  // TABLA: tables (opcional)
  // ============================================
  db.exec(`
    CREATE TABLE IF NOT EXISTS tables (
      id INTEGER PRIMARY KEY,
      capacity INTEGER NOT NULL,
      status TEXT DEFAULT 'available',
      customer_name TEXT,
      occupied_time DATETIME,
      current_amount REAL DEFAULT 0,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // ============================================
  // INSERTAR CATEGORÍAS POR DEFECTO
  // ============================================
  const categoriesCount = db.prepare('SELECT COUNT(*) as count FROM categories').get();
  
  if (categoriesCount.count === 0) {
    const insertCategory = db.prepare(`
      INSERT INTO categories (name, icon, sort_order) VALUES (?, ?, ?)
    `);
    
    const categories = [
      ['Bebidas', '☕', 1],
      ['Comidas', '🍽️', 2],
      ['Postres', '🍰', 3],
      ['Extras', '📦', 4]
    ];
    
    const insertMany = db.transaction((cats) => {
      for (const cat of cats) insertCategory.run(cat);
    });
    
    insertMany(categories);
    console.log('Default categories inserted');
  }

  // ============================================
  // INSERTAR PRODUCTOS POR DEFECTO
  // ============================================
  const productsCount = db.prepare('SELECT COUNT(*) as count FROM products').get();
  
  if (productsCount.count === 0) {
    const insertProduct = db.prepare(`
      INSERT INTO products (name, description, price, category, active)
      VALUES (?, ?, ?, ?, 1)
    `);
    
    const products = [
      // Bebidas
      ['Café Americano', 'Café negro filtrado', 1800, 'Bebidas'],
      ['Café Latte', 'Espresso con leche vaporizada', 2500, 'Bebidas'],
      ['Cappuccino', 'Espresso con espuma de leche', 2800, 'Bebidas'],
      ['Chocolate Caliente', 'Chocolate con leche caliente', 2200, 'Bebidas'],
      
      // Comidas
      ['Sandwich Club', 'Triple sandwich con pollo y tocino', 4500, 'Comidas'],
      ['Empanada', 'Empanada de carne o pollo', 1800, 'Comidas'],
      ['Croissant Jamón y Queso', 'Croissant relleno', 3200, 'Comidas'],
      
      // Postres
      ['Cheesecake', 'Tarta de queso con frutos rojos', 3500, 'Postres'],
      ['Brownie con Helado', 'Brownie de chocolate con helado', 3200, 'Postres']
    ];
    
    const insertMany = db.transaction((prods) => {
      for (const prod of prods) insertProduct.run(prod);
    });
    
    insertMany(products);
    console.log('Default products inserted');
  }

  console.log('Database initialized successfully');
}

// ===============================================
// QUERIES PREPARADAS - PRODUCTOS
// ===============================================
const productQueries = {
  getAll: db.prepare('SELECT * FROM products WHERE active = 1 ORDER BY category, name'),
  getAllIncludingInactive: db.prepare('SELECT * FROM products ORDER BY category, name'),
  getById: db.prepare('SELECT * FROM products WHERE id = ?'),
  getByCategory: db.prepare('SELECT * FROM products WHERE category = ? AND active = 1'),
  
  add: db.prepare(`
    INSERT INTO products (name, description, price, category, active)
    VALUES (?, ?, ?, ?, ?)
  `),
  
  update: db.prepare(`
    UPDATE products 
    SET name = ?, description = ?, price = ?, category = ?, active = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `),
  
  delete: db.prepare('UPDATE products SET active = 0, updated_at = CURRENT_TIMESTAMP WHERE id = ?'),
  
  hardDelete: db.prepare('DELETE FROM products WHERE id = ?')
};

// ===============================================
// QUERIES PREPARADAS - CATEGORÍAS
// ===============================================
const categoryQueries = {
  getAll: db.prepare('SELECT * FROM categories ORDER BY sort_order, name'),
  
  add: db.prepare(`
    INSERT INTO categories (name, icon, sort_order)
    VALUES (?, ?, ?)
  `),
  
  delete: db.prepare('DELETE FROM categories WHERE id = ?'),
  
  updateOrder: db.prepare('UPDATE categories SET sort_order = ? WHERE id = ?')
};

// ===============================================
// QUERIES PREPARADAS - VENTAS
// ===============================================
const saleQueries = {
  add: db.prepare(`
    INSERT INTO sales (table_id, customer_name, subtotal, iva, total, payment_method, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `),
  
  getById: db.prepare('SELECT * FROM sales WHERE id = ?'),
  
  getByDate: db.prepare(`
    SELECT * FROM sales 
    WHERE DATE(created_at) = DATE(?)
    ORDER BY created_at DESC
  `),
  
  getByDateRange: db.prepare(`
    SELECT * FROM sales 
    WHERE DATE(created_at) BETWEEN DATE(?) AND DATE(?)
    ORDER BY created_at DESC
  `),
  
  getDailySummary: db.prepare(`
    SELECT 
      payment_method,
      COUNT(*) as count,
      SUM(total) as total
    FROM sales
    WHERE DATE(created_at) = DATE(?)
    GROUP BY payment_method
  `),
  
  getTopProducts: db.prepare(`
    SELECT 
      product_name,
      SUM(quantity) as total_quantity,
      SUM(subtotal) as total_revenue
    FROM sale_items
    WHERE sale_id IN (
      SELECT id FROM sales 
      WHERE DATE(created_at) BETWEEN DATE(?) AND DATE(?)
    )
    GROUP BY product_name
    ORDER BY total_quantity DESC
    LIMIT ?
  `)
};

// ===============================================
// QUERIES PREPARADAS - ITEMS DE VENTA
// ===============================================
const saleItemQueries = {
  add: db.prepare(`
    INSERT INTO sale_items (sale_id, product_id, product_name, quantity, unit_price, subtotal, modifiers)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `),
  
  getBySale: db.prepare('SELECT * FROM sale_items WHERE sale_id = ?')
};

// ===============================================
// QUERIES PREPARADAS - MESAS
// ===============================================
const tableQueries = {
  getAll: db.prepare('SELECT * FROM tables ORDER BY id'),
  
  getById: db.prepare('SELECT * FROM tables WHERE id = ?'),
  
  upsert: db.prepare(`
    INSERT INTO tables (id, capacity, status, customer_name, occupied_time, current_amount, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(id) DO UPDATE SET
      capacity = excluded.capacity,
      status = excluded.status,
      customer_name = excluded.customer_name,
      occupied_time = excluded.occupied_time,
      current_amount = excluded.current_amount,
      updated_at = CURRENT_TIMESTAMP
  `)
};

// ===============================================
// FUNCIONES DE ALTO NIVEL
// ===============================================

// Agregar venta completa (transacción)
function addSaleWithItems(saleData, items) {
  const addSaleTransaction = db.transaction((sale, itemsList) => {
    // Insertar venta
    const result = saleQueries.add.run(
      sale.table_id,
      sale.customer_name,
      sale.subtotal,
      sale.iva,
      sale.total,
      sale.payment_method,
      sale.notes || null
    );
    
    const saleId = result.lastInsertRowid;
    
    // Insertar items
    for (const item of itemsList) {
      saleItemQueries.add.run(
        saleId,
        item.product_id || null,
        item.product_name,
        item.quantity,
        item.unit_price,
        item.subtotal,
        item.modifiers ? JSON.stringify(item.modifiers) : null
      );
    }
    
    return { id: saleId, success: true };
  });
  
  return addSaleTransaction(saleData, items);
}

// Obtener venta completa con items
function getSaleWithItems(saleId) {
  const sale = saleQueries.getById.get(saleId);
  if (!sale) return null;
  
  const items = saleItemQueries.getBySale.all(saleId);
  
  return {
    ...sale,
    items: items.map(item => ({
      ...item,
      modifiers: item.modifiers ? JSON.parse(item.modifiers) : []
    }))
  };
}

// Obtener reporte diario
function getDailyReport(date) {
  const sales = saleQueries.getByDate.all(date);
  const summary = saleQueries.getDailySummary.all(date);
  
  const totalSales = sales.length;
  const totalRevenue = sales.reduce((sum, sale) => sum + sale.total, 0);
  const averageTicket = totalSales > 0 ? totalRevenue / totalSales : 0;
  
  return {
    date,
    totalSales,
    totalRevenue,
    averageTicket,
    byPaymentMethod: summary,
    sales
  };
}

// Crear backup
function createBackup() {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupFile = path.join(backupPath, `backup-${timestamp}.db`);
  
  try {
    db.backup(backupFile);
    console.log('Backup created:', backupFile);
    return { success: true, path: backupFile };
  } catch (error) {
    console.error('Error creating backup:', error);
    return { success: false, error: error.message };
  }
}

// Limpiar backups antiguos (mantener últimos 30)
function cleanOldBackups() {
  try {
    const files = fs.readdirSync(backupPath)
      .filter(f => f.startsWith('backup-') && f.endsWith('.db'))
      .map(f => ({
        name: f,
        path: path.join(backupPath, f),
        time: fs.statSync(path.join(backupPath, f)).mtime.getTime()
      }))
      .sort((a, b) => b.time - a.time);
    
    // Mantener solo los últimos 30
    if (files.length > 30) {
      for (let i = 30; i < files.length; i++) {
        fs.unlinkSync(files[i].path);
        console.log('Deleted old backup:', files[i].name);
      }
    }
    
    return { success: true, kept: Math.min(files.length, 30) };
  } catch (error) {
    console.error('Error cleaning old backups:', error);
    return { success: false, error: error.message };
  }
}

// ===============================================
// EXPORTAR
// ===============================================
module.exports = {
  db,
  initializeDatabase,
  
  // Queries
  productQueries,
  categoryQueries,
  saleQueries,
  saleItemQueries,
  tableQueries,
  
  // Funciones de alto nivel
  addSaleWithItems,
  getSaleWithItems,
  getDailyReport,
  createBackup,
  cleanOldBackups
};

// Inicializar al importar
initializeDatabase();

// Backup automático diario
setInterval(() => {
  createBackup();
  cleanOldBackups();
}, 24 * 60 * 60 * 1000); // Cada 24 horas