// ==========================================
// 🔐 WINDOW STATE & CONFIG VARIABLES
// ==========================================
let adminToken = null;
let liveInterval = null;

// පේජ් එක මුලින්ම ලෝඩ් වෙද්දීම Admin Login එක විතරක් පෙන්වන්න
document.addEventListener("DOMContentLoaded", () => {
    // LocalStorage එකේ පරණ ටෝකන් එකක් තිබ්බොත් ඔටෝ ලොග් වෙන්න බලනවා
    const savedToken = localStorage.getItem("admin_token");
    if (savedToken) {
        adminToken = savedToken;
        showDashboard();
    } else {
        const authSection = document.getElementById("admin-auth");
        if (authSection) authSection.classList.add("active");
    }
});

// ==========================================
// 🔑 ADMIN AUTHENTICATION (ලොගින් / ලොග්අවුට්)
// ==========================================
async function adminLogin() {
    const userEl = document.getElementById("admin-user");
    const passEl = document.getElementById("admin-pass");

    if (!userEl || !passEl) return;
    
    const phone_number = userEl.value;
    const password = passEl.value;

    if (!phone_number || !password) {
        return alert("Please fill in all security fields!");
    }

    try {
        const response = await fetch("/api/admin/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ phone_number, password })
        });

        const data = await response.json();

        if (response.ok) {
            adminToken = data.token;
            localStorage.setItem("admin_token", data.token);
            showDashboard();
        } else {
            alert(data.message || "Invalid Admin Credentials!");
        }
    } catch (err) {
        console.error("Login Error:", err);
        alert("Server connection failed!");
    }
}

function adminLogout() {
    adminToken = null;
    localStorage.removeItem("admin_token");
    clearInterval(liveInterval);
    
    const dashboard = document.getElementById("admin-dashboard");
    const authSection = document.getElementById("admin-auth");
    
    if (dashboard) dashboard.classList.remove("active");
    if (authSection) authSection.classList.add("active");
}

function showDashboard() {
    const authSection = document.getElementById("admin-auth");
    const dashboard = document.getElementById("admin-dashboard");
    
    if (authSection) authSection.classList.remove("active");
    if (dashboard) dashboard.classList.add("active");
    
    // ඩෑෂ්බෝඩ් ආපු ගමන් මුල්ම ටැබ් එක (Deposits) ලෝඩ් කරනවා
    switchAdminTab('deposits');
    
    // සජීවීව ඩේටා අප්ඩේට් වෙන්න තත්පර 3න් 3ට රන් වෙන ලූප් එක ස්ටාර්ට් කරනවා
    clearInterval(liveInterval);
    liveInterval = setInterval(fetchLiveAdminData, 3000);
    fetchLiveAdminData(); // මුල්ම පාර වහාම රන් කරනවා
}

// ==========================================
// 📑 TAB SWITCHING CONTROLLER (ටැබ් මාරු කිරීම)
// ==========================================
function switchAdminTab(tabName) {
    // ඔක්කොම ටැබ් බටන්ස් සහ කන්ටෙන්ට්ස් Active ක්ලාස් එකෙන් අයින් කරනවා
    document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
    document.querySelectorAll(".tab-content").forEach(c => c.classList.remove("active"));

    // ක්ලික් කරපු ටැබ් එකේ බටන් එක සහ කන්ටෙන්ට් එක විතරක් Active කරනවා
    const tabBtn = document.getElementById(`tab-btn-${tabName}`);
    const tabContent = document.getElementById(`tab-${tabName}`);
    
    if (tabBtn) tabBtn.classList.add("active");
    if (tabContent) tabContent.classList.add("active");

    // ටැබ් එක මාරු කරපු ගමන් අදාළ ඩේටා වහාම අප්ඩේට් කරනවා
    fetchLiveAdminData();
}

// ==========================================
// 📊 REALTIME FETCH ENGINE (ඩේටා ලයිව් අප්ඩේට් එක)
// ==========================================
async function fetchLiveAdminData() {
    if (!adminToken) return;

    try {
        const response = await fetch("/api/admin/dashboard-data", {
            headers: { "Authorization": `Bearer ${adminToken}` }
        });
        
        if (response.status === 401 || response.status === 403) {
            return adminLogout(); // ටෝකන් එක අවුල් නම් ඔටෝ ලොග්අවුට් කරනවා
        }

        const data = await response.json();
        if (!response.ok) return;

        // 1. උඩින්ම තියෙන Counts සහ Timer අප්ඩේට් කිරීම
        const depCountEl = document.getElementById("count-dep");
        const witCountEl = document.getElementById("count-wit");
        const periodEl = document.getElementById("adm-period");
        const timerEl = document.getElementById("adm-timer");
        const cheatStatusEl = document.getElementById("active-cheat-status");

        if (depCountEl && data.pendingDeposits) depCountEl.innerText = data.pendingDeposits.length;
        if (witCountEl && data.pendingWithdrawals) witCountEl.innerText = data.pendingWithdrawals.length;
        if (periodEl) periodEl.innerText = data.currentPeriodId || "---------";
        if (timerEl) timerEl.innerText = data.timeLeft || "00:00";
        if (cheatStatusEl) {
            cheatStatusEl.innerText = window?.nextForcedResult ? window.nextForcedResult.toUpperCase() : "None (System Auto Mode)";
        }

       // 2. 📥 DEPOSITS TABLE එක අප්ඩේට් කිරීම (100% FIXED FOR REDIRECT & COIN REWARD)
        const depBody = document.getElementById("admin-dep-list");
        if (depBody && data.pendingDeposits) {
            depBody.innerHTML = data.pendingDeposits.length === 0 ? `<tr><td colspan="5" style="text-align:center; color:#9ca3af;">No pending deposit requests.</td></tr>` : "";
            data.pendingDeposits.forEach(dep => {
                depBody.innerHTML += `
                    <tr>
                        <td><b>User ID: ${dep.phone_number}</b></td>
                        <td style="color:#10b981; font-weight:bold;">$${parseFloat(dep.amount).toFixed(2)}</td>
                        <td style="font-family:monospace; font-size:12px;">${dep.txid}</td>
                        <td>
                            <button class="btn-table" style="background:#1e293b; color:#38bdf8; border:1px solid #334155; padding:4px 8px; border-radius:4px; cursor:pointer;" 
                                    onclick="event.preventDefault(); alert('User TxID: ' + '${dep.txid}' + '\\n\\nඩේටාබේස් එකේ Screenshot ලින්ක් එකක් නැති නිසා, කරුණාකර මෙම TxID එක ඔයාගේ Binance/Merchant එකේ පරීක්ෂා කරන්න.')">
                                👁️ View TxID
                            </button>
                        </td>
                        <td>
                            <button class="btn-table btn-approve" onclick="processTx('${dep.id}', 'deposit', 'approve')">Approve</button>
                            <button class="btn-table btn-reject" onclick="openRejectModal('${dep.id}', 'deposit')">Reject</button>
                        </td>
                    </tr>`;
            });
        }
        
        // 3. 📤 WITHDRAWALS TABLE එක අප්ඩේට් කිරීම (100% FIXED FOR wallet_address COLUMN)
        const witBody = document.getElementById("admin-wit-list");
        if (witBody && data.pendingWithdrawals) {
            witBody.innerHTML = data.pendingWithdrawals.length === 0 ? `<tr><td colspan="5" style="text-align:center; color:#9ca3af;">No pending withdrawal requests.</td></tr>` : "";
            data.pendingWithdrawals.forEach(wit => {
                // ඩේටාබේස් එකට අනුව wit.address වෙනුවට wit.wallet_address ලෙස නිවැරදි කර ඇත
                const targetAddress = wit.wallet_address || wit.address || "No Address Found";
                
                witBody.innerHTML += `
                    <tr>
                        <td>UID: ${wit.phone_number}</td>
                        <td style="color:#ef4444; font-weight:bold;">$${parseFloat(wit.amount).toFixed(2)}</td>
                        <td style="font-family:monospace; font-size:13px; color:#f59e0b;">${targetAddress}</td>
                        <td>${new Date(wit.created_at).toLocaleDateString()}</td>
                        <td>
                            <button class="btn-table btn-approve" onclick="processTx('${wit.id}', 'withdraw', 'approve')">Approve</button>
                            <button class="btn-table btn-reject" onclick="openRejectModal('${wit.id}', 'withdraw')">Reject</button>
                        </td>
                    </tr>`;
            });
        }
        
        // 4. 👥 USERS LIST එක අප්ඩේට් කිරීම
        const userBody = document.getElementById("admin-user-list");
        if (userBody && data.users) {
            userBody.innerHTML = "";
            data.users.forEach(user => {
                userBody.innerHTML += `
                    <tr class="user-row-item" data-search="${user.phone_number.toLowerCase()} ${user.uid}">
                        <td>${user.uid}</td>
                        <td><b>${user.phone_number}</b></td>
                        <td style="color:#f59e0b; font-weight:bold;">${parseFloat(user.coins).toFixed(2)}</td>
                        <td style="color:#9ca3af;">$${(parseFloat(user.coins) / 100).toFixed(2)}</td>
                        <td>$${parseFloat(user.referralBalance).toFixed(2)}</td>
                        <td>
                            <button class="btn-table btn-approve" style="background:#10b981; color:white;" onclick="modifyUserBalance('${user.id}', 'add')">+ Add</button>
                            <button class="btn-table btn-reject" style="background:#ef4444; color:white;" onclick="modifyUserBalance('${user.id}', 'cut')">- Cut</button>
                        </td>
                    </tr>`;
            });
        }

        // 5. 📊 LIVE BET POOL DATA (Colors & Numbers Engines Loop Fixed)
        let poolTotals = { green: 0, violet: 0, red: 0 };
        let poolCounts = { green: 0, violet: 0, red: 0 };
        let numTotals = Array(10).fill(0);
        
        if (data.liveBets) {
            data.liveBets.forEach(b => {
                if (poolTotals[b.betOn] !== undefined) {
                    poolTotals[b.betOn] += parseFloat(b.amount);
                    poolCounts[b.betOn]++;
                }
                if (!isNaN(b.betOn) && parseInt(b.betOn) >= 0 && parseInt(b.betOn) <= 9) {
                    numTotals[parseInt(b.betOn)] += parseFloat(b.amount);
                }
            });
        }

        const gAmt = document.getElementById("pool-green-amount");
        const gCnt = document.getElementById("pool-green-count");
        const vAmt = document.getElementById("pool-violet-amount");
        const vCnt = document.getElementById("pool-violet-count");
        const rAmt = document.getElementById("pool-red-amount");
        const rCnt = document.getElementById("pool-red-count");

        if (gAmt) gAmt.innerText = poolTotals.green.toFixed(2);
        if (gCnt) gCnt.innerText = poolCounts.green;
        if (vAmt) vAmt.innerText = poolTotals.violet.toFixed(2);
        if (vCnt) vCnt.innerText = poolCounts.violet;
        if (rAmt) rAmt.innerText = poolTotals.red.toFixed(2);
        if (rCnt) rCnt.innerText = poolCounts.red;

        // 🔢 තනි තනි අංක 10යේ Live Pool එක අප්ඩේට් කිරීම
        for (let i = 0; i <= 9; i++) {
            const numEl = document.getElementById(`pool-num-${i}`);
            if (numEl) numEl.innerText = numTotals[i].toFixed(2);
        }

        // 📜 6වෙනි ඔප්ෂන් එක: GAME HISTORY TABLE එක ලයිව් අප්ඩේට් කිරීම
        const historyBody = document.getElementById("admin-history-list");
        if (historyBody && data.gameHistory) {
            historyBody.innerHTML = data.gameHistory.length === 0 ? `<tr><td colspan="4" style="text-align:center; color:#9ca3af;">No game history available.</td></tr>` : "";
            data.gameHistory.forEach(hist => {
                const profitColor = hist.systemProfit >= 0 ? "#10b981" : "#ef4444";
                historyBody.innerHTML += `
                    <tr>
                        <td><b>${hist.periodId}</b></td>
                        <td><span style="text-transform:uppercase; font-weight:bold;">${hist.winningColor}</span> (${hist.winningNumber})</td>
                        <td>$${parseFloat(hist.totalBetsAmount).toFixed(2)}</td>
                        <td style="color:${profitColor}; font-weight:bold;">$${parseFloat(hist.systemProfit).toFixed(2)}</td>
                    </tr>`;
            });
        }

        // System Config Inputs පිරවීම
        const trc20El = document.getElementById("cfg-trc20");
        const tgEl = document.getElementById("cfg-tg");
        if (trc20El && tgEl && data.config) {
            if (trc20El.value === "") trc20El.value = data.config.trc20_deposit_address || "";
            if (tgEl.value === "") tgEl.value = data.config.telegram_support_link || "";
        }

    } catch (err) {
        console.error("Data Sync Error:", err);
    }
}

// ==========================================
// 🎯 CHEAT CONTROLLER ENGINE (කලින් තීරණය කිරීම)
// ==========================================
async function setNextManualResult(colorType) {
    try {
        const response = await fetch("/api/admin/set-cheat", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${adminToken}`
            },
            body: JSON.stringify({ color: colorType })
        });
        const resData = await response.json();
        if(response.ok) {
            alert(`Cheat Mode Status: ${colorType.toUpperCase()} successfully updated!`);
            fetchLiveAdminData();
        } else {
            alert(resData.message);
        }
    } catch (err) {
        alert("Failed to trigger cheat command!");
    }
}

// ==========================================
// 💸 APPROVE & REJECT CONTROLLER MECHANISM
// ==========================================
async function processTx(id, type, action) {
    if (!confirm(`Are you sure you want to ${action} this ${type} request?`)) return;

    try {
        const response = await fetch(`/api/admin/process-tx`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${adminToken}`
            },
            body: JSON.stringify({ id, type, action })
        });
        const data = await response.json();
        if (response.ok) {
            alert("Transaction completed successfully!");
            fetchLiveAdminData();
        } else {
            alert(data.message);
        }
    } catch (err) {
        alert("Error updating tx transaction!");
    }
}

function openRejectModal(id, type) {
    const rId = document.getElementById("reject-tx-id");
    const rType = document.getElementById("reject-tx-type");
    const rReason = document.getElementById("reject-reason");
    const rModal = document.getElementById("reject-modal");

    if (rId) rId.value = id;
    if (rType) rType.value = type;
    if (rReason) rReason.value = "";
    if (rModal) rModal.style.display = "flex"; // Modal එක Screen එක මැදට ගැනීම
}

function closeRejectModal() {
    const rModal = document.getElementById("reject-modal");
    if (rModal) rModal.style.display = "none";
}

async function confirmRejectionAction() {
    const id = document.getElementById("reject-tx-id").value;
    const type = document.getElementById("reject-tx-type").value;
    const reason = document.getElementById("reject-reason").value;

    if (!reason) return alert("Please specify a reason for user rejection!");

    try {
        const response = await fetch(`/api/admin/process-tx`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${adminToken}`
            },
            body: JSON.stringify({ id, type, action: 'reject', reason })
        });
        if (response.ok) {
            closeRejectModal();
            alert("Request rejected successfully!");
            fetchLiveAdminData();
        }
    } catch (err) {
        alert("Error rejecting transaction.");
    }
}

// ==========================================
// 👥 USER BALANCE MODIFIER (+ / - COINS)
// ==========================================
async function modifyUserBalance(userId, mode) {
    const amountStr = prompt(`Enter Coins amount to ${mode === 'add' ? 'ADD to' : 'DEDUCT from'} this user:`);
    if (!amountStr || isNaN(amountStr)) return;
    const amount = parseFloat(amountStr);

    try {
        const response = await fetch("/api/admin/modify-balance", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${adminToken}`
            },
            body: JSON.stringify({ userId, mode, amount })
        });
        if (response.ok) {
            alert("User balance modified successfully!");
            fetchLiveAdminData();
        }
    } catch (err) {
        alert("Error modifying user wallet.");
    }
}

// ==========================================
// ⚙️ SYSTEM SETTINGS CONFIGURATOR
// ==========================================
async function saveSystemConfig() {
    const masterTrc20 = document.getElementById("cfg-trc20").value;
    const telegramLink = document.getElementById("cfg-tg").value;

    try {
        const response = await fetch("/api/admin/update-config", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${adminToken}`
            },
            body: JSON.stringify({ masterTrc20, telegramLink })
        });
        if (response.ok) {
            alert("System configuration fields updated successfully!");
        }
    } catch (err) {
        alert("Failed to save variables.");
    }
}

// ==========================================
// 🔍 USERS TABLE FILTER SEARCH INTERACTION
// ==========================================
function filterUsersTable() {
    const searchInput = document.getElementById("user-search");
    if (!searchInput) return;
    
    const query = searchInput.value.toLowerCase();
    document.querySelectorAll(".user-row-item").forEach(row => {
        const searchStr = row.getAttribute("data-search");
        if (searchStr && searchStr.includes(query)) {
            row.style.display = "";
        } else {
            row.style.display = "none";
        }
    });
}