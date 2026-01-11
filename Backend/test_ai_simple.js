const axios = require('axios');

const tests = [
    { q: "Uygun fiyatlı kadın elbise var mı?", expect: "DB modu - hızlı" },
    { q: "Siyah pantolon üstüne ne gider?", expect: "Stil modu - orta" }
];

async function runTest() {
    console.log("\n🚀 3-Katmanlı AI Sistemi Test\n");
    
    for (const t of tests) {
        console.log(`❓ Soru: ${t.q}`);
        console.log(`📋 Beklenen: ${t.expect}`);
        
        try {
            const start = Date.now();
            const res = await axios.post('http://localhost:3000/api/ai/chat', { 
                message: t.q, 
                userId: 5 
            });
            const duration = ((Date.now() - start) / 1000).toFixed(1);
            
            console.log(`⏱️ Süre: ${duration}s`);
            console.log(`🤖 Cevap:\n${res.data.reply}\n`);
            console.log("-".repeat(60));
        } catch (err) {
            console.log(`❌ Hata: ${err.message}\n`);
        }
    }
    
    console.log("✅ Test tamamlandı.\n");
}

runTest();
