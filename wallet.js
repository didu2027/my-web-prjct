const express = require('express');
const router = express.Router();
const db = require('../config/db');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

// public/uploads/ ෆෝල්ඩරය නැත්නම් එක auto සාදා ගැනීමට
const uploadDir = 'public/uploads/';
if (!fs.existsSync(uploadDir)){
    fs.mkdirSync(uploadDir, { recursive: true });
}

// SCREENSHOT UPLOAD STORAGE CONFIG
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
        cb(null, Date.now() + path.extname(file.originalname));
    }
});
const upload = multer({ storage: storage });

// ==========================================================================
// 1. GET CURRENT WALLET SYSTEM SETTINGS
// ==========================================================================
router.get('/sys-config', async (req, res) => {
    try {
        return res.json({ 
            success: true, 
            config: {
                trc20_deposit_address: global.masterTrc20Address || "T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb",
                telegram_support_link: global.telegramSupportLink || "https://t.me/your_premium_support"
            }
        });
    } catch (error) {
        console.error(error);
        return res.status(500).json({ success: false, message: "❌ සෙටින්ග්ස් ලෝඩ් කරගන්න බැරි වුණා!" });
    }
});

// ==========================================================================
// 2. SUBMIT NEW DEPOSIT REQUEST (100% FIXED FOR BOTH TABLES)
// ==========================================================================
router.post('/submit-deposit', upload.single('screenshot'), async (req, res) => {
    try {
        const { user_id, amount, txid } = req.body;

        console.log("📥 Received Deposit Request:", { user_id, amount, txid });

        if (!user_id || !amount || !txid) {
            return res.status(400).json({ success: false, message: "❌ කරුණාකර මුදල සහ TXID එක ලබාදෙන්න!" });
        }

        if (parseFloat(amount) < 15) {
            return res.status(400).json({ success: false, message: "❌ අවම ඩිපොසිට් සීමාව 15 USDT වේ!" });
        }

        // Screenshot එකක් අප්ලෝඩ් කරලා තියෙනවා නම් එහි path එක ගැනීම, නැත්නම් හිස්ව තැබීම
        const screenshotPath = req.file ? `/uploads/${req.file.filename}` : '';

        // 1. deposits ටේබල් එකට ඇතුළත් කිරීම
        await db.query(
            `INSERT INTO deposits (user_id, amount, txid, status, reason) 
             VALUES (?, ?, ?, 'pending', '')`,
            [user_id, amount, txid]
        );

        // 2. transactions ටේබල් එකටත් ඇතුළත් කිරීම (ඇඩ්මින් පැනල් එකට පෙනීම සඳහා සහ 500 error එක නැතිවීමට)
        await db.query(
            `INSERT INTO transactions (user_id, type, amount, txid, screenshot_url, status) 
             VALUES (?, 'deposit', ?, ?, ?, 'pending')`,
            [user_id, amount, txid, screenshotPath]
        );
        
        return res.json({ success: true, message: "🚀 ඩිපොසිට් එක සාර්ථකව සබ්මිට් කරා! ඇඩ්මින් අනුමත කරන තෙක් රැඳී සිටින්න." });
    } catch (error) {
        console.error("🔥 DATABASE DEPOSIT ERROR:", error);
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(400).json({ success: false, message: "❌ මෙම TXID එක දැනටමත් පද්ධතියට ඇතුළත් කර ඇත!" });
        }
        return res.status(500).json({ success: false, message: "❌ ඩිපොසිට් එක සේဝ် කරන්න බැරි වුණා! සර්වර් දෝෂයකි." });
    }
});

// ==========================================================================
// 3. SUBMIT NEW WITHDRAWAL REQUEST
// ==========================================================================
router.post('/submit-withdraw', async (req, res) => {
    const { user_id, amount, trc20_target } = req.body;

    if (!user_id || !amount || !trc20_target) {
        return res.status(400).json({ success: false, message: "❌ දත්ත අසම්පූර්ණයි!" });
    }

    const withdrawAmount = parseFloat(amount);
    if (withdrawAmount < 20) {
        return res.status(400).json({ success: false, message: "❌ අවම විත්ඩ්‍රෝ සීමාව 20 USDT වේ!" });
    }

    try {
        const [wallet] = await db.query("SELECT balance FROM wallets WHERE user_id = ?", [user_id]);

        if (wallet.length === 0 || parseFloat(wallet[0].balance) < withdrawAmount) {
            return res.status(400).json({ success: false, message: "❌ විත්ඩ්‍රෝ කිරීමට තරම් ප්‍රමාණවත් මුදලක් පසුම්බියේ නැත!" });
        }

        // wallets ටේබල් එකෙන් අඩු කිරීම
        await db.query("UPDATE wallets SET balance = balance - ? WHERE user_id = ?", [withdrawAmount, user_id]);

        // 1. withdrawals ටේබල් එකට ඇතුලත් කිරීම
        await db.query(
            `INSERT INTO withdrawals (user_id, amount, wallet_address, network, status, reason) 
             VALUES (?, ?, ?, 'TRC-20', 'pending', '')`,
            [user_id, withdrawAmount, trc20_target]
        );

        // 2. transactions ටේබල් එකටත් withdrawal එකක් ලෙස ඇතුළත් කිරීම
        await db.query(
            `INSERT INTO transactions (user_id, type, amount, trc20_target, status) 
             VALUES (?, 'withdrawal', ?, ?, 'pending')`,
            [user_id, withdrawAmount, trc20_target]
        );

        return res.json({ success: true, message: "✅ විත්ඩ්‍රෝ ඉල්ලීම සාර්ථකයි! ඇඩ්මින් පැනලය මඟින් අනුමත කරනු ඇත." });
    } catch (error) {
        console.error(error);
        return res.status(500).json({ success: false, message: "❌ විත්ඩ්‍රෝ ඉල්ලීම ක්‍රියාත්මක කිරීමට නොහැකි විය!" });
    }
});

// ==========================================================================
// 4. GET USER TRANSACTION HISTORY
// ==========================================================================
router.get('/history/:userId', async (req, res) => {
    const { userId } = req.params;
    try {
        const [history] = await db.query(
            `SELECT id, 'deposit' as type, amount, status, reason, created_at FROM deposits WHERE user_id = ?
             UNION ALL
             SELECT id, 'withdraw' as type, amount, status, reason, created_at FROM withdrawals WHERE user_id = ?
             ORDER BY created_at DESC`, [userId, userId]
        );
        return res.json({ success: true, history });
    } catch (error) {
        console.error(error);
        return res.status(500).json({ success: false, message: "❌ හිස්ට්‍රි දත්ත ලබාගත නොහැකි විය!" });
    }
});

// ==========================================================================
// 5. USER CLAIM REFERRAL COMMISSION
// ==========================================================================
router.post('/claim-commission', async (req, res) => {
    const { user_id } = req.body;
    try {
        const [wallet] = await db.query("SELECT referral_balance FROM wallets WHERE user_id = ?", [user_id]);
        if (wallet.length === 0) return res.status(444).json({ success: false, message: "Wallet Not Found" });

        const currentBalance = parseFloat(wallet[0].referral_balance);
        if (currentBalance <= 0) {
            return res.status(400).json({ success: false, message: "❌ ඔයාට Claim කරන්න කිසිම කොමිස් මුදලක් නැහැ!" });
        }

        const currentHour = new Date().getHours();
        const currentMinute = new Date().getMinutes();
        
        if (currentHour < 21 || (currentHour === 21 && currentMinute < 30)) {
            return res.status(400).json({ success: false, message: "❌ රෙෆරල් කොමිස් මුදල Claim කළ හැක්කේ සෑම දිනකම රාත්‍රී 9:30 න් පසුව පමණි!" });
        }

        await db.query("UPDATE wallets SET referral_balance = 0, balance = balance + ? WHERE user_id = ?", [currentBalance, user_id]);
        return res.json({ success: true, message: "🚀 කොමිස් මුදල සාර්ථකව ඔයාගේ Main Balance එකට එකතු වුණා!" });
    } catch (error) {
        console.error(error);
        return res.status(500).json({ success: false, message: "❌ ක්‍රියාව ක්‍රියාත්මක කිරීමට නොහැකි විය!" });
    }
});

module.exports = router;