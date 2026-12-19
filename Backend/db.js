// =====================================================================
//  Veritabanı bağlantısı (tek yerden)
//   - Docker / Linux / SQL kullanıcı adı-şifresi:  DB_SERVER doluysa "mssql" (tedious) sürücüsü
//       DB_SERVER=localhost  DB_PORT=1433  DB_USER=sa  DB_PASSWORD=...  DB_NAME=fotograf_db
//   - Windows + SQL Server Express (Windows oturumu): DB_SERVER boşsa ODBC sürücüsü
//       DB_CONNECTION_STRING ile değiştirilebilir
// =====================================================================
const DB_NAME = process.env.DB_NAME || 'fotograf_db';
const tedious = Boolean(process.env.DB_SERVER);

const sql = tedious ? require('mssql') : require('mssql/msnodesqlv8');

function ayarlar(veritabani = DB_NAME, ek = {}) {
    if (tedious) {
        return {
            server: process.env.DB_SERVER,
            port: Number(process.env.DB_PORT || 1433),
            user: process.env.DB_USER || 'sa',
            password: process.env.DB_PASSWORD || '',
            database: veritabani,
            options: { encrypt: process.env.DB_ENCRYPT === '1', trustServerCertificate: true },
            pool: { max: 10 },
            requestTimeout: 60000,
            ...ek,
        };
    }
    const varsayilan = `Driver={SQL Server};Server=.\\SQLEXPRESS;Database=${veritabani};Trusted_Connection=yes;`;
    return { connectionString: process.env.DB_CONNECTION_STRING || varsayilan, ...ek };
}

module.exports = { sql, ayarlar, DB_NAME, tedious };
