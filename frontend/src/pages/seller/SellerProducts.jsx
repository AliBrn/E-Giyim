import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import './SellerProducts.css';
import '../seller/SellerDashboard.css';
// 🔥 1. DÜZELTME: Dosya yolunu senin klasör yapına göre ayarladım
import SellerSidebar from './components/SellerSidebar';
import { API_URL } from '../../config';

const SellerProducts = () => {
  const navigate = useNavigate();
  const sellerString = sessionStorage.getItem("seller");
  const seller = sellerString ? JSON.parse(sellerString) : null;
  const sellerId = seller?.SellerID;

  // Ürünler ve Arama
  const [products, setProducts] = useState([]);
  const [filteredProducts, setFilteredProducts] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");

  // Dinamik Filtre Seçenekleri
  const [availableFilters, setAvailableFilters] = useState({
    brands: [],
    colors: [],
    genders: [],
    seasons: [],
    usages: [],
    categories: []
  });

  // Kullanıcının Seçtiği Filtreler
  const [selectedFilters, setSelectedFilters] = useState({
    brands: [],
    colors: [],
    genders: [],
    seasons: [],
    usages: [],
    categories: []
  });

  // 🌍 İNGİLİZCE -> TÜRKÇE ÇEVİRİ SÖZLÜĞÜ
  const dictionary = {
    "Men": "Erkek", "Women": "Kadın", "Boys": "Erkek Çocuk", "Girls": "Kız Çocuk", "Unisex": "Unisex",
    "White": "Beyaz", "Black": "Siyah", "Red": "Kırmızı", "Blue": "Mavi", "Navy Blue": "Lacivert",
    "Green": "Yeşil", "Grey": "Gri", "Yellow": "Sarı", "Pink": "Pembe", "Purple": "Mor",
    "Brown": "Kahverengi", "Maroon": "Bordo", "Rust": "Kiremit", "Orange": "Turuncu", "Beige": "Bej", "Multi": "Çok Renkli",
    "Summer": "Yaz", "Winter": "Kış", "Fall": "Sonbahar", "Spring": "İlkbahar",
    "Casual": "Günlük", "Formal": "Resmi/Klasik", "Ethnic": "Etnik", "Sports": "Spor", "Party": "Parti",
    "Tshirts": "Tişört", "Shirts": "Gömlek", "Jeans": "Kot Pantolon", "Trousers": "Kumaş Pantolon",
    "Jackets": "Ceket/Mont", "Sweatshirts": "Sweatshirt", "Tops": "Bluz/Büstiyer", "Kurtas": "Tunik",
    "Nightdress": "Gecelik", "Shorts": "Şort"
  };

  const t = (text) => dictionary[text] || text;

  // 1. Verileri ve Filtre Seçeneklerini Çek
  useEffect(() => {
    if (!seller) {
      navigate('/seller/login');
      return;
    }

    // A) Ürünleri Çek
    fetch(`${API_URL}/api/seller/products/${sellerId}`)
      .then(res => res.json())
      .then(data => {
        setProducts(data);
        setFilteredProducts(data);
      })
      .catch(err => console.error("Ürün hatası:", err));

    // B) Filtre Seçeneklerini Çek
    fetch(`${API_URL}/api/seller/filter-options/${sellerId}`)
      .then(res => res.json())
      .then(data => {
        setAvailableFilters(data);
      })
      .catch(err => console.error("Filtre hatası:", err));

  }, [sellerId, navigate, seller]); // Dependency array güncellendi

  // 2. Filtre ve Arama Mantığı
  useEffect(() => {
    let result = products;

    if (searchTerm) {
      const lowerText = searchTerm.toLowerCase();
      result = result.filter(p => 
        (p.ProductName && p.ProductName.toLowerCase().includes(lowerText)) || 
        (p.Category && t(p.Category).toLowerCase().includes(lowerText))
      );
    }

    if (selectedFilters.brands.length > 0) result = result.filter(p => p.Brand && selectedFilters.brands.includes(p.Brand));
    if (selectedFilters.colors.length > 0) result = result.filter(p => p.Color && selectedFilters.colors.includes(p.Color));
    if (selectedFilters.genders.length > 0) result = result.filter(p => p.Gender && selectedFilters.genders.includes(p.Gender));
    if (selectedFilters.seasons.length > 0) result = result.filter(p => p.Season && selectedFilters.seasons.includes(p.Season));
    if (selectedFilters.usages.length > 0) result = result.filter(p => p.Usage && selectedFilters.usages.includes(p.Usage));
    if (selectedFilters.categories.length > 0) result = result.filter(p => p.Category && selectedFilters.categories.includes(p.Category));

    setFilteredProducts(result);
  }, [searchTerm, selectedFilters, products]);

  const handleFilterChange = (type, value) => {
    setSelectedFilters(prev => {
      const currentList = prev[type];
      if (currentList.includes(value)) {
        return { ...prev, [type]: currentList.filter(item => item !== value) };
      } else {
        return { ...prev, [type]: [...currentList, value] };
      }
    });
  };

  const handleDelete = async (e, productId) => {
    e.stopPropagation(); 
    if (!window.confirm("Bu ürünü silmek istediğinize emin misiniz?")) return;

    try {
        const response = await fetch(`${API_URL}/api/seller/delete-product/${productId}`, {
            method: 'DELETE'
        });

        if (response.ok) {
            const kalanUrunler = products.filter(p => p.ProductID !== productId);
            setProducts(kalanUrunler);
            setFilteredProducts(prev => prev.filter(p => p.ProductID !== productId));
            alert("Ürün başarıyla silindi.");
        } else {
            alert("Silme işlemi başarısız oldu.");
        }
    } catch (err) {
        console.error("Silme hatası:", err);
        alert("Sunucuya ulaşılamadı.");
    }
  };

  const formatMoney = (amount) => {
    return new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' }).format(amount);
  };

  return (
    <div className="dashboard-container">
      {/* 🔥 2. DÜZELTME: Sidebar artık tek satır ve 'products' aktif */}
      <SellerSidebar activePage="products" />

      {/* İÇERİK */}
      <div className="main-content products-page-container">
        
        {/* ÜST BAŞLIK */}
        <div className="products-header">
          <h2>📦 Ürün Yönetimi ({filteredProducts.length})</h2>
          <div className="search-box">
            <span className="search-icon">🔍</span>
            <input 
              type="text" 
              placeholder="Ürün adı, kod veya kategori ara..." 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
        </div>

        {/* GÖVDE: FİLTRE + ÜRÜNLER */}
        <div className="products-content-wrapper">
          
          {/* SOL FİLTRE PANELİ */}
          <div className="filter-sidebar">
            <div style={{display:'flex', justifyContent:'space-between', alignItems:'center'}}>
                <h3 style={{marginTop:0, color:'#2f3b2c'}}>Filtrele</h3>
                <small style={{cursor:'pointer', color:'red'}} onClick={() => setSelectedFilters({brands:[], colors:[], genders:[], seasons:[], usages:[], categories:[]})}>Temizle</small>
            </div>

            {/* Kategori */}
            {availableFilters.categories.length > 0 && (
              <div className="filter-group">
                <div className="filter-title">Kategori</div>
                <div className="filter-options">
                  {availableFilters.categories.map(cat => (
                    <label key={cat} className="filter-checkbox">
                      <input type="checkbox" onChange={() => handleFilterChange('categories', cat)} checked={selectedFilters.categories.includes(cat)} />
                      {t(cat)}
                    </label>
                  ))}
                </div>
              </div>
            )}

            {/* Marka */}
            {availableFilters.brands.length > 0 && (
              <div className="filter-group">
                <div className="filter-title">Marka</div>
                <div className="filter-options">
                  {availableFilters.brands.map(brand => (
                    <label key={brand} className="filter-checkbox">
                      <input type="checkbox" onChange={() => handleFilterChange('brands', brand)} checked={selectedFilters.brands.includes(brand)} />
                      {brand}
                    </label>
                  ))}
                </div>
              </div>
            )}
            
            {/* Diğer filtreler (Cinsiyet, Renk, Sezon, Kullanım) kod kalabalığı olmasın diye buradaki mantık aynı devam ediyor... */}
            {availableFilters.genders.length > 0 && (
              <div className="filter-group">
                <div className="filter-title">Cinsiyet</div>
                <div className="filter-options">
                  {availableFilters.genders.map(gender => (
                    <label key={gender} className="filter-checkbox">
                      <input type="checkbox" onChange={() => handleFilterChange('genders', gender)} checked={selectedFilters.genders.includes(gender)} />
                      {t(gender)}
                    </label>
                  ))}
                </div>
              </div>
            )}

             {/* Renk */}
             {availableFilters.colors.length > 0 && (
              <div className="filter-group">
                <div className="filter-title">Renk</div>
                <div className="filter-options">
                  {availableFilters.colors.map(color => (
                    <label key={color} className="filter-checkbox">
                      <input type="checkbox" onChange={() => handleFilterChange('colors', color)} checked={selectedFilters.colors.includes(color)} />
                      {t(color)}
                    </label>
                  ))}
                </div>
              </div>
            )}

             {/* Sezon */}
             {availableFilters.seasons.length > 0 && (
              <div className="filter-group">
                <div className="filter-title">Sezon</div>
                <div className="filter-options">
                  {availableFilters.seasons.map(season => (
                    <label key={season} className="filter-checkbox">
                      <input type="checkbox" onChange={() => handleFilterChange('seasons', season)} checked={selectedFilters.seasons.includes(season)} />
                      {t(season)}
                    </label>
                  ))}
                </div>
              </div>
            )}

             {/* Kullanım */}
             {availableFilters.usages.length > 0 && (
              <div className="filter-group">
                <div className="filter-title">Kullanım Alanı</div>
                <div className="filter-options">
                  {availableFilters.usages.map(usage => (
                    <label key={usage} className="filter-checkbox">
                      <input type="checkbox" onChange={() => handleFilterChange('usages', usage)} checked={selectedFilters.usages.includes(usage)} />
                      {t(usage)}
                    </label>
                  ))}
                </div>
              </div>
            )}

          </div>

          {/* SAĞ ÜRÜN LİSTESİ */}
          <div className="products-grid-area">
            <div className="products-grid">
              {filteredProducts.length > 0 ? (
                filteredProducts.map((product) => (
                  <div key={product.ProductID} className="product-card">
                    
                    <div 
                        style={{cursor: 'pointer'}} 
                        onClick={() => navigate(`/seller/edit-product/${product.ProductID}`)}
                    >
                        <img 
                          src={product.ImageURL || "https://via.placeholder.com/200?text=Resim+Yok"} 
                          alt={product.ProductName} 
                          className="card-image"
                        />
                        <div className="card-details">
                          <span className="category-badge">{t(product.Category) || 'Genel'}</span>
                          <h3 className="product-title">{product.ProductName}</h3>
                          <div style={{fontSize:'12px', color:'#777', marginBottom:'5px'}}>{product.Brand}</div>
                          <div className="product-meta">
                            <span className="price">{formatMoney(product.Price)}</span>
                            <span className={`stock ${product.Stock < 5 ? 'low' : ''}`}>
                              {product.Stock} Adet
                            </span>
                          </div>
                        </div>
                    </div>

                    <div className="card-actions">
                        <button 
                            className="action-btn edit-btn" 
                            onClick={(e) => {
                               console.log("Gidilecek ID:", product.ProductID);
                                e.stopPropagation();
                                navigate(`/seller/edit-product/${product.ProductID}`);
                            }}
                        >
                            ✏️ Düzenle
                        </button>
                        
                        <button 
                            className="action-btn delete-btn" 
                            onClick={(e) => handleDelete(e, product.ProductID)}
                        >
                            🗑️ Sil
                        </button>
                    </div>

                  </div>
                ))
              ) : (
                <div style={{gridColumn: "1 / -1", textAlign: "center", color: "#999", padding: "50px"}}>
                  <h3>😔 Filtrelere uygun ürün bulunamadı.</h3>
                </div>
              )}
            </div>
          </div>

        </div>
      </div>
    </div>
  );
};

export default SellerProducts;