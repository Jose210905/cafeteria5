import { useState, useEffect } from 'react';

export const useTables = () => {
  const [tables, setTables] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadTables();
  }, []);

  const loadTables = () => {
    const saved = localStorage.getItem('dbloom_tables');
    
    if (saved) {
      setTables(JSON.parse(saved));
    } else {
      const defaultTables = [
        { id: 1, status: 'available', capacity: 4, occupiedTime: null, amount: 0, customerName: '', order: null },
        { id: 2, status: 'available', capacity: 4, occupiedTime: null, amount: 0, customerName: '', order: null },
        { id: 3, status: 'available', capacity: 2, occupiedTime: null, amount: 0, customerName: '', order: null },
        { id: 4, status: 'available', capacity: 6, occupiedTime: null, amount: 0, customerName: '', order: null },
        { id: 5, status: 'available', capacity: 4, occupiedTime: null, amount: 0, customerName: '', order: null },
        { id: 6, status: 'available', capacity: 2, occupiedTime: null, amount: 0, customerName: '', order: null }
      ];
      setTables(defaultTables);
      saveTables(defaultTables);
    }
    
    setLoading(false);
  };

  const saveTables = (updatedTables) => {
    localStorage.setItem('dbloom_tables', JSON.stringify(updatedTables));
    setTables(updatedTables);
  };

  const updateTable = (tableId, updates) => {
    const updatedTables = tables.map(table => 
      table.id === tableId ? { ...table, ...updates } : table
    );
    saveTables(updatedTables);
  };

  const sendToKitchen = (tableId, orderData) => {
    updateTable(tableId, {
      status: 'preparing',
      order: orderData,
      amount: orderData.total
    });
  };

  return {
    tables,
    loading,
    updateTable,
    sendToKitchen,
    reload: loadTables
  };
};

export const useSales = () => {
  const isElectron = typeof window !== 'undefined' && window.database;

  const recordSale = async (saleData) => {
    try {
      if (isElectron) {
        const result = await window.database.addSale({
          total: saleData.total,
          payment_method: saleData.paymentMethod,
          items: JSON.stringify(saleData.items)
        });

        if (!result.success) {
          throw new Error(result.error);
        }

        saveSaleToLocalStorage(saleData);
        return { success: true, id: result.id };
      } else {
        return saveSaleToLocalStorage(saleData);
      }
    } catch (err) {
      console.error('Error registrando venta:', err);
      return { success: false, error: err.message };
    }
  };

  const saveSaleToLocalStorage = (saleData) => {
    const sales = JSON.parse(localStorage.getItem('dbloom_daily_sales') || '[]');
    const newSale = {
      id: Date.now(),
      tableId: saleData.tableId,
      items: saleData.items,
      total: saleData.total,
      paymentMethod: saleData.paymentMethod,
      timestamp: new Date().toISOString()
    };
    
    sales.push(newSale);
    localStorage.setItem('dbloom_daily_sales', JSON.stringify(sales));
    
    return { success: true, id: newSale.id };
  };

  return {
    recordSale,
    isElectron
  };
};

export default useTables;