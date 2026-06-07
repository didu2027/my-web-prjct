// ==========================================
// 👑 GLOBAL STATE CONFIGURATIONS
// ==========================================
let loggedInUserId = localStorage.getItem('phone_number') || null; 
let currentActivePeriodId = "";
let countdownSeconds = 180; // සර්වර් එකෙන් එන ටයිමර් එක සිංක් වෙනකම් ඩිෆෝල්ට් අගය

// සයිට් එක ලෝඩ් වෙද්දීම යූසර් ලොග් වෙලාද නැද්ද කියලා ჩෙක් කරනවා
window.onload = function() {
    let cachedId = localStorage.getItem('phone_number');
    
    if (cachedId) {
        loggedInUserId = cachedId;
        // ලොග් වෙලා නම් යට බාර් එක පෙන්වා කෙළින්ම ගේම් එකට අරන් යනවා
        document.querySelector('.bottom-nav').style.display = 'flex';
        navigateToPage('game'); 
    } else {
        // ලොග් වෙලා නැත්නම් ලොගින් ෆෝම් එක විතරක් පෙන්වනවා
        showAuthPageOnly();
    }
    
    // ⏱️ සර්වර් එකේ ටයිමර් එක තත්පරයෙන් තත්පරයට අඩු කරන ලූප් එක
    setInterval(runTimer, 1000);
    
    // 🔄 හැම තත්පර 3කටම වරක් සර්වර් එකෙන් ලයිව් ටයිමර් එකයි පීරියඩ් එකයි ඔටෝ සිංක් කරනවා
    setInterval(fetchCurrentState, 3000);
};

// GLOBAL DATA REFRESHER INTERFACE
function refreshAllData() {
    if (!loggedInUserId) return;
    fetchUserProfile();
    fetchCurrentState();
    fetchGlobalHistory();
    fetchMyHistory();
    fetchWalletConfigData();
    fetchTxHistoryData();
}

// 🗺️ CORE PAGE NAVIGATION CONTROLLER
function navigateToPage(pageKey) {
    if (!loggedInUserId) {
        showAuthPageOnly();
        return;
    }
    
    // සියලුම පේජ් සහ නාවික බටන් Active තත්ත්වයෙන් ඉවත් කිරීම
    document.querySelectorAll('.page-view').forEach(el => el.classList.remove('active'));
    document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
    
    // තෝරාගත් පේජ් එක සහ බටන් එක Active කිරීම
    document.getElementById(`view-${pageKey}`).classList.add('active');
    document.getElementById(`nav-${pageKey}`).classList.add('active');
    
    // පේජ් එක මාරු වන විට ඩේටා අලුත් කිරීම
    refreshAllData();
}


// ==========================================
// 🔐 AUTHENTICATION SUBSYSTEM (LOGIN & REGISTER)
// ==========================================

// Auth පේජ් එක විතරක් පෙන්වන ෆන්ක්ෂන් එක
function showAuthPageOnly() {
    document.querySelectorAll('.page-view').forEach(el => el.classList.remove('active'));
    document.getElementById('view-auth').classList.add('active');
    document.querySelector('.bottom-nav').style.display = 'none'; // යට බාර් එක හන්ගනවා
}

// LOGIN / REGISTER ෆෝම් දෘශ්‍යතාව මාරු කිරීම
function toggleAuthMode(mode) {
    if(mode === 'register') {
        document.getElementById('auth-title').innerText = "777Bet Register";
        document.getElementById('login-form-box').style.display = 'none';
        document.getElementById('register-form-box').style.display = 'block';
    } else {
        document.getElementById('auth-title').innerText = "777Bet Login";
        document.getElementById('login-form-box').style.display = 'block';
        document.getElementById('register-form-box').style.display = 'none';
    }
}

// 1. SIGN IN ACTION
function loginAction() {
    let phone_number = document.getElementById('login-phone_number').value.trim();
    let password = document.getElementById('login-password').value.trim();

    if(!phone_number || !password) return alert("❌ කරුණාකර සියලුම හිස්තැන් පුරවන්න!");

    fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone_number, password })
    })
    .then(res => res.json())
    .then(data => {
        if(data.success) {
            alert("🎯 ලොගින් වීම සාර්ථකයි!");
            localStorage.setItem('phone_number', data.user.id); // යූසර් ID එක බ්‍රවුසර් එකේ සේව් කිරීම
            loggedInUserId = data.user.id;
            
            document.querySelector('.bottom-nav').style.display = 'flex'; // යට බාර් එක පෙන්වීම
            navigateToPage('game');
        } else {
            alert("❌ " + data.message);
        }
    })
    .catch(err => {
        console.error("Login API Error:", err);
        alert("❌ සර්වර් එකට සම්බන්ධ වීමට නොහැක!");
    });
}

// 2. CREATE ACCOUNT ACTION
function registerAction() {
    let phone_number = document.getElementById('reg-phone_number').value.trim();
    let password = document.getElementById('reg-password').value.trim();
    let referrer_id = document.getElementById('reg-ref').value.trim();

    if(!phone_number || !password) return alert("❌ කරුණාකර සියලුම හිස්තැන් පුරවන්න!");

    fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone_number, password, referrer_id: referrer_id || null })
    })
    .then(res => res.json())
    .then(data => {
        alert(data.message);
        if(data.success) {
            toggleAuthMode('login'); // සාර්ථක නම් ලොගින් පේජ් එකට හරවනවා
        }
    })
    .catch(err => console.error("Register API Error:", err));
}

// 3. LOGOUT ACTION
function logoutAction() {
    if(confirm("🏃‍♂️ ඔබට මෙම ගිණුමෙන් ඉවත් වීමට අවශ්‍යද?")) {
        localStorage.removeItem('phone_number'); // සේව් කරපු යූසර් ID එක මකා දැමීම
        loggedInUserId = null;
        
        // පෝරම ක්ලියර් කිරීම
        document.getElementById('login-phone_number').value = "";
        document.getElementById('login-password').value = "";
        
        showAuthPageOnly(); // ආපහු ලොගින් ෆෝම් එකට දැමීම
    }
}


// ==========================================
// 🎮 GAME MODULE ENGINE & TIMER LOGIC
// ==========================================

function fetchUserProfile() {
    fetch(`/api/auth/profile/${loggedInUserId}`)
    .then(res => res.json())
    .then(data => {
        if(data.success) {
            // Game UI Sync
            // ඩේටාබේස් එකේ තියෙන balance එක හෝ coins එක ආරක්ෂිතව කියවා ගැනීම (NaN වැළැක්වීමට)
            const rawCoins = data.user.balance ?? data.user.coins ?? data.balance ?? (data.wallet ? data.wallet.balance : 0);
            
            // Number එකක් බවට පත් කර ආරක්ෂිතව තිරයට දැමීම
            const safeCoins = parseFloat(rawCoins);
            document.getElementById('user-coins').innerText = isNaN(safeCoins) ? "0.00" : safeCoins.toFixed(2);
            
            // USDT බැලන්ස් එක පෙන්වීම (යම් හෙයකින් usdt_balance නැතත් 0.00 ලෙස පෙන්වයි)
            const rawUsdt = data.user.usdt_balance ?? data.user.usdt ?? 0;
            const safeUsdt = parseFloat(rawUsdt);
            document.getElementById('user-usdt').innerText = isNaN(safeUsdt) ? "0.00" : safeUsdt.toFixed(2);
            
            // UID සහ Phone Number පෙන්වීම
            document.getElementById('game-uid').innerText = data.user.uid || data.user.id || "N/A"; 
            document.getElementById('phone_number-display').innerText = "👤 " + (data.user.phone_number || "Guest");
            document.getElementById('user-usdt').innerText = Number(data.user.usdt_balance || 0).toFixed(2);
            document.getElementById('game-uid').innerText = data.user.uid || data.user.id; // UID පෙන්වීම
            document.getElementById('phone_number-display').innerText = "👤 " + data.user.phone_number;
            
            // Wallet & Profile UI Sync
            document.getElementById('wallet-coins').innerText = Number(data.user.coins).toFixed(2);
            document.getElementById('prof-phone_number').innerText = data.user.phone_number;
            document.getElementById('comm-balance').innerText = Number(data.user.referral_balance).toFixed(2);

            // 🔗 6 වැනි පියවර: ඉන්වයිට් ලින්ක් එක ඩයිනමික්ව සෑදීම
            let inviteLink = `${window.location.origin}?ref=${data.user.uid || data.user.id}`;
            let refBox = document.getElementById('referral-link-box');
            if(refBox) {
                refBox.value = inviteLink;
            } else {
                // ප්‍රොෆයිල් එකේ ලින්ක් එක දාන්න තැනක් නැත්නම් එකක් ඔටෝ හදනවා
                let claimBtn = document.getElementById('claim-commission-btn') || document.querySelector('.btn-primary');
                if(claimBtn && !document.getElementById('referral-link-box')) {
                    let div = document.createElement('div');
                    div.style.margin = "15px 0";
                    div.innerHTML = `
                        <label style="color:var(--text-muted); font-size:12px; display:block; margin-bottom:5px;">Your Invite Link:</label>
                        <div style="display:flex; gap:5px;">
                            <input type="text" id="referral-link-box" value="${inviteLink}" readonly style="flex:1; background:rgba(255,255,255,0.1); border:1px solid rgba(255,255,255,0.2); color:#fff; padding:8px; border-radius:5px; font-size:13px;">
                            <button onclick="copyInviteLink()" style="background:var(--secondary); color:#fff; border:none; padding:0 15px; border-radius:5px; cursor:pointer; font-weight:bold;">Copy</button>
                        </div>
                    `;
                    claimBtn.parentNode.insertBefore(div, claimBtn);
                }
            }
        }
    })
    .catch(err => console.log("Profile Fetch Error", err));
}

// 🔗 ඉන්වයිට් ලින්ක් එක කොපි කරන ෆන්ක්ෂන් එක
function copyInviteLink() {
    let linkInput = document.getElementById('referral-link-box');
    if(linkInput) {
        linkInput.select();
        navigator.clipboard.writeText(linkInput.value);
        alert("📋 Invite Link Copied to Clipboard!");
    }
}

// 🔄 ඇඩ්මින් පැනල් එකේ දුවන ඇත්තම ටයිමර් එක ඇදලා ගන්නා API එක
function fetchCurrentState() {
    // ඇඩ්මින් පැනල් එකේ ඩෑෂ්බෝඩ් ඩේටා එකෙන්ම ටයිමර් එකයි පීරියඩ් එකයි කෙළින්ම ගන්නවා
    fetch('/api/admin/dashboard-data')
    .then(res => res.json())
    .then(data => {
        if(data && data.gameState) {
            currentActivePeriodId = data.gameState.currentPeriod;
            document.getElementById('current-period').innerText = "#" + currentActivePeriodId;
            
            // සර්වර් එකේ "MM:SS" ටයිමර් එක තත්පර ගණනක් බවට හරවනවා
            let parts = data.gameState.timeLeft.split(':');
            countdownSeconds = (parseInt(parts[0]) * 60) + parseInt(parts[1]);
        }
    })
    .catch(err => console.log("Game State Sync Error", err));
}

function runTimer() {
    if (countdownSeconds <= 0) {
        refreshAllData();
        countdownSeconds = 180;
        return;
    }
    countdownSeconds--;

    let mins = Math.floor(countdownSeconds / 60);
    let secs = countdownSeconds % 60;
    
    let timerEl = document.getElementById('game-timer');
    if(timerEl) {
        timerEl.innerText = (mins < 10 ? "0" : "") + mins + ":" + (secs < 10 ? "0" : "") + secs;
    }
}

function switchSubTab(tabId) {
    document.querySelectorAll('.sub-tab-content').forEach(el => el.classList.remove('active'));
    document.querySelectorAll('.tab-sub-btn').forEach(el => el.classList.remove('active'));
    
    document.getElementById(tabId).classList.add('active');
    if(tabId === 'game-history') document.getElementById('sub-tab-game').classList.add('active');
    else document.getElementById('sub-tab-my').classList.add('active');
}

function fetchGlobalHistory() {
    fetch('/api/game/global-history')
    .then(res => res.json())
    .then(data => {
        if(data.success) {
            let listHtml = ""; let ballsHtml = "";
            data.history.forEach(row => {
                let colorClass = row.result_color === 'green' ? 'bg-green' : (row.result_color === 'red' ? 'bg-red' : 'bg-violet');
                ballsHtml += `<div class="ball ${colorClass}">${row.result_number !== null ? row.result_number : '?'}</div>`;
                listHtml += `
                    <div class="history-item">
                        <span>#${row.period_id}</span>
                        <span style="color: var(--${row.result_color}); font-weight:bold;">${row.result_color.toUpperCase()} (${row.result_number})</span>
                    </div>`;
            });
            document.getElementById('recent-balls-row').innerHTML = ballsHtml;
            document.getElementById('global-history-list').innerHTML = listHtml;
        }
    })
    .catch(err => console.log("Global History Fetch Error", err));
}

function fetchMyHistory() {
    fetch(`/api/game/my-history/${loggedInUserId}`)
    .then(res => res.json())
    .then(data => {
        if(data.success) {
            let html = "";
            data.history.forEach(row => {
                let statusClass = row.status === 'win' ? 'win-text' : (row.status === 'loss' ? 'loss-text' : 'pending-text');
                let profitAmt = row.status === 'win' ? `+${row.payout}` : (row.status === 'loss' ? `-${row.bet_amount}` : '0.00');
                html += `
                    <div class="history-item">
                        <div>
                            <b>#${row.period_id}</b> <br>
                            <small style="color: var(--text-muted)">Picked: ${row.selected_choice.toUpperCase()}</small>
                        </div>
                        <div style="text-align: right;">
                            <span class="${statusClass}">${profitAmt} Coins</span> <br>
                            <small style="color: var(--text-muted)">${row.status.toUpperCase()}</small>
                        </div>
                    </div>`;
            });
            document.getElementById('my-history-list').innerHTML = html || "No bets logged.";
        }
    })
    .catch(err => console.log("My History Fetch Error", err));
}

function openBetModal(choice) {
    let amount = prompt(`Enter bet amount for [ ${choice.toUpperCase()} ] :`, "100");
    if(!amount || isNaN(amount) || parseFloat(amount) <= 0) return alert("❌ කාරුණිකව නිවැරදි මුදලක් ඇතුළත් කරන්න!");
    
    fetch('/api/game/place-bet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone_number: loggedInUserId, period_id: currentActivePeriodId, bet_amount: parseFloat(amount), selected_choice: choice })
    })
    .then(res => res.json())
    .then(data => { 
        alert(data.message); 
        refreshAllData(); 
    });
}


// ==========================================
// 💼 WALLET PROCESSING MODULE (DEPOSIT / WITHDRAW)
// ==========================================

function switchWalletTab(type) {
    document.querySelectorAll('.w-content').forEach(el => el.classList.remove('active'));
    document.querySelectorAll('.w-tab-btn').forEach(el => el.classList.remove('active'));
    
    document.getElementById(`wallet-${type}-content`).classList.add('active');
    document.getElementById(`w-tab-${type === 'deposit' ? 'dep' : 'wit'}`).classList.add('active');
}

function fetchWalletConfigData() {
    fetch('/api/wallet/sys-config')
    .then(res => res.json())
    .then(data => {
        if(data.success) {
            document.getElementById('deposit-trc20-address').value = data.config.trc20_deposit_address;
            document.getElementById('tg-cs-link').href = data.config.telegram_support_link;
        }
    })
    .catch(err => console.log("Wallet Config Load Error"));
}

function copyTRC20Address() {
    let copyText = document.getElementById("deposit-trc20-address");
    copyText.select(); 
    copyText.setSelectionRange(0, 99999);
    navigator.clipboard.writeText(copyText.value);
    alert("📋 Deposit TRC20 Address Copied!");
}

function submitDepositForm() {
    let amount = document.getElementById('dep-amount').value;
    let txid = document.getElementById('dep-txid').value;
    let screenshotFile = document.getElementById('dep-screenshot').files[0];

    if(!amount || !txid || !screenshotFile) return alert("❌ කරුණාකර සියලුම විස්තර පුරවා Screenshot එකක් එකතු කරන්න!");

    let formData = new FormData();
    formData.append('phone_number', loggedInUserId);
    formData.append('amount', amount);
    formData.append('txid', txid);
    formData.append('screenshot', screenshotFile);

    fetch('/api/wallet/submit-deposit', { method: 'POST', body: formData })
    .then(res => res.json())
    .then(data => { 
        alert(data.message); 
        if(data.success) navigateToPage('wallet'); 
    });
}

function submitWithdrawForm() {
    let amount = document.getElementById('wit-amount').value;
    let trc20 = document.getElementById('wit-trc20').value;
    if(!amount || !trc20) return alert("❌ හිස්තැන් පැවතිය නොහැක!");

    fetch('/api/wallet/submit-withdraw', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone_number: loggedInUserId, amount: parseFloat(amount), trc20_target: trc20 })
    })
    .then(res => res.json())
    .then(data => { 
        alert(data.message); 
        if(data.success) navigateToPage('wallet'); 
    });
}

// WALLET MODAL DIALOG TRANSACTION LOGS
function openTxHistoryModal() {
    document.getElementById('tx-modal').classList.add('active');
    fetchTxHistoryData();
}
function closeTxHistoryModal() { 
    document.getElementById('tx-modal').classList.remove('active'); 
}

function fetchTxHistoryData() {
    fetch(`/api/wallet/history/${loggedInUserId}`)
    .then(res => res.json())
    .then(data => {
        if(data.success) {
            let html = "";
            data.history.forEach(row => {
                let stClass = row.status === 'approved' ? 'win-text' : (row.status === 'rejected' ? 'loss-text' : 'pending-text');
                let reasonStr = row.admin_reason ? `<br><small style="color:var(--text-muted)">Reason: ${row.admin_reason}</small>` : '';
                html += `
                    <div class="history-item">
                        <div>
                            <b style="text-transform: capitalize;">${row.type}</b> ${reasonStr} <br>
                            <small style="color:var(--text-muted)">${new Date(row.created_at).toLocaleString()}</small>
                        </div>
                        <div style="text-align:right;">
                            <span class="${stClass}">${Number(row.amount).toFixed(2)} USDT</span><br>
                            <span class="${stClass}">${row.status.toUpperCase()}</span>
                        </div>
                    </div>`;
            });
            document.getElementById('tx-history-modal-list').innerHTML = html || "No transaction history logs.";
        }
    })
    .catch(err => console.log("Tx History Fetch Error", err));
}


// ==========================================
// 👤 PROFILE COMMISSION EARNINGS LOGIC
// ==========================================
function claimCommissionAction() {
    fetch('/api/wallet/claim-commission', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone_number: loggedInUserId })
    })
    .then(res => res.json())
    .then(data => { 
        alert(data.message); 
        refreshAllData(); 
    });
}