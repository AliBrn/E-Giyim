import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import './AddProduct.css';
import '../seller/SellerDashboard.css';
// 🔥 1. DÜZELTME: Sidebar bileşenini içe aktar
import SellerSidebar from './components/SellerSidebar';

const staticOptions = {
    genders: ['Erkek', 'Kadın', 'Çocuk', 'Unisex'],
    seasons: ['Yaz', 'Kış', 'Sonbahar', 'İlkbahar'],
    usages: ['Günlük', 'Spor', 'Klasik', 'Özel Gün']
};

const AddProduct = () => {
    const navigate = useNavigate();
    const { productId } = useParams(); 
    const isEditMode = !!productId;    

    const sellerString = sessionStorage.getItem("seller");
    const seller = sellerString ? JSON.parse(sellerString) : null;
    const sellerId = seller?.SellerID;
    
    const [formData, setFormData] = useState({
        name: '', price: '', stock: '', category: '', brand: '', 
        color: '', gender: staticOptions.genders[0], 
        season: staticOptions.seasons[0], usage: staticOptions.usages[0],
        tags: '', year: new Date().getFullYear()
    });

    const [imageFile, setImageFile] = useState(null);
    const [imagePreview, setImagePreview] = useState(null);
    const [initialImageUrl, setInitialImageUrl] = useState('');

    const [dynamicOptions, setDynamicOptions] = useState({ brands: [], categories: [], colors: [] });
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState(null);

    useEffect(() => {
        if (!seller) { navigate('/seller/login'); return; }

        fetch(`http://localhost:3000/api/seller/filter-options/${sellerId}`)
            .then(res => res.json())
            .then(data => {
                const newOptions = {
                    brands: Array.isArray(data.brands) ? [...new Set(data.brands)] : [],
                    categories: Array.isArray(data.categories) ? [...new Set(data.categories)] : [],
                    colors: Array.isArray(data.colors) ? [...new Set(data.colors)] : []
                };
                setDynamicOptions(newOptions);
                
                if (!isEditMode) {
                    setFormData(prev => ({ 
                        ...prev, 
                        category: prev.category || newOptions.categories[0] || '', 
                        brand: prev.brand || newOptions.brands[0] || '', 
                        color: prev.color || newOptions.colors[0] || ''
                    }));
                }
            })
            .catch(err => console.error(err));
        
        if (isEditMode) {
            fetch(`http://localhost:3000/api/seller/product-details/${productId}`)
                .then(res => res.json())
                .then(data => {
                    setFormData({
                        name: data.ProductName,
                        price: data.Price,
                        stock: data.Stock,
                        category: data.Category,
                        brand: data.Brand,
                        color: data.Color,
                        gender: data.Gender || staticOptions.genders[0],
                        season: data.Season || staticOptions.seasons[0],
                        usage: data.Usage || staticOptions.usages[0],
                        tags: data.Tags || '',   
                        year: data.Year || new Date().getFullYear() 
                    });
                    
                    if (data.ImageURL) {
                        setInitialImageUrl(data.ImageURL);
                        setImagePreview(data.ImageURL);
                    }
                })
                .catch(err => console.error("Veri çekme hatası:", err));
        }
    }, [sellerId, isEditMode, productId, navigate, seller]); // Dependency array güncellendi

    const handleChange = (e) => setFormData({ ...formData, [e.target.name]: e.target.value });

    const handleImageChange = (e) => {
        const file = e.target.files[0];
        if (file) {
            setImageFile(file);
            setImagePreview(URL.createObjectURL(file));
        } else {
            setImageFile(null);
            setImagePreview(initialImageUrl || null);
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setMessage(null);
        setLoading(true);

        if (!isEditMode && !imageFile) {
            setMessage({ type: 'error', text: 'Lütfen bir resim seçin.' });
            setLoading(false);
            return;
        }

        const data = new FormData();
        data.append('sellerId', sellerId);
        Object.keys(formData).forEach(key => data.append(key, formData[key]));
        if (imageFile) data.append('image', imageFile);

        const url = isEditMode 
            ? `http://localhost:3000/api/seller/update-product/${productId}` 
            : 'http://localhost:3000/api/seller/add-product';
        
        const method = isEditMode ? 'PUT' : 'POST';

        try {
            const response = await fetch(url, { method: method, body: data });
            const result = await response.json();

            if (response.ok) {
                setMessage({ type: 'success', text: result.message });
                setTimeout(() => navigate('/seller/products'), 1500);
            } else {
                setMessage({ type: 'error', text: result.message });
            }
        } catch (err) {
            setMessage({ type: 'error', text: 'Sunucuya bağlanılamadı.' });
        } finally {
            setLoading(false);
        }
    };

    const handleDelete = async () => {
        if (!window.confirm("Bu ürünü silmek istediğinize emin misiniz? (Ürün arşivlenecek)")) return;
        setLoading(true);
        try {
            const response = await fetch(`http://localhost:3000/api/seller/delete-product/${productId}`, { method: 'DELETE' });
            const result = await response.json();
            if (response.ok) {
                alert("Ürün başarıyla silindi (Pasife alındı).");
                navigate('/seller/products');
            } else {
                alert(result.message);
            }
        } catch (err) {
            alert("İşlem başarısız.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="dashboard-container">
            {/* 🔥 2. DÜZELTME: Sidebar artık tek satır ve 'add-product' aktif */}
            <SellerSidebar activePage="add-product" />

            <div className="main-content add-product-container">
                <div style={{display:'flex', justifyContent:'space-between', alignItems:'center'}}>
                    <h1>{isEditMode ? '✍️ Ürün Düzenle' : '➕ Yeni Ürün Girişi'}</h1>
                    
                    {isEditMode && (
                        <button 
                            type="button" 
                            onClick={handleDelete}
                            style={{backgroundColor:'#e74c3c', color:'white', border:'none', padding:'10px 20px', borderRadius:'8px', cursor:'pointer', fontWeight:'bold'}}
                        >
                            🗑️ Ürünü Sil
                        </button>
                    )}
                </div>

                <form onSubmit={handleSubmit} className="add-product-form">
                    {message && <div className={`message-box ${message.type}-message`}>{message.text}</div>}

                    <div className="form-grid">
                        <div className="form-column">
                            <div className="input-group">
                                <label>Ürün Adı *</label>
                                <input type="text" name="name" value={formData.name} onChange={handleChange} required />
                            </div>

                            <div className="options-grid">
                                <div className="input-group">
                                    <label>Fiyat (TL) *</label>
                                    <input type="number" name="price" value={formData.price} onChange={handleChange} required />
                                </div>
                                <div className="input-group">
                                    <label>Stok Adedi *</label>
                                    <input type="number" name="stock" value={formData.stock} onChange={handleChange} required />
                                </div>
                                <div className="input-group">
                                    <label>Marka *</label>
                                    <select name="brand" value={formData.brand} onChange={handleChange} required>
                                        <option value="" disabled>Seçiniz</option>
                                        {dynamicOptions.brands.map(b => <option key={b} value={b}>{b}</option>)}
                                    </select>
                                </div>
                            </div>

                            <div className="input-group" style={{display:'grid', gridTemplateColumns:'1fr 3fr', gap:'20px'}}>
                                <div>
                                    <label>Üretim Yılı</label>
                                    <input type="number" name="year" value={formData.year} onChange={handleChange} min="2000" max="2030" />
                                </div>
                                <div>
                                    <label>Etiketler (Virgülle ayırın)</label>
                                    <input 
                                        type="text" 
                                        name="tags" 
                                        value={formData.tags} 
                                        onChange={handleChange} 
                                        placeholder="Örn: Pamuklu, İnce, Spor" 
                                    />
                                </div>
                            </div>

                            <div className="options-grid">
                                <div className="input-group">
                                    <label>Kategori *</label>
                                    <select name="category" value={formData.category} onChange={handleChange} required>
                                        <option value="" disabled>Seçiniz</option>
                                        {dynamicOptions.categories.map(c => <option key={c} value={c}>{c}</option>)}
                                    </select>
                                </div>
                                <div className="input-group">
                                    <label>Cinsiyet *</label>
                                    <select name="gender" value={formData.gender} onChange={handleChange} required>
                                        {staticOptions.genders.map(g => <option key={g} value={g}>{g}</option>)}
                                    </select>
                                </div>
                                <div className="input-group">
                                    <label>Renk *</label>
                                    <select name="color" value={formData.color} onChange={handleChange} required>
                                        <option value="" disabled>Seçiniz</option>
                                        {dynamicOptions.colors.map(c => <option key={c} value={c}>{c}</option>)}
                                    </select>
                                </div>
                            </div>

                            <div className="options-grid">
                                <div className="input-group">
                                    <label>Sezon *</label>
                                    <select name="season" value={formData.season} onChange={handleChange} required>
                                        {staticOptions.seasons.map(s => <option key={s} value={s}>{s}</option>)}
                                    </select>
                                </div>
                                <div className="input-group">
                                    <label>Kullanım Alanı *</label>
                                    <select name="usage" value={formData.usage} onChange={handleChange} required>
                                        {staticOptions.usages.map(u => <option key={u} value={u}>{u}</option>)}
                                    </select>
                                </div>
                                <div></div>
                            </div>
                        </div>

                        <div className="image-upload-section">
                            <label className="file-label" htmlFor="imageUpload">
                                📸 {isEditMode && initialImageUrl ? 'Resmi Güncelle' : 'Resim Seç'}
                            </label>
                            <input type="file" id="imageUpload" className="file-input" onChange={handleImageChange} accept="image/*" />
                            <p style={{marginTop:'15px', color:'#777', fontSize:'13px'}}>Maks. 5MB. JPG/PNG.</p>
                            <div className="image-preview">
                                {imagePreview ? <img src={imagePreview} alt="Önizleme" /> : <p style={{color:'#ccc'}}>Önizleme Yok</p>}
                            </div>
                        </div>

                        <div className="form-actions">
                            <button type="submit" className="save-btn" disabled={loading}>
                                {loading ? 'İşleniyor...' : (isEditMode ? '💾 Güncelle' : '💾 Kaydet')}
                            </button>
                        </div>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default AddProduct;