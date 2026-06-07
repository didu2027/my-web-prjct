const mysql = require('mysql2/promise');

const pool = mysql.createPool({
    host: 'localhost',
    user: 'root',
    password: '', 
    database: 'color_game', // phpMyAdmin එකේ තියෙන ඔයාගේ නිවැරදිම DB නම
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
});

module.exports = pool;