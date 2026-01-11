const axios = require('axios');

const questions = [
    "Yazlık Kombin önerisi yapar mısın alt kısımda kumaş beyaz bir pantalon var üste ne iyi gider",
    "En uygun kadın elbise ürün bulur musun (En düşük fiyatlı olanlar)",
    "Sistemi Tanıtabilir misin ne işleler yapıyor bu ticaret sitesi",
    "Favorilerimde ürünler var, hangisini almalıyım kararsız kaldım, bir analiz yapar mısın?",
    "Mavi Ceketin içine giyilebilcek tişört önerin var mı baharlık",
    "Sipariş en son ne zaman yaptım ne tarz giyinmeyi seviyorum",
    "Nasılsın? Yerli şubesi var mı mağazanın?",
    "Kaç satıcı var en popüler satıcı kim bu rating neye göre belirleniyor",
    "John Miller Men Purple shimmer Shirts hakkında değerlendirmeler nasıl iyi mi diyolar anlamadım",
    "Bana uygun kombin önerisi verir misin düşük bütçeli ekstradan alternatif öneri sun"
];

const userId = 5;
const baseUrl = "http://localhost:3000/api/ai/chat";

async function runTests() {
    console.log(`\n🚀 EliteStyle AI 10-Soru Testi Başlıyor (UserID: ${userId})\n`);
    console.log("=".repeat(60));

    for (let i = 0; i < questions.length; i++) {
        const q = questions[i];
        console.log(`\nSoru ${i + 1}: ${q}`);
        try {
            const start = Date.now();
            const res = await axios.post(baseUrl, { message: q, userId });
            const duration = ((Date.now() - start) / 1000).toFixed(1);
            
            console.log(`⏱️ Süre: ${duration}s`);
            console.log(`🤖 Cevap:\n${res.data.reply}`);
        } catch (err) {
            console.log(`❌ Hata: ${err.message}`);
            if (err.response) console.log(err.response.data);
        }
        console.log("-".repeat(40));
    }

    console.log("\n✅ Test Tamamlandı.\n");
}

runTests();
