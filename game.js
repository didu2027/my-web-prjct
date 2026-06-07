const express = require('express');
const router = express.Router();
const db = require('../config/db');

// ==========================================================================
// 1. GET CURRENT ACTIVE PERIOD & LIVE STATUS (FIXED FOR ENGINE)
// ==========================================================================
router.get('/current-state', async (req, res) => {
    try {
        // 🔄 සර්වර් එකේ පසුබිමෙන් දුවන පීරියඩ් එක සහ වෙලාව කෙළින්ම යූසර්ට ලබා දීම
        return res.json({ 
            success: true, 
            period: {
                period_id: global.currentPeriodId,
                timeLeft: global.gameTimeLeft,
                status: 'active'
            } 
        });
    } catch (error) {
        console.error(error);
        return res.status(500).json({ success: false, message: "❌ ගේම් දත්ත ලබාගත නොහැකි විය!" });
    }
});

// ==========================================================================
// 2. GET GLOBAL RECENT RESULTS (RECENT HISTORY TAB)
// ==========================================================================
router.get('/global-history', async (req, res) => {
    try {
        // game_history හෝ games ටේබල් එකෙන් පරණ රිසල්ට් 20ක් ඇදලා ගැනීම
        let history = [];
        try {
            const [rows] = await db.query(
                `SELECT period_id, result_color, result_number FROM game_history 
                 ORDER BY id DESC LIMIT 20`
            );
            history = rows;
        } catch(e) {
            const [rows] = await db.query(
                `SELECT period_id, color as result_color, number as result_number FROM games 
                 ORDER BY id DESC LIMIT 20`
            ).catch(() => [[]]);
            history = rows;
        }
        
        return res.json({ success: true, history });
    } catch (error) {
        console.error(error);
        return res.status(500).json({ success: false, message: "❌ පරණ හිස්ට්‍රි එක ලබාගත නොහැකි විය!" });
    }
});

// ==========================================================================
// 3. GET USER'S PERSONAL BET HISTORY (MY BET HISTORY TAB)
// ==========================================================================
router.get('/my-history/:userId', async (req, res) => {
    const { userId } = req.params;
    try {
        const [myBets] = await db.query(
            `SELECT periodId as period_id, betOn as selected_choice, amount as bet_amount, 
             win_amount as payout, status 
             FROM bets 
             WHERE phone_number = ? 
             ORDER BY id DESC LIMIT 20`, [userId]
        );
        return res.json({ success: true, history: myBets });
    } catch (error) {
        console.error(error);
        return res.status(500).json({ success: false, message: "❌ ඔයාගේ බෙට් හිස්ට්‍රි එක ගන්න බැරි වුණා!" });
    }
});

// ==========================================================================
// 4. CORE ENGINE: PLACE A NEW BET (WALLETS SYNCED & PLUGGED)
// ==========================================================================
router.post('/place-bet', async (req, res) => {
    const { phone_number, period_id, bet_amount, selected_choice } = req.body;

    if (!phone_number || !period_id || !bet_amount || !selected_choice) {
        return res.status(400).json({ success: false, message: "❌ දත්ත අසම්පූර්ණයි!" });
    }

    // සර්වර් එකේ දුවන පීරියඩ් එකමද කියලා සෙක් කරනවා
    if (period_id !== global.currentPeriodId) {
        return res.status(400).json({ success: false, message: "❌ මේ පීරියඩ් එක ඉවරයි! කරුණාකර තත්පරයක් රැඳී සිටින්න..." });
    }

    try {
        // 1. යූසර් බ්ලොක්ද බලනවා (Security Check) සහ වොලට් එක ගන්නවා
        const [user] = await db.query("SELECT is_suspended FROM users WHERE id = ?", [phone_number]);
        if (user.length === 0) return res.status(444).json({ success: false, message: "User Not Found" });
        if (user[0].is_suspended === 1) {
            return res.status(403).json({ success: false, message: "❌ ඔයාගේ එකවුන්ට් එක සස්පෙන්ඩ් කරලයි තියෙන්නේ!" });
        }

        const [wallet] = await db.query("SELECT balance FROM wallets WHERE phone_number = ?", [phone_number]);
        if (wallet.length === 0) return res.status(400).json({ success: false, message: "❌ වොලට් එකක් සොයාගත නොහැක!" });

        // 2. සල්ලි තියෙනවද බලනවා
        const currentCoins = parseFloat(wallet[0].balance);
        if (currentCoins < parseFloat(bet_amount)) {
            return res.status(400).json({ success: false, message: "❌ බෙට් එකක් දාන්න තරම් සල්ලි මදි!" });
        }

        // 3. 💸 වොලට් එකෙන් සල්ලි අඩු කරලා බෙට් එක සර්වර් එක කියවන විදිහට සේව් කරනවා
        await db.query("UPDATE wallets SET balance = balance - ? WHERE phone_number = ?", [bet_amount, phone_number]);
        await db.query(
            "INSERT INTO bets (phone_number, periodId, amount, betOn, status, win_amount) VALUES (?, ?, ?, ?, 'pending', 0.00)", 
            [phone_number, period_id, bet_amount, selected_choice]
        );

        return res.json({ success: true, message: "🎯 බෙට් එක සාර්ථකව ඇතුළත් කරා!" });

    } catch (error) {
        console.error(error);
        return res.status(500).json({ success: false, message: "❌ සර්වර් අවුලක්, පසුව උත්සාහ කරන්න!" });
    }
});

module.exports = router;