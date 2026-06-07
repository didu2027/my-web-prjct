const express = require('express');
const router = express.Router();
const db = require('../config/db'); 

// ==========================================
// 1️⃣ USER REGISTRATION (ලියාපදිංචි වීම)
// ==========================================
router.post('/register', async (req, res) => {
    const phone_number = req.body.phone_number || req.body.phone || req.body.mobile || req.body.phone_number;
    const { password } = req.body;

    if (!phone_number || !password) {
        return res.status(400).json({ message: "මූලික දත්ත සියල්ල ඇතුළත් කරන්න!" });
    }

    try {
        // දුරකථන අංකය පරීක්ෂා කිරීම
        const [existingUser] = await db.query("SELECT * FROM users WHERE phone_number = ?", [phone_number]);
        if (existingUser.length > 0) {
            return res.status(400).json({ message: "මෙම දුරකථන අංකය දැනටමත් ලියාපදිංචි කර ඇත!" });
        }

        // 🔥 නිවැරදි කිරීම: ඩේටාබේස් එකේ තියෙන Columns වලට විතරක් හරියටම මැප් කිරීම
        const [userResult] = await db.query(
            "INSERT INTO users (phone_number, password, role, status) VALUES (?, ?, ?, ?)",
            [phone_number, password, 'user', 'active']
        );

        const newUserId = userResult.insertId;

        // Wallets ටේබල් එකට ඇතුළත් කිරීම
        try {
            await db.query("INSERT INTO wallets (phone_number, balance, referral_balance) VALUES (?, 0.00, 0.00)", [newUserId]);
        } catch(wErr) {
            console.error("Wallet auto-insert setup bypassed:", wErr.message);
        }

        return res.json({ success: true, message: "ලියාපදිංචි වීම සාර්ථකයි! ලොග් වන්න." });
    } catch (err) {
        console.error("Reg Error:", err);
        return res.status(500).json({ message: "ලියාපදිංචි වීමේදී සර්වර් දෝෂයකි!" });
    }
});

// ==========================================
// 2️⃣ USER LOGIN (ලොග් වීම)
// ==========================================
router.post('/login', async (req, res) => {
    const phone_number = req.body.phone_number || req.body.phone || req.body.mobile || req.body.phone_number;
    const { password } = req.body;

    if (!phone_number || !password) {
        return res.status(400).json({ message: "දුරකථන අංකය සහ මුරපදය ඇතුළත් කරන්න!" });
    }

    try {
        const [users] = await db.query("SELECT * FROM users WHERE phone_number = ?", [phone_number]);
        if (users.length === 0) {
            return res.status(401).json({ message: "මෙම දුරකථන අංකය පද්ධතියේ නොමැත!" });
        }

        const user = users[0];
        if (user.password !== password) {
            return res.status(401).json({ message: "ඇතුළත් කළ මුරපදය වැරදියි!" });
        }

        if (user.status === 'blocked') {
            return res.status(403).json({ message: "ඔබගේ ගිණුම තාවකාලිකව අත්හිටුවා ඇත!" });
        }

        return res.json({
            success: true,
            message: "Login Successful!",
            token: `jwt-user-token-${user.id}`,
            user: { id: user.id, phone_number: user.phone_number, role: user.role }
        });
    } catch (err) {
        return res.status(500).json({ message: "සර්වර් දෝෂයකි! පසුව උත්සාහ කරන්න." });
    }
});

// ==========================================
// 3️⃣ USER PROFILE (ප්‍රොෆයිල් දත්ත ලබාගැනීම)
// ==========================================
router.get('/profile/:id', async (req, res) => {
    try {
        const [rows] = await db.query(
            "SELECT u.id, u.phone_number, u.role, w.balance, w.referral_balance FROM users u LEFT JOIN wallets w ON u.id = w.phone_number WHERE u.id = ?", 
            [req.params.id]
        );
        if (rows.length === 0) return res.status(404).json({ message: "User නොමැත!" });
        return res.json({ success: true, user: rows[0] });
    } catch (err) {
        return res.status(500).json({ message: "සර්වර් දෝෂයකි." });
    }
});

// ==========================================
// 4️⃣ CHANGE PASSWORD (මුරපදය වෙනස් කිරීම)
// ==========================================
router.post('/change-password', async (req, res) => {
    const { userId, oldPassword, newPassword } = req.body;
    try {
        const [users] = await db.query("SELECT password FROM users WHERE id = ?", [userId]);
        if (users.length === 0 || users[0].password !== oldPassword) {
            return res.status(400).json({ message: "පරණ මුරපදය වැරදියි!" });
        }
        await db.query("UPDATE users SET password = ? WHERE id = ?", [newPassword, userId]);
        return res.json({ success: true, message: "මුරපදය සාර්ථකව වෙනස් කරන ලදී!" });
    } catch (err) {
        return res.status(500).json({ message: "සර්වර් දෝෂයකි." });
    }
});

module.exports = router;