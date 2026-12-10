const DashboardModule = {
  _cache: {
    users: { data: null, time: 0 },
    leaves: { data: null, time: 0 },
    contracts: { data: null, time: 0 },
    payments: { data: null, time: 0 }
  },
  CACHE_TTL_MS: 60 * 1000,

  clearCache() {
    this._cache = {
      users: { data: null, time: 0 },
      leaves: { data: null, time: 0 },
      contracts: { data: null, time: 0 },
      payments: { data: null, time: 0 }
    };
  },

  isCacheValid(key) {
    const entry = this._cache[key];
    return Boolean(entry && entry.data && (Date.now() - entry.time < this.CACHE_TTL_MS));
  },

  renderCardLoader(text = 'Đang tải dữ liệu...') {
    return `
      <div class="card-loading-wrap">
        <div class="card-loading-track"><div class="card-loading-runner"></div></div>
        <div class="card-loading-label">${Utils.escapeHTML(text)}</div>
      </div>
    `;
  },

  render(forceRefresh = false) {
    const year = new Date().getFullYear();
    const container = document.getElementById('main-content');

    // 1. Dựng sẵn toàn bộ khung 4 thành phần với thanh trượt loading
    container.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px;flex-wrap:wrap;gap:10px;">
        <div class="section-heading" style="margin:0;">
          <i class="fa-solid fa-users" style="color:#2563eb;"></i> Nhóm Nhân sự
        </div>
        <button id="btn-refresh-dashboard" class="btn btn-outline">
          <i class="fa-solid fa-rotate"></i> Làm mới dữ liệu
        </button>
      </div>

      <div class="stats-grid">
        <!-- Box 1: Tài khoản -->
        <div class="stat-card" id="dash-card-users">
          <div style="flex:1;min-width:0;padding-right:12px;">
            <div class="stat-label">Tổng số tài khoản Đang hoạt động</div>
            <div id="dash-users-body">${this.renderCardLoader('Đang tải tài khoản...')}</div>
          </div>
          <div class="stat-icon blue"><i class="fa-solid fa-user-check"></i></div>
        </div>

        <!-- Box 2: Nghỉ phép -->
        <div class="stat-card-detail">
          <div class="stat-card-detail-head">
            <div class="stat-card-detail-title">
              <div class="stat-icon amber" style="width:38px;height:38px;font-size:16px;border-radius:10px;">
                <i class="fa-solid fa-calendar-minus"></i>
              </div>
              <span id="dash-leaves-title">Nghỉ phép (Năm ${year})</span>
            </div>
            <button id="btn-goto-leaves" class="btn btn-outline" style="padding:6px 12px;font-size:12.5px;">
              Quản lý <i class="fa-solid fa-arrow-right"></i>
            </button>
          </div>
          <div id="dash-leaves-body">${this.renderCardLoader('Đang tải thống kê nghỉ phép...')}</div>
        </div>

        <!-- Box 3: Hợp đồng lao động -->
        <div class="stat-card-detail">
          <div class="stat-card-detail-head">
            <div class="stat-card-detail-title">
              <div class="stat-icon indigo" style="width:38px;height:38px;font-size:16px;border-radius:10px;">
                <i class="fa-solid fa-file-contract"></i>
              </div>
              <span>Hợp đồng lao động</span>
            </div>
            <button id="btn-goto-contracts" class="btn btn-outline" style="padding:6px 12px;font-size:12.5px;">
              Quản lý <i class="fa-solid fa-arrow-right"></i>
            </button>
          </div>
          <div id="dash-contracts-body">${this.renderCardLoader('Đang tải thống kê hợp đồng...')}</div>
        </div>
      </div>

      <div class="section-heading"><i class="fa-solid fa-coins" style="color:#059669;"></i> Nhóm Tài chính</div>
      <div class="stats-grid">
        <!-- Box 4: Yêu cầu thanh toán -->
        <div class="stat-card-detail">
          <div class="stat-card-detail-head">
            <div class="stat-card-detail-title">
              <div class="stat-icon emerald" style="width:38px;height:38px;font-size:16px;border-radius:10px;">
                <i class="fa-solid fa-file-invoice-dollar"></i>
              </div>
              <span id="dash-payments-title">Yêu cầu thanh toán (Năm ${year})</span>
            </div>
            <button id="btn-goto-payments" class="btn btn-outline" style="padding:6px 12px;font-size:12.5px;">
              Xem danh sách <i class="fa-solid fa-arrow-right"></i>
            </button>
          </div>
          <div id="dash-payments-body">${this.renderCardLoader('Đang tải yêu cầu thanh toán...')}</div>
        </div>
      </div>
    `;

    document.getElementById('btn-refresh-dashboard').addEventListener('click', () => this.render(true));
    document.getElementById('btn-goto-leaves').addEventListener('click', () => App.navigate('leave-requests'));
    document.getElementById('btn-goto-contracts').addEventListener('click', () => App.navigate('contracts'));
    document.getElementById('btn-goto-payments').addEventListener('click', () => App.navigate('expense-approval'));

    // 2. Gọi song song 4 thành phần độc lập — cái nào xong trước sẽ hiện trước
    this.loadUsersSection(forceRefresh);
    this.loadLeavesSection(forceRefresh);
    this.loadContractsSection(forceRefresh);
    this.loadPaymentsSection(forceRefresh);
  },

  async loadUsersSection(forceRefresh) {
    if (!forceRefresh && this.isCacheValid('users')) {
      this.paintUsers(this._cache.users.data);
      return;
    }
    const res = await API.call('getDashboardUsersStats');
    if (App.currentPage !== 'dashboard') return;
    if (res && res.success) {
      this._cache.users = { data: res.data, time: Date.now() };
      this.paintUsers(res.data);
    } else {
      const el = document.getElementById('dash-users-body');
      if (el) el.innerHTML = `<span style="color:#dc2626;font-size:13px;">Không thể tải dữ liệu</span>`;
    }
  },

  paintUsers(d) {
    const el = document.getElementById('dash-users-body');
    if (!el) return;
    el.innerHTML = `<div class="stat-value">${d.activeUsersCount}</div>`;
  },

  async loadLeavesSection(forceRefresh) {
    if (!forceRefresh && this.isCacheValid('leaves')) {
      this.paintLeaves(this._cache.leaves.data);
      return;
    }
    const res = await API.call('getDashboardLeaveStats');
    if (App.currentPage !== 'dashboard') return;
    if (res && res.success) {
      this._cache.leaves = { data: res.data, time: Date.now() };
      this.paintLeaves(res.data);
    } else {
      const el = document.getElementById('dash-leaves-body');
      if (el) el.innerHTML = `<span style="color:#dc2626;font-size:13px;">Không thể tải dữ liệu nghỉ phép</span>`;
    }
  },

  paintLeaves(ls) {
    const titleEl = document.getElementById('dash-leaves-title');
    const el = document.getElementById('dash-leaves-body');
    if (!el) return;
    if (titleEl && ls.currentYear) titleEl.textContent = `Nghỉ phép (Năm ${ls.currentYear})`;

    const carryoverListHtml = ls.carryoverDetails && ls.carryoverDetails.length
      ? ls.carryoverDetails.map(item => `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 10px;background:#ffffff;border:1px solid #fde68a;border-radius:7px;font-size:12.5px;">
            <span style="color:#92400e;"><i class="fa-regular fa-clock" style="margin-right:5px;"></i>Hết hạn: <strong>${Utils.escapeHTML(item.ngayHetHan)}</strong></span>
            <strong style="color:#d97706;">${item.soNgay} ngày</strong>
          </div>
        `).join('')
      : `<div style="font-size:12.5px;color:#92400e;">Không có phép tồn năm trước</div>`;

    el.innerHTML = `
      <div class="stat-sub-grid">
        <div class="stat-sub-item ${ls.pendingLeaveCount > 0 ? 'danger-item' : ''}">
          <span class="stat-sub-label">Đơn nghỉ phép Chờ duyệt</span>
          <span class="stat-sub-num">${ls.pendingLeaveCount}</span>
        </div>
        <div class="stat-sub-item">
          <span class="stat-sub-label">Tổng ngày phép năm còn hiệu lực</span>
          <span class="stat-sub-num">${ls.totalEffectiveAnnualDays}</span>
        </div>
        <div class="stat-sub-item">
          <span class="stat-sub-label">Tổng ngày phép năm đã sử dụng (LP001)</span>
          <span class="stat-sub-num" style="color:#059669;">${ls.usedAnnualLeaveDays}</span>
        </div>
        <div class="stat-sub-item warning-item" style="grid-column: 1 / -1; flex-direction: column; align-items: stretch; gap: 8px;">
          <div style="display:flex;align-items:center;justify-content:space-between;">
            <span class="stat-sub-label">Tổng ngày phép năm còn tồn năm trước chưa sử dụng</span>
            <span class="stat-sub-num">${ls.totalCarryoverDays} ngày</span>
          </div>
          <div style="display:flex;flex-direction:column;gap:6px;">
            ${carryoverListHtml}
          </div>
        </div>
      </div>
    `;
  },

  async loadContractsSection(forceRefresh) {
    if (!forceRefresh && this.isCacheValid('contracts')) {
      this.paintContracts(this._cache.contracts.data);
      return;
    }
    const res = await API.call('getDashboardContractStats');
    if (App.currentPage !== 'dashboard') return;
    if (res && res.success) {
      this._cache.contracts = { data: res.data, time: Date.now() };
      this.paintContracts(res.data);
    } else {
      const el = document.getElementById('dash-contracts-body');
      if (el) el.innerHTML = `<span style="color:#dc2626;font-size:13px;">Không thể tải dữ liệu hợp đồng</span>`;
    }
  },

  paintContracts(cs) {
    const el = document.getElementById('dash-contracts-body');
    if (!el) return;
    el.innerHTML = `
      <div class="stat-sub-grid">
        <div class="stat-sub-item danger-item">
          <span class="stat-sub-label">Sắp đến hạn (0 – 45 ngày)</span>
          <span class="stat-sub-num">${cs.expiringSoonCount}</span>
        </div>
        <div class="stat-sub-item">
          <span class="stat-sub-label">Đang soạn thảo</span>
          <span class="stat-sub-num">${cs.draftingCount}</span>
        </div>
        <div class="stat-sub-item">
          <span class="stat-sub-label">Đang thực hiện ký</span>
          <span class="stat-sub-num">${cs.signingCount}</span>
        </div>
        <div class="stat-sub-item warning-item">
          <span class="stat-sub-label">Chưa có File Scan</span>
          <span class="stat-sub-num">${cs.missingScanCount}</span>
        </div>
        <div class="stat-sub-item warning-item">
          <span class="stat-sub-label">Chưa có File Mềm</span>
          <span class="stat-sub-num">${cs.missingSoftCount}</span>
        </div>
      </div>
    `;
  },

  async loadPaymentsSection(forceRefresh) {
    if (!forceRefresh && this.isCacheValid('payments')) {
      this.paintPayments(this._cache.payments.data);
      return;
    }
    const res = await API.call('getDashboardPaymentStats');
    if (App.currentPage !== 'dashboard') return;
    if (res && res.success) {
      this._cache.payments = { data: res.data, time: Date.now() };
      this.paintPayments(res.data);
    } else {
      const el = document.getElementById('dash-payments-body');
      if (el) el.innerHTML = `<span style="color:#dc2626;font-size:13px;">Không thể tải dữ liệu thanh toán</span>`;
    }
  },

  paintPayments(ps) {
    const titleEl = document.getElementById('dash-payments-title');
    const el = document.getElementById('dash-payments-body');
    if (!el) return;
    if (titleEl && ps.currentYear) titleEl.textContent = `Yêu cầu thanh toán (Năm ${ps.currentYear})`;

    el.innerHTML = `
      <div class="stat-sub-grid">
        <div class="stat-sub-item warning-item">
          <span class="stat-sub-label">Chờ xem xét</span>
          <span class="stat-sub-num">${ps.pendingReviewCount}</span>
        </div>
        <div class="stat-sub-item">
          <span class="stat-sub-label">Đã duyệt</span>
          <span class="stat-sub-num" style="color:#059669;">${ps.approvedCount}</span>
        </div>
        <div class="stat-sub-item">
          <span class="stat-sub-label">Từ chối</span>
          <span class="stat-sub-num" style="color:#dc2626;">${ps.rejectedCount}</span>
        </div>
      </div>
    `;
  }
};