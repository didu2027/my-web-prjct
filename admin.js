const express = require('express');
const router = express.Router();
const db = require('../config/db');

// ==========================================================================
// 1. GET ALL PENDING DEPOSITS
// ==========================================================================
router.get('/pending-deposits', async (req, res) => {
    try {
        const [deposits] = await db.query(
            `SELECT d.id, d.phone_number, d.amount, d.txid, d.status, d.created_at, u.phone_number 
             FROM deposits d
             JOIN users u ON d.phone_number = u.id
             WHERE d.status = 'pending' ORDER BY d.id DESC`
        );
        return res.json({ success: true, deposits });
    } catch (error) {
        console.error(error);
        return res.status(500).json({ success: false, message: "❌ ඩිපොසිට් දත්ත ලබාගැනීමට නොහැකි විය!" });
    }
});

// ==========================================================================
// 2. GET ALL PENDING WITHDRAWALS
// ==========================================================================
router.get('/pending-withdrawals', async (req, res) => {
    try {
        const [withdrawals] = await db.query(
            `SELECT w.id, w.phone_number, w.amount, w.wallet_address, w.network, w.status, w.created_at, u.phone_number 
             FROM withdrawals w
             JOIN users u ON w.phone_number = u.id
             WHERE w.status = 'pending' ORDER BY w.id DESC`
        );
        return res.json({ success: true, withdrawals });
    } catch (error) {
        console.error(error);
        return res.status(500).json({ success: false, message: "❌ විත්ඩ්‍රෝ දත්ත ලබාගැනීමට නොහැකි විය!" });
    }
});

// ==========================================================================
// 3. ACTION: APPROVE OR REJECT DEPOSIT (Direct Wallet Update)
// ==========================================================================
router.post('/action-deposit', async (req, res) => {
    const { transaction_id, action } = req.body; // database එකේ reason/admin_reason කෝලම් එකක් නැත

    if (!transaction_id || !action) {
        return res.status(400).json({ success: false, message: "❌ දත්ත අසම්පූර්ණයි!" });
    }

    try {
        const [trans] = await db.query('SELECT * FROM deposits WHERE id = ? AND status = \'pending\'', [transaction_id]);
        if (trans.length === 0) {
            return res.status(404).json({ success: false, message: "❌ මෙම ඉල්ලීම සොයාගත නොහැකි විය හෝ දැනටමත් ප්‍රොසෙස් කර ඇත!" });
        }

        const userId = trans[0].phone_number;
        const amount = parseFloat(trans[0].amount);

        if (action === 'approve') {
            await db.query('UPDATE deposits SET status = \'completed\' WHERE id = ?', [transaction_id]);
            // wallets ටේබල් එකේ balance එක අප්ඩේට් කිරීම
            await db.query('UPDATE wallets SET balance = balance + ? WHERE phone_number = ?', [amount, userId]);
            return res.json({ success: true, message: "✅ ඩිපොසිට් එක අනුමත කරා, පරිශීලකයාගේ පසුම්බියට මුදල් බැර වුණා!" });
        } else {
            await db.query('UPDATE deposits SET status = \'rejected\' WHERE id = ?', [transaction_id]);
            return res.json({ success: true, message: "❌ ඩිපොසිට් ඉල්ලීම ප්‍රතික්ෂේප කරනු ලැබුවා!" });
        }
    } catch (error) {
        console.error(error);
        return res.status(500).json({ success: false, message: "❌ දෝෂයකි! පසුව උත්සාහ කරන්න." });
    }
});

// ==========================================================================
// 4. ACTION: CONFIRM OR REJECT WITHDRAWAL (Auto Refund on Reject)
// ==========================================================================
router.post('/action-withdraw', async (req, res) => {
    const { transaction_id, action } = req.body;

    if (!transaction_id || !action) {
        return res.status(400).json({ success: false, message: "❌ Transaction ID සහ Action එක අවශ්‍යයි!" });
    }

    try {
        const [trans] = await db.query('SELECT * FROM withdrawals WHERE id = ? AND status = \'pending\'', [transaction_id]);
        if (trans.length === 0) {
            return res.status(404).json({ success: false, message: "❌ මෙම විත්ඩ්‍රෝ ඉල්ලීම සොයාගත නොහැකි විය!" });
        }

        const userId = trans[0].phone_number;
        const amount = parseFloat(trans[0].amount);

        if (action === 'approve') {
            await db.query('UPDATE withdrawals SET status = \'approved\' WHERE id = ?', [transaction_id]);
            return res.json({ success: true, message: "🚀 විත්ඩ්‍රෝ ගෙවීම් සාර්ථකව තහවුරු කරා!" });
        } else {
            // Reject කරොත්, හෝල්ඩ් කරපු මුදල් ටික ආපහු යූසර්ගේ wallet එකට එකතු වෙනවා
            await db.query('UPDATE withdrawals SET status = \'rejected\' WHERE id = ?', [transaction_id]);
            await db.query('UPDATE wallets SET balance = balance + ? WHERE phone_number = ?', [amount, userId]);
            return res.json({ success: true, message: "❌ විත්ඩ්‍රෝ ඉල්ලීම ප්‍රතික්ෂේප කර මුදල් නැවත පරිශීලකයාට ලබා දෙන ලදී!" });
        }
    } catch (error) {
        console.error(error);
        return res.status(500).json({ success: false, message: "❌ සර්වර් දෝෂයකි!" });
    }
});

// ==========================================================================
// 5. LIVE BET ANALYTICS FOR CURRENT ACTIVE PERIOD
// ==========================================================================
router.get('/live-bets', async (req, res) => {
    try {
        // games ටේබල් එකෙන් දැනට යන active (betting) period එක ගැනීම
        const [activePeriod] = await db.query("SELECT period_id FROM games WHERE status = 'betting' ORDER BY id DESC LIMIT 1");
        if (activePeriod.length === 0) {
            return res.json({ success: true, period_id: "No Active Period", summary: {} });
        }

        const currentPeriodId = activePeriod[0].period_id;

        // bets ටේබල් එකේ කෝලම් නම periodId වේ
        const [betSummary] = await db.query(
            `SELECT betOn, SUM(amount) as total_amount 
             FROM bets WHERE periodId = ? GROUP BY betOn`, [currentPeriodId]
        );

        const summary = {};
        betSummary.forEach(row => {
            summary[row.betOn] = parseFloat(row.total_amount);
        });

        return res.json({ success: true, period_id: currentPeriodId, summary });
    } catch (error) {
        console.error(error);
        return res.status(500).json({ success: false, message: "❌ ලයිව් බෙට් දත්ත ලබාගත නොහැකි විය!" });
    }
});

// ==========================================================================
// 6. ACTION: SET MANUAL COLOR RESULT FOR ACTIVE PERIOD
// ==========================================================================
router.post('/set-manual-result', async (req, res) => {
    const { period_id, selected_color, selected_number } = req.body;

    if (!period_id || !selected_color) {
        return res.status(400).json({ success: false, message: "❌ පීරියඩ් එක සහ කලර් එක අනිවාර්යයි!" });
    }

    try {
        // games ටේබල් එකට අනුව ප්‍රතිඵල සකස් කිරීම
        await db.query(
            'UPDATE games SET result_color = ?, result_number = ?, status = \'completed\' WHERE period_id = ? AND status = \'betting\'',
            [selected_color, selected_number || 0, period_id]
        );
        return res.json({ success: true, message: `🎯 Period #${period_id} සඳහා මැනුවල් ප්‍රතිඵලය [${selected_color}] ලෙස සකස් කරා!` });
    } catch (error) {
        console.error(error);
        return res.status(500).json({ success: false, message: "❌ මැනුවල් කලර් එක සේව් කිරීමට නොහැකි විය!" });
    }
});

// ==========================================================================
// 7. GET ALL PENDING REFERRAL COMMISSION CLAIMS
// ==========================================================================
router.get('/pending-commissions', async (req, res) => {
    try {
        const [claims] = await db.query(
            `SELECT cr.id, cr.phone_number, cr.amount, cr.created_at, u.phone_number 
             FROM commission_requests cr
             JOIN users u ON cr.phone_number = u.id
             WHERE cr.status = 'pending' ORDER BY cr.id DESC`
        );
        return res.json({ success: true, claims });
    } catch (error) {
        console.error(error);
        return res.status(500).json({ success: false, message: "❌ කොමිස් ඉල්ලීම් ලබාගත නොහැකි විය!" });
    }
});

// ==========================================================================
// 8. ACTION: APPROVE OR REJECT COMMISSION CLAIM
// ==========================================================================
router.post('/action-commission', async (req, res) => {
    const { claim_id, action } = req.body;

    if (!claim_id || !action) {
        return res.status(400).json({ success: false, message: "❌ දත්ත අසම්පූර්ණයි!" });
    }

    try {
        const [claim] = await db.query("SELECT * FROM commission_requests WHERE id = ? AND status = 'pending'", [claim_id]);
        if (claim.length === 0) {
            return res.status(404).json({ success: false, message: "❌ මෙම ඉල්ලීම සොයාගත නොහැකි විය!" });
        }

        const userId = claim[0].phone_number;
        const claimAmount = parseFloat(claim[0].amount);

        if (action === 'approve') {
            await db.query("UPDATE commission_requests SET status = 'approved' WHERE id = ?", [claim_id]);
            // කොමිස් මුදල ප්‍රධාන පසුම්බියට (wallets.balance) එකතු කිරීම
            await db.query("UPDATE wallets SET balance = balance + ? WHERE phone_number = ?", [claimAmount, userId]);
            return res.json({ success: true, message: "✅ කොමිස් මුදල සාර්ථකව අනුමත කර ප්‍රධාන ගිණුමට බැර කරා!" });
        } else {
            await db.query("UPDATE commission_requests SET status = 'rejected' WHERE id = ?", [claim_id]);
            // Reject කරොත්, සල්ලි ටික ආපහු wallets.referral_balance එකටම එකතු වෙනවා
            await db.query("UPDATE wallets SET referral_balance = referral_balance + ? WHERE phone_number = ?", [claimAmount, userId]);
            return res.json({ success: true, message: "❌ කොමිස් ඉල්ලීම ප්‍රතික්ෂේප කර නැවත රෙෆරල් ගිණුමට බැර කරා!" });
        }
    } catch (error) {
        console.error(error);
        return res.status(500).json({ success: false, message: "❌ ක්‍රියාව ක්‍රියාත්මක කිරීමට නොහැකි විය!" });
    }
});

// ==========================================================================
// 9. SYSTEM SETTINGS UPDATE
// ==========================================================================
router.post('/update-settings', async (req, res) => {
    const { trc20_deposit_address, telegram_support_link } = req.body;
    try {
        if (trc20_deposit_address) {
            await db.query(`INSERT INTO system_settings (setting_key, setting_value) VALUES ('trc20_deposit_address', ?) ON DUPLICATE KEY UPDATE setting_value = ?`, [trc20_deposit_address, trc20_deposit_address]);
        }
        if (telegram_support_link) {
            await db.query(`INSERT INTO system_settings (setting_key, setting_value) VALUES ('telegram_support_link', ?) ON DUPLICATE KEY UPDATE setting_value = ?`, [telegram_support_link, telegram_support_link]);
        }
        return res.json({ success: true, message: "⚙️ පද්ධති සැකසුම් සාර්ථකව යාවත්කාලීන කරා!" });
    } catch (error) {
        console.error(error);
        return res.status(500).json({ success: false, message: "❌ සෙටින්ග්ස් අප්ඩේට් කිරීමට නොහැකි විය!" });
    }
});

// ==========================================================================
// 10. MANAGEMENT: BLOCK/UNBLOCK USER
// ==========================================================================
router.post('/manage-user', async (req, res) => {
    const { phone_number, action } = req.body;
    const finalStatus = action === 'block' ? 'blocked' : 'active';

    if (!phone_number) return res.status(400).json({ success: false, message: "❌ වලංගු User ID එකක් ලබා දෙන්න!" });

    try {
        const [user] = await db.query('SELECT id FROM users WHERE id = ?', [phone_number]);
        if (user.length === 0) return res.status(404).json({ success: false, message: "❌ පරිශීලකයා පද්ධතියේ නැත!" });

        // database එකේ 'is_suspended' කෝලම් එකක් නැත, ඇත්තේ 'status' පමණි
        await db.query('UPDATE users SET status = ? WHERE id = ?', [finalStatus, phone_number]);
        return res.json({ success: true, message: `🔒 පරිශීලක තත්ත්වය වෙනස් කරා: ${finalStatus}` });
    } catch (error) {
        console.error(error);
        return res.status(500).json({ success: false, message: "❌ ක්‍රියාව ක්‍රියාත්මක කිරීමට නොහැකි විය!" });
    }
});

module.exports = router;