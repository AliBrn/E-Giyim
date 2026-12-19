#!/usr/bin/env node
// =====================================================================
//  E-GİYİM komut aracı (Windows, macOS ve Linux'ta aynı komutlar)
//    npm run kurulum   → Node paketleri + yapay zeka servisi için Python sanal ortamı
//    npm start         → yapay zeka servisi + backend + site (geliştirme modu, http://localhost:5173)
//    npm run hizli     → site derlenir, backend sunar (hızlı mod, http://localhost:3000)
//    npm run ai        → sadece yapay zeka servisi
//  Ayarlar proje klasöründeki .env dosyasından okunur (örnek: .env.example).
// =====================================================================
const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const KOK = path.join(__dirname, '..');
const WIN = process.platform === 'win32';
const RENK = { ai: 35, backend: 36, site: 32, kurulum: 33 };

function envYukle() {
    const dosya = path.join(KOK, '.env');
    if (!fs.existsSync(dosya)) return;
    for (const satir of fs.readFileSync(dosya, 'utf8').split(/\r?\n/)) {
        const m = satir.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
        if (!m || satir.trim().startsWith('#')) continue;
        if (process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
    }
}

function calistir(komut, args, cwd, etiket = 'kurulum') {
    console.log(`\x1b[${RENK[etiket]}m▶ ${path.relative(KOK, cwd) || '.'}: ${komut} ${args.join(' ')}\x1b[0m`);
    const r = spawnSync(komut, args, { cwd, stdio: 'inherit', shell: WIN && komut === 'npm' });
    if (r.status !== 0) { console.error(`✗ Komut başarısız: ${komut} ${args.join(' ')}`); process.exit(r.status || 1); }
}

function pythonBul() {
    for (const p of WIN ? ['python', 'py'] : ['python3', 'python']) {
        const r = spawnSync(p, ['--version'], { shell: WIN });
        if (r.status === 0) return p;
    }
    return null;
}
const venvPython = () => path.join(KOK, 'ai-service', '.venv', WIN ? 'Scripts/python.exe' : 'bin/python');

function surec(etiket, komut, args, cwd, ek = {}) {
    const p = spawn(komut, args, { cwd, shell: WIN && komut === 'npm', env: { ...process.env, ...ek } });
    const yaz = (akis) => {
        let kalan = '';
        akis.on('data', (d) => {
            const satirlar = (kalan + d.toString()).split(/\r?\n/);
            kalan = satirlar.pop();
            for (const s of satirlar) console.log(`\x1b[${RENK[etiket]}m[${etiket}]\x1b[0m ${s}`);
        });
    };
    yaz(p.stdout); yaz(p.stderr);
    p.on('exit', (kod) => console.log(`\x1b[${RENK[etiket]}m[${etiket}]\x1b[0m kapandı (${kod ?? 'durduruldu'})`));
    return p;
}

function aiBaslat() {
    if (!fs.existsSync(venvPython())) {
        console.log('⚠️  Yapay zeka servisi kurulu değil (npm run kurulum). Site yapay zeka olmadan açılıyor.');
        return null;
    }
    return surec('ai', venvPython(), ['-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', '8000'], path.join(KOK, 'ai-service'));
}

const komut = process.argv[2];
envYukle();

if (komut === 'kurulum') {
    if (!fs.existsSync(path.join(KOK, '.env')) && fs.existsSync(path.join(KOK, '.env.example'))) {
        fs.copyFileSync(path.join(KOK, '.env.example'), path.join(KOK, '.env'));
        console.log('📝 .env dosyası .env.example\'dan oluşturuldu. Groq anahtarını içine yazmayı unutma.');
    }
    calistir('npm', ['install'], path.join(KOK, 'Backend'));
    calistir('npm', ['install'], path.join(KOK, 'frontend'));
    const py = pythonBul();
    if (!py) {
        console.log('⚠️  Python bulunamadı: yapay zeka servisi kurulmadı (python.org, 3.10+). Site yine de çalışır.');
    } else {
        const ai = path.join(KOK, 'ai-service');
        if (!fs.existsSync(venvPython())) calistir(py, ['-m', 'venv', '.venv'], ai);
        calistir(venvPython(), ['-m', 'pip', 'install', '--upgrade', 'pip'], ai);
        calistir(venvPython(), ['-m', 'pip', 'install', '-r', 'requirements.txt'], ai);
        const rembg = spawnSync(venvPython(), ['-m', 'pip', 'install', 'rembg[cpu]'], { cwd: ai, stdio: 'inherit' });
        if (rembg.status !== 0) console.log('⚠️  rembg kurulamadı: görsel arama arka planı silmeden çalışır.');
    }
    console.log('\n✅ Kurulum bitti. Başlatmak için:  npm start');
} else if (komut === 'basla' || komut === 'hizli') {
    const surecler = [aiBaslat()];
    if (komut === 'hizli') {
        calistir('npm', ['run', 'build'], path.join(KOK, 'frontend'), 'site');
        surecler.push(surec('backend', 'node', ['server.js'], path.join(KOK, 'Backend')));
        setTimeout(() => console.log('\n🌐 Site: http://localhost:3000   (durdurmak için Ctrl+C)\n'), 3000);
    } else {
        surecler.push(surec('backend', 'node', ['server.js'], path.join(KOK, 'Backend')));
        surecler.push(surec('site', 'npm', ['run', 'dev'], path.join(KOK, 'frontend')));
        setTimeout(() => console.log('\n🌐 Site: http://localhost:5173   (durdurmak için Ctrl+C)\n'), 4000);
    }
    const kapat = () => {
        for (const p of surecler.filter(Boolean)) {
            if (WIN) spawnSync('taskkill', ['/pid', String(p.pid), '/T', '/F']); else p.kill('SIGINT');
        }
        process.exit(0);
    };
    process.on('SIGINT', kapat);
    process.on('SIGTERM', kapat);
} else if (komut === 'ai') {
    const p = aiBaslat();
    if (p) process.on('SIGINT', () => { p.kill('SIGINT'); process.exit(0); });
} else {
    console.log('Kullanım: node scripts/egiyim.js <kurulum|basla|hizli|ai>');
    process.exit(1);
}
