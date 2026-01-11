const axios = require('axios');

async function test() {
    console.log("\n🎯 SON DÜZELTME TESTİ\n");
    
    // Test 1: Sipariş
    console.log("1️⃣ Test: Son siparişlerim");
    try {
        const r1 = await axios.post('http://localhost:3000/api/ai/chat', { 
            message: "Son siparişlerim hakkında bilgi ver", 
            userId: 5 
        });
        console.log(`✅ Cevap:\n${r1.data.reply}\n`);
    } catch (e) {
        console.log(`❌ Hata: ${e.message}\n`);
    }
    
    // Test 2: Stil
    console.log("2️⃣ Test: Kışlık erkek kombini");
    try {
        const r2 = await axios.post('http://localhost:3000/api/ai/chat', { 
            message: "Kışlık erkek kombini öner", 
            userId: 5 
        });
        console.log(`✅ Cevap:\n${r2.data.reply}\n`);
    } catch (e) {
        console.log(`❌ Hata: ${e.message}\n`);
    }
    
    console.log("✅ Test tamamlandı.\n");
}

test();
