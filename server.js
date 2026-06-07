require('dotenv').config(); 
const express = require('express');
const path = require('path');
const cors = require('cors');
const fs = require('fs');
const walletRouter = require('./routes/wallet');

// 🗄️ DATABASE CONNECTION POOL
const db = require('./config/db'); 

const app = express();
const PORT = process.env.PORT || 5000;

// GLOBAL STATES (FOR GAME ENGINE)
global.currentPeriodId = "";
global.gameTimeLeft = "03:00";
global.nextForcedResult = null;
global.masterTrc20Address = "TRC20MAINADDRESS777WINNER";
global.telegramSupportLink = "https://t.me/bet777_official_support";

// GLOBAL MIDDLEWARES
app.use(cors());
app.use(express.json()); 
app.use(express.urlencoded({ extended: true })); 

// FILE SYSTEM SAFEGUARD (UPLOADS FOLDER)
const uploadsDir = path.join(__dirname, 'public', 'uploads');
if (!fs.existsSync(uploadsDir)){
    fs.mkdirSync(uploadsDir, { recursive: true });
}

// 🌐 STATIC DIRECTORIES CONFIGURATION
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(uploadsDir));

// USER AUTHENTICATION ROUTER
const authRoutes = require('./routes/auth');
app.use('/api/auth', authRoutes);
app.use('/api/wallet', walletRouter);

// ==========================================
// 🎲 CORE COLOR PREDICTION ENGINE (1-MIN REALTIME RUNTIME)
// ==========================================
function generatePeriodId() {
    const now = new Date();
    const yyyymmdd = now.toISOString().slice(0,10).replace(/-/g, "");
    const totalMinutes = now.getHours() * 60 + now.getMinutes();
    const sequence = String(totalMinutes + 1).padStart(4, '0');
    return `${yyyymmdd}${sequence}`;
}

async function startNewGameCycle() {
    try {
        global.currentPeriodId = generatePeriodId();
        let secondsLeft = 60; 

        console.log(`🚀 New Game Cycle Initiated: Period #${global.currentPeriodId}`);

        const interval = setInterval(async () => {
            secondsLeft--;

            let min = Math.floor(secondsLeft / 60);
            let sec = secondsLeft % 60;
            global.gameTimeLeft = `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;

            if (secondsLeft <= 0) {
                clearInterval(interval);
                await executeGameSettlementEngine();
            }
        }, 1000);

    } catch (err) {
        console.error("🔴 Critical Engine Error:", err.message);
        setTimeout(startNewGameCycle, 5000);
    }
}

async function executeGameSettlementEngine() {
    const finishedPeriod = global.currentPeriodId;
    console.log(`🧮 Settling Period #${finishedPeriod}...`);

    try {
        let finalNumber = Math.floor(Math.random() * 10);
        if (global.nextForcedResult !== null && global.nextForcedResult >= 0 && global.nextForcedResult <= 9) {
            finalNumber = global.nextForcedResult;
            global.nextForcedResult = null; 
            console.log(`🎯 Forced Control Outcome Applied: ${finalNumber}`);
        }

        let finalColor = 'green';
        if ([1,3,7,9].includes(finalNumber)) finalColor = 'green';
        else if ([2,4,6,8].includes(finalNumber)) finalColor = 'red';
        else if (finalNumber === 0) finalColor = 'red-violet';
        else if (finalNumber === 5) finalColor = 'green-violet';

        await db.query("INSERT INTO games (period_id, number, color, status) VALUES (?, ?, ?, 'completed')", [finishedPeriod, finalNumber, finalColor]);

        const [bets] = await db.query("SELECT * FROM bets WHERE game_id = ? AND status = 'pending'", [finishedPeriod]);

        for (let bet of bets) {
            let isWin = false;
            let payoutMultiplier = 0;

            if (bet.bet_on === String(finalNumber)) {
                isWin = true;
                payoutMultiplier = 9; 
            } else if (bet.bet_on === finalColor) {
                isWin = true;
                payoutMultiplier = 2; 
            } else if (bet.bet_on === 'violet' && (finalColor.includes('violet'))) {
                isWin = true;
                payoutMultiplier = 4.5;
            } else if (bet.bet_on === 'green' && finalColor === 'green-violet') {
                isWin = true;
                payoutMultiplier = 1.5;
            } else if (bet.bet_on === 'red' && finalColor === 'red-violet') {
                isWin = true;
                payoutMultiplier = 1.5;
            }

            if (isWin) {
                const winAmount = parseFloat(bet.amount) * payoutMultiplier;
                await db.query("UPDATE bets SET status = 'win', payout = ? WHERE id = ?", [winAmount, bet.id]);
                await db.query("UPDATE wallets SET balance = balance + ? WHERE user_id = ?", [winAmount, bet.user_id]);
            } else {
                await db.query("UPDATE bets SET status = 'lose', payout = 0 WHERE id = ?", [bet.id]);
            }
        }

        setTimeout(startNewGameCycle, 1000);

    } catch (err) {
        console.error("💥 Settlement Engine Crash:", err.message);
        setTimeout(startNewGameCycle, 2000);
    }
}

// PUBLIC REALTIME CONFIGURATION ENDPOINTS FOR CLIENTS
app.get('/api/game/tick', (req, res) => {
    res.json({
        success: true,
        periodId: global.currentPeriodId,
        timeLeft: global.gameTimeLeft
    });
});

// ==========================================
// 🛠️ ADMIN CONTROL PANEL MIDDLEWARES & ENDPOINTS
// ==========================================

// 1. DASHBOARD METRICS LOADER
app.get('/api/admin/dashboard-data', async (req, res) => {
    try {
        const [usersCount] = await db.query("SELECT COUNT(*) as count FROM users").catch(() => [[{count: 0}]]);
        const [totalBets] = await db.query("SELECT SUM(amount) as sum FROM bets").catch(() => [[{sum: 0}]]);
        
        // Pending Deposits Count එක transactions table එකෙන් නිවැරදිව ගැනීම
        const [pendingDepositsCount] = await db.query("SELECT COUNT(*) as count FROM transactions WHERE type = 'deposit' AND (status = 'pending' OR status = '')").catch(() => [[{count: 0}]]);
        const [pendingWithdrawCount] = await db.query("SELECT COUNT(*) as count FROM withdrawals WHERE status = 'pending'").catch(() => [[{count: 0}]]);

        // Table එකට දත්ත ඇදීමේදී Phone Number, TXID සහ Screenshot ඔක්කොම Join කර ගැනීම
        const [deposits] = await db.query(`
            SELECT 
                t.id, 
                u.phone_number, 
                t.amount AS amount, 
                t.txid, 
                t.screenshot AS screenshot, 
                t.status,
                t.created_at 
            FROM transactions t
            JOIN users u ON t.user_id = u.id
            WHERE t.type = 'deposit' AND (t.status = 'pending' OR t.status = '')
            ORDER BY t.id DESC
        `).catch((err) => {
            console.error("Deposit Join Error:", err);
            return [[]];
        });

        const [withdrawals] = await db.query("SELECT * FROM withdrawals WHERE status = 'pending' ORDER BY id DESC").catch(() => [[]]);
        const [recentBets] = await db.query("SELECT * FROM bets ORDER BY id DESC LIMIT 15\n").catch(() => [[]]);

        res.json({
            success: true,
            stats: {
                totalUsers: usersCount[0].count,
                totalBets: totalBets[0].sum || 0,
                pendingDeposits: pendingDepositsCount[0].count,
                pendingWithdraws: pendingWithdrawCount[0].count
            },
            deposits: deposits,
            withdrawals: withdrawals,
            recentBets: recentBets
        });
    } catch (err) {
        res.status(500).json({ message: "Dashboard telemetry load error." });
    }
});

// 2. TRANSACTION APPROVAL ENGINE
app.post('/api/admin/process-tx', async (req, res) => {
    const { id, type, action } = req.body;
    if (!id || !type || !action) return res.status(400).json({ message: "Invalid request payload." });

    try {
        if (type === 'deposit') {
            // දත්ත ලබාගන්නේ transactions table එකෙන්
            const [depositRows] = await db.query("SELECT * FROM transactions WHERE id = ?", [id]);
            const deposit = depositRows[0];

            if (!deposit) return res.status(444).json({ message: "Transaction not found!" });

            if (action === 'approve' && (deposit.status === 'pending' || deposit.status === '')) {
                // 15 USDT එක Coin 1500ක් කිරීමට (USDT * 100) ගණනය කිරීම
                const usdtAmount = parseFloat(deposit.amount); 
                const coinAmount = usdtAmount * 100; 
                
                // පරිශීලකයාගේ Wallet එකට නිවැරදි Coin ගාණ එකතු කිරීම
                await db.query("UPDATE wallets SET balance = balance + ? WHERE user_id = ?", [coinAmount, deposit.user_id]);
                
                // Status දෙකම completed ලෙස අප්ඩේට් කිරීම
                await db.query("UPDATE transactions SET status = 'completed' WHERE id = ?", [id]);
                await db.query("UPDATE deposits SET status = 'completed' WHERE txid = ?", [deposit.txid]).catch(() => {});

            } else if (action === 'reject') {
                await db.query("UPDATE transactions SET status = 'rejected' WHERE id = ?", [id]);
                await db.query("UPDATE deposits SET status = 'rejected' WHERE txid = ?", [deposit.txid]).catch(() => {});
            }

        } else if (type === 'withdraw') {
            if (action === 'approve') {
                await db.query("UPDATE withdrawals SET status = 'completed' WHERE id = ?", [id]);
            } else if (action === 'reject') {
                const [wRows] = await db.query("SELECT * FROM withdrawals WHERE id = ?", [id]);
                if (wRows.length > 0 && wRows[0].status === 'pending') {
                    const refundAmount = parseFloat(wRows[0].amount) * 100; // ආපසු හරවන විටද Coin ගණනම ලබාදීම
                    await db.query("UPDATE wallets SET balance = balance + ? WHERE user_id = ?", [refundAmount, wRows[0].user_id]);
                    await db.query("UPDATE withdrawals SET status = 'rejected' WHERE id = ?", [id]);
                }
            }
        }
        res.json({ success: true, message: `Transaction successfully ${action}ed.` });
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: "Transaction workflow processing failed." });
    }
});

// 3. FORCE NEXT ROUND GAME OUTCOME CONTROL
app.post('/api/admin/force-result', (req, res) => {
    const { number } = req.body;
    if (number === undefined || number < 0 || number > 9) {
        return res.status(400).json({ success: false, message: "Invalid target integer (0-9)." });
    }
    global.nextForcedResult = parseInt(number);
    res.json({ success: true, message: `Next round outcome successfully targeted to: ${global.nextForcedResult}` });
});

// 4. MANUAL USER MANAGEMENT ENGINE
app.get('/api/admin/users', async (req, res) => {
    try {
        const [users] = await db.query(`
            SELECT u.id, u.phone_number, u.created_at, w.balance 
            FROM users u
            JOIN wallets w ON u.id = w.user_id
            ORDER BY u.id DESC
        `);
        res.json({ success: true, users });
    } catch (err) {
        res.status(500).json({ message: "User logs retrieval failed." });
    }
});

// 5. DIRECT MANUAL WALLET BALANCE OVERRIDER
app.post('/api/admin/update-balance', async (req, res) => {
    const { userId, amount, mode } = req.body; 
    if (!userId || !amount || !mode) return res.status(400).json({ message: "Invalid parameters." });

    try {
        if (mode === 'add') {
            await db.query("UPDATE wallets SET balance = balance + ? WHERE user_id = ?", [amount, userId]);
        } else if (mode === 'cut') {
            await db.query("UPDATE wallets SET balance = GREATEST(0, balance - ?) WHERE user_id = ?", [amount, userId]);
        }
        res.json({ success: true, message: "User balance updated successfully!" });
    } catch (err) {
        res.status(500).json({ message: "Wallet updating failed." });
    }
});

// 6. ⚙️ SYSTEM SETTINGS CONFIGURATOR
app.post('/api/admin/update-config', (req, res) => {
    const { masterTrc20, telegramLink } = req.body;
    if (masterTrc20) global.masterTrc20Address = masterTrc20;
    if (telegramLink) global.telegramSupportLink = telegramLink;
    res.json({ success: true, message: "System variables saved!" });
});

// ==========================================
// 🛡️ SAFE WILDCARD ROUTE FOR SPA
// ==========================================
app.get(/.*$/, (req, res, next) => {
    if (req.url.startsWith('/api') || req.url.includes('.')) {
        return next();
    }
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// SERVER INITIALIZATION
app.listen(PORT, () => {
    console.log(`===========================================`);
    console.log(`🚀 Color Prediction Server Engine Active`);
    console.log(`🟢 Live Port: http://localhost:${PORT}`);
    console.log(`===========================================`);
    startNewGameCycle();
});