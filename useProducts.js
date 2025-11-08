import { useState, useEffect } from 'react';

export const useProducts = () => {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const isElectron = typeof window !== 'undefined' && window.database;

  useEffect(() => {
    loadInitialData();
  }, []);

  const loadInitialData = async () => {
    setLoading(true);
    setError(null);

    try {
      if (isElectron) {
        // ELECTRON: Cargar desde SQLite
        const result = await window.database.getProducts();
        
        if (result.success) {
          const activeProducts = result.data.filter(p => p.active);
          setProducts(activeProducts);
          
          const uniqueCategories = [...new Set(activeProducts.map(p => p.category))];
          setCategories(uniqueCategories.length > 0 ? uniqueCategories : ['Bebidas', 'Comidas', 'Postres']);
        } else {
          throw new Error(result.error);
        }
      } else {
        // WEB: Cargar desde localStorage
        loadFromLocalStorage();
      }
    } catch (err) {
      console.error('Error cargando productos:', err);
      setError(err.message);
      loadFromLocalStorage();
    } finally {
      setLoading(false);
    }
  };

  const loadFromLocalStorage = () => {
    const savedProducts = localStorage.getItem('dbloom_products');
    const savedCategories = localStorage.getItem('dbloom_categories');
    
    if (savedProducts) {
      const allProducts = JSON.parse(savedProducts);
      setProducts(allProducts.filter(p => p.active));
    } else {
      const defaultProducts = [
        { id: 101, name: 'Café Americano', price: 1800, category: 'Bebidas', active: true },
        { id: 102, name: 'Café Latte', price: 2500, category: 'Bebidas', active: true },
        { id: 103, name: 'Cappuccino', price: 2800, category: 'Bebidas', active: true },
        { id: 201, name: 'Sandwich Club', price: 4500, category: 'Comidas', active: true },
        { id: 301, name: 'Cheesecake', price: 3500, category: 'Postres', active: true }
      ];
      setProducts(defaultProducts);
      localStorage.setItem('dbloom_products', JSON.stringify(defaultProducts));
    }
    
    if (savedCategories) {
      setCategories(JSON.parse(savedCategories));
    } else {
      const defaultCategories = ['Bebidas', 'Comidas', 'Postres', 'Extras'];
      setCategories(defaultCategories);
      localStorage.setItem('dbloom_categories', JSON.stringify(defaultCategories));
    }
  };

  const addProduct = async (productData) => {
    try {
      if (isElectron) {
        const result = await window.database.addProduct({
          name: productData.name,
          price: parseFloat(productData.price),
          category: productData.category,
          description: productData.description || '',
          active: productData.active !== undefined ? productData.active : 1
        });

        if (result.success) {
          await loadInitialData();
          return { success: true, id: result.id };
        } else {
          throw new Error(result.error);
        }
      } else {
        const newProduct = {
          id: Date.now(),
          name: productData.name,
          price: parseFloat(productData.price),
          category: productData.category,
          description: productData.description || '',
          active: true
        };

        const allProducts = [...products, newProduct];
        setProducts(allProducts);
        
        const savedProducts = JSON.parse(localStorage.getItem('dbloom_products') || '[]');
        savedProducts.push(newProduct);
        localStorage.setItem('dbloom_products', JSON.stringify(savedProducts));
        
        return { success: true, id: newProduct.id };
      }
    } catch (err) {
      console.error('Error agregando producto:', err);
      return { success: false, error: err.message };
    }
  };

  const updateProduct = async (id, productData) => {
    try {
      if (isElectron) {
        const result = await window.database.updateProduct(id, {
          name: productData.name,
          price: parseFloat(productData.price),
          category: productData.category,
          description: productData.description || '',
          active: productData.active !== undefined ? productData.active : 1
        });

        if (result.success) {
          await loadInitialData();
          return { success: true };
        } else {
          throw new Error(result.error);
        }
      } else {
        const savedProducts = JSON.parse(localStorage.getItem('dbloom_products') || '[]');
        const updatedProducts = savedProducts.map(p => 
          p.id === id ? { ...p, ...productData } : p
        );
        
        localStorage.setItem('dbloom_products', JSON.stringify(updatedProducts));
        setProducts(updatedProducts.filter(p => p.active));
        
        return { success: true };
      }
    } catch (err) {
      console.error('Error actualizando producto:', err);
      return { success: false, error: err.message };
    }
  };

  const deleteProduct = async (id) => {
    try {
      if (isElectron) {
        const result = await window.database.deleteProduct(id);

        if (result.success) {
          await loadInitialData();
          return { success: true };
        } else {
          throw new Error(result.error);
        }
      } else {
        const savedProducts = JSON.parse(localStorage.getItem('dbloom_products') || '[]');
        const updatedProducts = savedProducts.map(p => 
          p.id === id ? { ...p, active: false } : p
        );
        
        localStorage.setItem('dbloom_products', JSON.stringify(updatedProducts));
        setProducts(updatedProducts.filter(p => p.active));
        
        return { success: true };
      }
    } catch (err) {
      console.error('Error eliminando producto:', err);
      return { success: false, error: err.message };
    }
  };

  const toggleProductStatus = async (id) => {
    const product = products.find(p => p.id === id);
    if (!product) return { success: false, error: 'Producto no encontrado' };
    return await updateProduct(id, { ...product, active: !product.active });
  };

  const addCategory = async (categoryName) => {
    if (categories.includes(categoryName)) {
      return { success: false, error: 'La categoría ya existe' };
    }

    const newCategories = [...categories, categoryName];
    setCategories(newCategories);
    localStorage.setItem('dbloom_categories', JSON.stringify(newCategories));
    
    return { success: true };
  };

  const deleteCategory = async (categoryName) => {
    const newCategories = categories.filter(c => c !== categoryName);
    setCategories(newCategories);
    localStorage.setItem('dbloom_categories', JSON.stringify(newCategories));
    
    return { success: true };
  };

  return {
    products,
    categories,
    loading,
    error,
    addProduct,
    updateProduct,
    deleteProduct,
    toggleProductStatus,
    addCategory,
    deleteCategory,
    reload: loadInitialData,
    isElectron
  };
};

export default useProducts;