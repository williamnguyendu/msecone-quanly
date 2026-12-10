const LeaveRequestsModule = {
  requests: [],
  categories: [],
  quotas: [],
  employees: [],
  _cacheTime: 0,
  CACHE_TTL_MS: 60 * 1000,

  activeSection: 'list', // 'list' | 'report-usage' | 'report-annual'
  activeStatusTab: 'Chờ duyệt',
  selectedYear: new Date().getFullYear(),
  calYear: new Date().getFullYear(),
  calMonth: new Date().getMonth(), // 0-11

  // Trạng thái bộ lọc Báo cáo nghỉ phép
  usageReportMode: 'month', // 'month' | 'quarter' | 'year'
  usageReportYear: new Date().getFullYear(),
  usageReportMonth: new Date().getMonth() + 1, // 1-12
  usageReportQuarter: Math.floor(new Date().getMonth() / 3) + 1, // 1-4

  // Trạng thái bộ lọc Báo cáo phép năm
  annualReportYear: new Date().getFullYear(),

  // Chart instances
  usageChartInstance: null,
  annualChartInstance: null,

  CHART_COLORS: [
    '#2563eb', '#0ea5e9', '#10b981', '#f59e0b',
    '#8b5cf6', '#ec4899', '#ef4444', '#14b8a6', '#6366f1'
  ],

  clearCache() {
    this.requests = [];
    this.categories = [];
    this.quotas = [];
    this.employees = [];
    this._cacheTime = 0;
  },

  destroyCharts() {
    if (this.usageChartInstance) { this.usageChartInstance.destroy(); this.usageChartInstance = null; }
    if (this.annualChartInstance) { this.annualChartInstance.destroy(); this.annualChartInstance = null; }
  },

  getNowVNFull() {
    const now = new Date();
    const parts = new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
    }).formatToParts(now).reduce((a, p) => { a[p.type] = p.value; return a; }, {});
    return {
      dateTime: `${parts.day}/${parts.month}/${parts.year} ${parts.hour}:${parts.minute}:${parts.second}`,
      dateFile: `${parts.day}-${parts.month}-${parts.year}`
    };
  },

  getAvailableYears() {
    const curY = new Date().getFullYear();
    const set = new Set([curY, curY - 1, curY + 1]);
    this.requests.forEach(r => {
      if (r.NgayBatDauISO) set.add(Number(r.NgayBatDauISO.slice(0, 4)));
    });
    this.quotas.forEach(q => {
      if (q.NamApDung) set.add(Number(q.NamApDung));
    });
    return Array.from(set).filter(Boolean).sort((a, b) => b - a);
  },

  renderStatusBadge(status) {
    if (status === 'Đã duyệt') return `<span class="badge badge-active">Đã duyệt</span>`;
    if (status === 'Chờ duyệt') return `<span class="badge badge-signing">Chờ duyệt</span>`;
    if (status === 'Từ chối') return `<span class="badge badge-locked">Từ chối</span>`;
    return `<span class="badge badge-inactive">${Utils.escapeHTML(status)}</span>`;
  },

  async render(forceRefresh = false) {
    const container = document.getElementById('main-content');
    container.innerHTML = `
      <div class="module-subnav">
        <button class="subnav-btn ${this.activeSection === 'list' ? 'active' : ''}" data-sec="list">
          <i class="fa-regular fa-calendar-days"></i> Lịch & Danh sách đơn
        </button>
        <button class="subnav-btn ${this.activeSection === 'report-usage' ? 'active' : ''}" data-sec="report-usage">
          <i class="fa-solid fa-chart-column"></i> Báo cáo tình hình nghỉ phép
        </button>
        <button class="subnav-btn ${this.activeSection === 'report-annual' ? 'active' : ''}" data-sec="report-annual">
          <i class="fa-solid fa-chart-simple"></i> Báo cáo tình hình phép năm
        </button>
        <button id="btn-refresh-lr" class="btn btn-outline" style="margin-left:auto;">
          <i class="fa-solid fa-rotate"></i> Làm mới
        </button>
      </div>
      <div id="lr-section-body">
        <div class="card-panel" style="padding:32px;text-align:center;color:#64748b;">
          <i class="fa-solid fa-circle-notch fa-spin" style="font-size:22px;color:#2563eb;margin-bottom:10px;display:block;"></i>
          Đang tải dữ liệu đơn nghỉ phép...
        </div>
      </div>
    `;

    container.querySelectorAll('.subnav-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        this.activeSection = btn.dataset.sec;
        container.querySelectorAll('.subnav-btn').forEach(b => b.classList.toggle('active', b === btn));
        this.renderActiveSection();
      });
    });

    document.getElementById('btn-refresh-lr').addEventListener('click', () => this.loadData(true));

    await this.loadData(forceRefresh);
  },

  async loadData(forceRefresh = false) {
    const isCacheValid = !forceRefresh && this._cacheTime > 0 && (Date.now() - this._cacheTime < this.CACHE_TTL_MS);
    if (isCacheValid) {
      this.renderActiveSection();
      return;
    }

    const res = await API.call('getLeaveRequestsData');
    if (App.currentPage !== 'leave-requests') return;

    if (res && res.success) {
      this.requests = res.data.requests || [];
      this.categories = res.data.categories || [];
      this.quotas = res.data.quotas || [];
      this.employees = res.data.employees || [];
      this._cacheTime = Date.now();
      this.renderActiveSection();
    }
  },

  renderActiveSection() {
    this.destroyCharts();
    if (this.activeSection === 'list') {
      this.renderListAndCalendar();
    } else if (this.activeSection === 'report-usage') {
      this.renderUsageReport();
    } else if (this.activeSection === 'report-annual') {
      this.renderAnnualLeaveReport();
    }
  },

  /* =========================================================================
     1. LỊCH TRỰC QUAN & DANH SÁCH 4 TAB TRẠNG THÁI
     ========================================================================= */
  renderListAndCalendar() {
    const wrap = document.getElementById('lr-section-body');
    const years = this.getAvailableYears();

    wrap.innerHTML = `
      <!-- Calendar trực quan -->
      <div class="calendar-card">
        <div class="calendar-header">
          <div class="calendar-title">
            <i class="fa-regular fa-calendar-check" style="color:#2563eb;"></i>
            <span id="cal-month-label">Lịch nghỉ phép đã duyệt</span>
          </div>
          <div class="calendar-nav">
            <button type="button" id="cal-prev" class="btn btn-outline" style="padding:6px 11px;"><i class="fa-solid fa-chevron-left"></i></button>
            <button type="button" id="cal-today" class="btn btn-soft-primary" style="padding:6px 12px;">Tháng này</button>
            <button type="button" id="cal-next" class="btn btn-outline" style="padding:6px 11px;"><i class="fa-solid fa-chevron-right"></i></button>
          </div>
        </div>
        <div id="calendar-grid-wrap" class="calendar-grid"></div>
      </div>

      <!-- Danh sách đơn nghỉ phép theo 4 tab trạng thái -->
      <div class="card-panel">
        <div class="panel-toolbar">
          <div class="search-box">
            <i class="fa-solid fa-magnifying-glass"></i>
            <input type="text" id="lr-search-input" placeholder="Tìm theo Mã đơn, Tên nhân viên, Loại phép..." />
          </div>
          <div style="display:flex;align-items:center;gap:8px;">
            <label style="font-weight:600;font-size:13px;color:#475569;margin:0;">Năm:</label>
            <select id="lr-year-filter" style="width:auto;min-width:110px;">
              ${years.map(y => `<option value="${y}" ${y === this.selectedYear ? 'selected' : ''}>Năm ${y}</option>`).join('')}
            </select>
          </div>
        </div>

        <div id="lr-status-tabs" class="status-tabs-bar"></div>

        <div class="table-responsive">
          <table class="data-table">
            <thead>
              <tr>
                <th>Mã đơn</th>
                <th>Nhân viên xin nghỉ</th>
                <th>Loại phép</th>
                <th>Từ ngày</th>
                <th>Đến ngày</th>
                <th style="text-align:center;">Số ngày</th>
                <th>Người duyệt</th>
                <th>Trạng thái</th>
              </tr>
            </thead>
            <tbody id="lr-table-body"></tbody>
          </table>
        </div>
      </div>
    `;

    // Calendar navigation
    document.getElementById('cal-prev').addEventListener('click', () => {
      this.calMonth--;
      if (this.calMonth < 0) { this.calMonth = 11; this.calYear--; }
      this.renderCalendarGrid();
    });
    document.getElementById('cal-next').addEventListener('click', () => {
      this.calMonth++;
      if (this.calMonth > 11) { this.calMonth = 0; this.calYear++; }
      this.renderCalendarGrid();
    });
    document.getElementById('cal-today').addEventListener('click', () => {
      const now = new Date();
      this.calYear = now.getFullYear();
      this.calMonth = now.getMonth();
      this.renderCalendarGrid();
    });

    // Filters
    document.getElementById('lr-year-filter').addEventListener('change', (e) => {
      this.selectedYear = Number(e.target.value);
      this.renderStatusTabsAndTable();
    });
    document.getElementById('lr-search-input').addEventListener('input', () => {
      this.renderStatusTabsAndTable();
    });

    this.renderCalendarGrid();
    this.renderStatusTabsAndTable();
  },

  renderCalendarGrid() {
    const grid = document.getElementById('calendar-grid-wrap');
    const label = document.getElementById('cal-month-label');
    if (!grid || !label) return;

    const year = this.calYear;
    const month = this.calMonth; // 0-11
    label.textContent = `Lịch nghỉ phép đã duyệt — Tháng ${month + 1}/${year}`;

    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    // Thứ 2 = 0 ... Chủ nhật = 6
    const startOffset = (firstDay.getDay() + 6) % 7;
    const totalDays = lastDay.getDate();

    const approved = this.requests.filter(r => r.TrangThai === 'Đã duyệt' && r.NgayBatDauISO);

    const today = new Date();
    const todayISO = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

    const weekdays = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
    let html = weekdays.map(d => `<div class="cal-weekday">${d}</div>`).join('');

    for (let i = 0; i < startOffset; i++) {
      html += `<div class="cal-cell other-month"></div>`;
    }

    for (let day = 1; day <= totalDays; day++) {
      const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const dayEvents = approved.filter(r => {
        const start = r.NgayBatDauISO;
        const end = r.NgayKetThucISO || start;
        return iso >= start && iso <= end;
      });

      const pillsHtml = dayEvents.map(ev => `
        <div class="cal-event-pill" data-req-id="${Utils.escapeHTML(ev.MaDonXinNghiPhep)}" title="${Utils.escapeHTML(ev.TenNhanVien_XinNghi + ' - ' + ev.TenLoaiPhep)}">
          ${Utils.escapeHTML(ev.TenNhanVien_XinNghi)}
        </div>
      `).join('');

      html += `
        <div class="cal-cell ${iso === todayISO ? 'is-today' : ''}">
          <span class="cal-day-num">${day}</span>
          ${pillsHtml}
        </div>
      `;
    }

    const totalCells = startOffset + totalDays;
    const remainder = totalCells % 7 === 0 ? 0 : 7 - (totalCells % 7);
    for (let i = 0; i < remainder; i++) {
      html += `<div class="cal-cell other-month"></div>`;
    }

    grid.innerHTML = html;

    grid.querySelectorAll('.cal-event-pill').forEach(pill => {
      pill.addEventListener('click', () => {
        const req = this.requests.find(x => x.MaDonXinNghiPhep === pill.dataset.reqId);
        if (req) this.openDetailModal(req);
      });
    });
  },

  renderStatusTabsAndTable() {
    const tabsWrap = document.getElementById('lr-status-tabs');
    const tbody = document.getElementById('lr-table-body');
    if (!tabsWrap || !tbody) return;

    const yearReqs = this.requests.filter(r => {
      if (!r.NgayBatDauISO) return false;
      return Number(r.NgayBatDauISO.slice(0, 4)) === this.selectedYear;
    });

    const statuses = ['Chờ duyệt', 'Đã duyệt', 'Từ chối', 'Đã huỷ'];
    tabsWrap.innerHTML = statuses.map(st => {
      const count = yearReqs.filter(r => r.TrangThai === st).length;
      return `
        <button type="button" class="status-tab-btn ${this.activeStatusTab === st ? 'active' : ''}" data-st="${st}">
          <span>${st}</span>
          <span class="tab-count-badge">${count}</span>
        </button>
      `;
    }).join('');

    tabsWrap.querySelectorAll('.status-tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        this.activeStatusTab = btn.dataset.st;
        this.renderStatusTabsAndTable();
      });
    });

    const kw = (document.getElementById('lr-search-input')?.value || '').trim().toLowerCase();
    const filtered = yearReqs.filter(r => {
      if (r.TrangThai !== this.activeStatusTab) return false;
      if (!kw) return true;
      return (
        r.MaDonXinNghiPhep.toLowerCase().includes(kw) ||
        r.TenNhanVien_XinNghi.toLowerCase().includes(kw) ||
        r.MaNhanVien_XinNghi.toLowerCase().includes(kw) ||
        r.TenLoaiPhep.toLowerCase().includes(kw)
      );
    });

    if (!filtered.length) {
      tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;color:#64748b;padding:24px;">Không có đơn nghỉ phép nào ở trạng thái "${this.activeStatusTab}" trong năm ${this.selectedYear}.</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered.map(r => `
      <tr data-id="${Utils.escapeHTML(r.MaDonXinNghiPhep)}">
        <td><strong>${Utils.escapeHTML(r.MaDonXinNghiPhep)}</strong></td>
        <td>
          <div style="font-weight:600;color:#0f172a;">${Utils.escapeHTML(r.TenNhanVien_XinNghi)}</div>
          <div style="font-size:11.5px;color:#64748b;">${Utils.escapeHTML(r.MaNhanVien_XinNghi)}</div>
        </td>
        <td>${Utils.escapeHTML(r.TenLoaiPhep)}</td>
        <td>${Utils.escapeHTML(r.NgayBatDauNghi)} <span style="font-size:11.5px;color:#64748b;">(${Utils.escapeHTML(r.NgayBatDauNghi_LoaiNghi)})</span></td>
        <td>${Utils.escapeHTML(r.NgayKetThucNghi)} <span style="font-size:11.5px;color:#64748b;">(${Utils.escapeHTML(r.NgayKetThucNghi_LoaiNghi)})</span></td>
        <td style="text-align:center;"><strong>${r.TongSoNgayNghiThucTe}</strong></td>
        <td>${Utils.escapeHTML(r.TenNhanVien_PheDuyet || '—')}</td>
        <td>${this.renderStatusBadge(r.TrangThai)}</td>
      </tr>
    `).join('');

    tbody.querySelectorAll('tr[data-id]').forEach(tr => {
      tr.addEventListener('click', () => {
        const req = this.requests.find(x => x.MaDonXinNghiPhep === tr.dataset.id);
        if (req) this.openDetailModal(req);
      });
    });
  },

  /* ==================== MODAL CHI TIẾT ĐƠN & XOÁ (CẦN MẬT KHẨU) ==================== */
  openDetailModal(r) {
    document.getElementById('modal-lr-title').textContent = `Chi tiết đơn nghỉ phép — ${r.MaDonXinNghiPhep}`;
    const body = document.getElementById('modal-lr-body');

    body.innerHTML = `
      <div class="status-bar-box">
        <div>
          <span style="font-size:12px;color:#64748b;display:block;">Trạng thái đơn</span>
          ${this.renderStatusBadge(r.TrangThai)}
        </div>
        <div style="text-align:right;font-size:12.5px;color:#475569;">
          <div><strong>Tạo lúc:</strong> ${Utils.escapeHTML(r.ThoiGianTaoDon || '—')}</div>
          ${r.ThoiGianPheDuyet ? `<div><strong>Duyệt lúc:</strong> ${Utils.escapeHTML(r.ThoiGianPheDuyet)}</div>` : ''}
        </div>
      </div>

      <div class="modern-form">
        <div class="form-section">
          <div class="form-section-title"><i class="fa-solid fa-user-clock"></i> Thông tin đơn nghỉ phép</div>
          <div class="form-grid-2">
            <div class="form-group">
              <label>Nhân viên xin nghỉ</label>
              <input type="text" value="${Utils.escapeHTML(r.TenNhanVien_XinNghi + ' (' + r.MaNhanVien_XinNghi + ')')}" disabled />
            </div>
            <div class="form-group">
              <label>Loại phép</label>
              <input type="text" value="${Utils.escapeHTML(r.TenLoaiPhep)}" disabled />
            </div>
            <div class="form-group">
              <label>Ngày bắt đầu nghỉ</label>
              <input type="text" value="${Utils.escapeHTML(r.NgayBatDauNghi + ' — ' + r.NgayBatDauNghi_LoaiNghi)}" disabled />
            </div>
            <div class="form-group">
              <label>Ngày kết thúc nghỉ</label>
              <input type="text" value="${Utils.escapeHTML(r.NgayKetThucNghi + ' — ' + r.NgayKetThucNghi_LoaiNghi)}" disabled />
            </div>
            <div class="form-group">
              <label>Tổng số ngày nghỉ thực tế</label>
              <input type="text" value="${r.TongSoNgayNghiThucTe} ngày" disabled />
            </div>
            <div class="form-group">
              <label>Người phê duyệt</label>
              <input type="text" value="${Utils.escapeHTML(r.TenNhanVien_PheDuyet || 'Chưa có')}" disabled />
            </div>
            <div class="form-group" style="grid-column: 1 / -1;">
              <label>Nhân viên nhận bàn giao</label>
              <input type="text" value="${Utils.escapeHTML(r.TenNhanVienNhanBanGiao || 'Không có')}" disabled />
            </div>
            <div class="form-group" style="grid-column: 1 / -1;">
              <label>Nội dung nghỉ</label>
              <textarea disabled>${Utils.escapeHTML(r.NoiDungNghi || '—')}</textarea>
            </div>
            <div class="form-group" style="grid-column: 1 / -1; margin-bottom:0;">
              <label>Ghi chú</label>
              <textarea disabled>${Utils.escapeHTML(r.GhiChu || '—')}</textarea>
            </div>
          </div>
        </div>

        ${r.FileDinhKem ? `
          <div class="form-section">
            <div class="form-section-title"><i class="fa-solid fa-paperclip"></i> File đính kèm</div>
            <a href="${Utils.escapeHTML(r.FileDinhKem)}" target="_blank" rel="noopener" class="btn btn-soft-primary" style="text-decoration:none;">
              <i class="fa-solid fa-arrow-up-right-from-square"></i> Mở file đính kèm
            </a>
          </div>
        ` : ''}

        <div class="modal-actions" style="justify-content:space-between;flex-wrap:wrap;">
          <button type="button" id="btn-delete-lr" class="btn btn-soft-danger">
            <i class="fa-solid fa-trash-can"></i> Xoá đơn nghỉ phép
          </button>
          <button type="button" class="btn btn-secondary close-modal" data-target="modal-leave-detail">Đóng</button>
        </div>
      </div>
    `;

    this.bindCloseButtons();

    document.getElementById('btn-delete-lr').addEventListener('click', async () => {
      const password = await Utils.confirmPassword({
        title: 'Xác nhận xoá đơn nghỉ phép',
        message: `Đơn nghỉ phép ${r.MaDonXinNghiPhep} của ${r.TenNhanVien_XinNghi} sẽ bị xoá vĩnh viễn. Vui lòng nhập mật khẩu đăng nhập của bạn để xác nhận:`,
        confirmText: 'Xoá vĩnh viễn',
        cancelText: 'Huỷ bỏ'
      });
      if (!password) return;

      const res = await API.call('deleteLeaveRequest', {
        MaDonXinNghiPhep: r.MaDonXinNghiPhep,
        password: password
      }, { overlay: true, loadingText: 'Đang xác thực mật khẩu và xoá đơn...' });

      if (res && res.success) {
        Utils.showToast(res.message, 'success');
        document.getElementById('modal-leave-detail').classList.add('hidden');
        DashboardModule.clearCache();
        await this.loadData(true);
      } else if (res) {
        Utils.showToast(res.message, 'error');
      }
    });

    document.getElementById('modal-leave-detail').classList.remove('hidden');
  },

  /* =========================================================================
     2. BÁO CÁO TÌNH HÌNH NGHỈ PHÉP (THÁNG / QUÝ / NĂM + STACKED BAR + PDF A4)
     ========================================================================= */
  renderUsageReport() {
    const wrap = document.getElementById('lr-section-body');
    const years = this.getAvailableYears();

    wrap.innerHTML = `
      <div class="card-panel">
        <div class="report-filter-bar">
          <div class="report-filter-group">
            <select id="ur-mode">
              <option value="month" ${this.usageReportMode === 'month' ? 'selected' : ''}>Báo cáo theo Tháng</option>
              <option value="quarter" ${this.usageReportMode === 'quarter' ? 'selected' : ''}>Báo cáo theo Quý</option>
              <option value="year" ${this.usageReportMode === 'year' ? 'selected' : ''}>Báo cáo theo Năm</option>
            </select>
            <select id="ur-year">
              ${years.map(y => `<option value="${y}" ${y === this.usageReportYear ? 'selected' : ''}>Năm ${y}</option>`).join('')}
            </select>
            <select id="ur-month" class="${this.usageReportMode === 'month' ? '' : 'hidden'}">
              ${Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}" ${i + 1 === this.usageReportMonth ? 'selected' : ''}>Tháng ${i + 1}</option>`).join('')}
            </select>
            <select id="ur-quarter" class="${this.usageReportMode === 'quarter' ? '' : 'hidden'}">
              ${[1, 2, 3, 4].map(q => `<option value="${q}" ${q === this.usageReportQuarter ? 'selected' : ''}>Quý ${q}</option>`).join('')}
            </select>
          </div>
          <button type="button" id="btn-export-usage-pdf" class="btn btn-primary">
            <i class="fa-solid fa-file-pdf"></i> Xem trước & Xuất PDF (A4)
          </button>
        </div>

        <div id="ur-content"></div>
      </div>
    `;

    const rerender = () => {
      this.usageReportMode = document.getElementById('ur-mode').value;
      this.usageReportYear = Number(document.getElementById('ur-year').value);
      this.usageReportMonth = Number(document.getElementById('ur-month').value);
      this.usageReportQuarter = Number(document.getElementById('ur-quarter').value);
      document.getElementById('ur-month').classList.toggle('hidden', this.usageReportMode !== 'month');
      document.getElementById('ur-quarter').classList.toggle('hidden', this.usageReportMode !== 'quarter');
      this.computeAndRenderUsageReport();
    };

    document.getElementById('ur-mode').addEventListener('change', rerender);
    document.getElementById('ur-year').addEventListener('change', rerender);
    document.getElementById('ur-month').addEventListener('change', rerender);
    document.getElementById('ur-quarter').addEventListener('change', rerender);
    document.getElementById('btn-export-usage-pdf').addEventListener('click', () => this.openUsagePdfPreview());

    this.computeAndRenderUsageReport();
  },

  getUsageReportData() {
    const mode = this.usageReportMode;
    const year = this.usageReportYear;
    const month = this.usageReportMonth;
    const quarter = this.usageReportQuarter;

    let periodLabel = `NĂM ${year}`;
    let filePeriod = `Nam ${year}`;
    if (mode === 'month') {
      periodLabel = `THÁNG ${String(month).padStart(2, '0')}/${year}`;
      filePeriod = `Thang ${String(month).padStart(2, '0')}-${year}`;
    } else if (mode === 'quarter') {
      periodLabel = `QUÝ ${quarter}/${year}`;
      filePeriod = `Quy ${quarter}-${year}`;
    }

    const approved = this.requests.filter(r => {
      if (r.TrangThai !== 'Đã duyệt' || !r.NgayBatDauISO) return false;
      const y = Number(r.NgayBatDauISO.slice(0, 4));
      const m = Number(r.NgayBatDauISO.slice(5, 7));
      if (y !== year) return false;
      if (mode === 'month') return m === month;
      if (mode === 'quarter') return Math.ceil(m / 3) === quarter;
      return true;
    });

    let totalDays = 0;
    const byCategory = {}; // { TenLoaiPhep: days }
    const byEmployee = {}; // { maNV: { maNV, tenNV, total, types: { TenLoaiPhep: days } } }
    const monthlyByCat = {}; // { TenLoaiPhep: [12 months] }

    approved.forEach(r => {
      const days = Number(r.TongSoNgayNghiThucTe) || 0;
      const catName = r.TenLoaiPhep || r.MaDanhMucPhep || 'Khác';
      const mIdx = Number(r.NgayBatDauISO.slice(5, 7)) - 1;

      totalDays += days;
      byCategory[catName] = (byCategory[catName] || 0) + days;

      if (!byEmployee[r.MaNhanVien_XinNghi]) {
        byEmployee[r.MaNhanVien_XinNghi] = {
          maNV: r.MaNhanVien_XinNghi,
          tenNV: r.TenNhanVien_XinNghi,
          total: 0,
          types: {}
        };
      }
      byEmployee[r.MaNhanVien_XinNghi].total += days;
      byEmployee[r.MaNhanVien_XinNghi].types[catName] = (byEmployee[r.MaNhanVien_XinNghi].types[catName] || 0) + days;

      if (!monthlyByCat[catName]) monthlyByCat[catName] = Array(12).fill(0);
      if (mIdx >= 0 && mIdx < 12) monthlyByCat[catName][mIdx] += days;
    });

    const usedCategories = Object.keys(byCategory).sort();
    const empRows = Object.values(byEmployee).sort((a, b) => b.total - a.total);

    return { mode, year, periodLabel, filePeriod, totalDays, byCategory, usedCategories, empRows, monthlyByCat };
  },

  computeAndRenderUsageReport() {
    this.destroyCharts();
    const data = this.getUsageReportData();
    const content = document.getElementById('ur-content');

    const catCardsHtml = data.usedCategories.map(cat => `
      <div class="summary-mini-card">
        <div class="summary-mini-label">${Utils.escapeHTML(cat)}</div>
        <div class="summary-mini-val" style="font-size:18px;color:#0f172a;">${Number(data.byCategory[cat].toFixed(2))} <span style="font-size:12px;font-weight:500;color:#64748b;">ngày</span></div>
      </div>
    `).join('');

    content.innerHTML = `
      <div class="report-summary-strip">
        <div class="summary-mini-card highlight">
          <div class="summary-mini-label">Tổng số ngày phép đã dùng (${data.periodLabel})</div>
          <div class="summary-mini-val">${Number(data.totalDays.toFixed(2))} <span style="font-size:13px;font-weight:600;">ngày</span></div>
        </div>
        ${catCardsHtml || `<div class="summary-mini-card"><div class="summary-mini-label">Chi tiết loại phép</div><div style="color:#64748b;font-size:13px;margin-top:4px;">Chưa có ngày phép nào được sử dụng</div></div>`}
      </div>

      ${data.mode === 'year' ? `
        <div class="chart-panel">
          <div class="section-heading" style="margin-top:0;"><i class="fa-solid fa-chart-column" style="color:#2563eb;"></i> Biểu đồ cột chồng số ngày phép sử dụng theo từng tháng (Năm ${data.year})</div>
          <div class="chart-box"><canvas id="chart-usage-stacked"></canvas></div>
        </div>
      ` : ''}

      <div class="table-responsive">
        <table class="data-table">
          <thead>
            <tr>
              <th>Mã NV</th>
              <th>Họ tên nhân viên</th>
              ${data.usedCategories.map(c => `<th style="text-align:center;">${Utils.escapeHTML(c)}</th>`).join('')}
              <th style="text-align:center;">Tổng ngày nghỉ</th>
            </tr>
          </thead>
          <tbody>
            ${data.empRows.length ? data.empRows.map(emp => `
              <tr>
                <td><strong>${Utils.escapeHTML(emp.maNV)}</strong></td>
                <td>${Utils.escapeHTML(emp.tenNV)}</td>
                ${data.usedCategories.map(c => `<td style="text-align:center;">${emp.types[c] ? Number(emp.types[c].toFixed(2)) : '—'}</td>`).join('')}
                <td style="text-align:center;"><strong style="color:#2563eb;">${Number(emp.total.toFixed(2))}</strong></td>
              </tr>
            `).join('') : `<tr><td colspan="${3 + data.usedCategories.length}" style="text-align:center;color:#64748b;padding:24px;">Không có dữ liệu nghỉ phép trong kỳ báo cáo này.</td></tr>`}
          </tbody>
        </table>
      </div>
    `;

    if (data.mode === 'year') {
      const ctx = document.getElementById('chart-usage-stacked');
      const datasets = data.usedCategories.map((cat, idx) => ({
        label: cat,
        data: data.monthlyByCat[cat],
        backgroundColor: this.CHART_COLORS[idx % this.CHART_COLORS.length],
        borderRadius: 4
      }));

      this.usageChartInstance = new Chart(ctx, {
        type: 'bar',
        data: {
          labels: ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9', 'T10', 'T11', 'T12'],
          datasets: datasets
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: {
            x: { stacked: true },
            y: { stacked: true, beginAtZero: true, title: { display: true, text: 'Số ngày' } }
          },
          plugins: { legend: { position: 'bottom' } }
        }
      });
    }
  },

  openUsagePdfPreview() {
    const data = this.getUsageReportData();
    const now = this.getNowVNFull();
    const chartImg = (data.mode === 'year' && this.usageChartInstance)
      ? `<div class="pdf-avoid-break" style="margin:12px 0;">
           <div class="pdf-section-title">Biểu đồ sử dụng phép theo tháng (Năm ${data.year})</div>
           <img src="${this.usageChartInstance.toBase64Image()}" class="pdf-chart-img" />
         </div>`
      : '';

    const html = `
      <div class="pdf-a4-sheet" id="pdf-export-target">
        <div class="pdf-header">
          <div>
            <div class="pdf-brand">MSEC ONE</div>
            <div style="font-size:11px;color:#64748b;">Hệ thống Quản trị Nội bộ</div>
          </div>
          <div style="text-align:right;font-size:11px;color:#475569;">
            <div><strong>Kỳ báo cáo:</strong> ${data.periodLabel}</div>
            <div><strong>Thời điểm tạo:</strong> ${now.dateTime}</div>
          </div>
        </div>

        <div class="pdf-title">BÁO CÁO TÌNH HÌNH SỬ DỤNG CÁC LOẠI NGÀY PHÉP ${data.periodLabel}</div>
        <div class="pdf-meta">Thời điểm tạo báo cáo: ${now.dateTime}</div>

        <div class="pdf-avoid-break">
          <div class="pdf-section-title">1. Tổng hợp số ngày phép đã sử dụng theo loại phép</div>
          <table class="pdf-table">
            <thead>
              <tr>
                <th>Loại phép</th>
                <th style="text-align:right;width:120px;">Tổng số ngày</th>
              </tr>
            </thead>
            <tbody>
              ${data.usedCategories.length ? data.usedCategories.map(c => `
                <tr>
                  <td>${Utils.escapeHTML(c)}</td>
                  <td style="text-align:right;"><strong>${Number(data.byCategory[c].toFixed(2))}</strong></td>
                </tr>
              `).join('') : `<tr><td colspan="2" style="text-align:center;color:#64748b;">Không phát sinh ngày nghỉ phép</td></tr>`}
              <tr style="background:#eff6ff;font-weight:700;">
                <td>TỔNG CỘNG</td>
                <td style="text-align:right;color:#1d4ed8;">${Number(data.totalDays.toFixed(2))} ngày</td>
              </tr>
            </tbody>
          </table>
        </div>

        ${chartImg}

        <div>
          <div class="pdf-section-title">2. Chi tiết sử dụng phép theo từng nhân viên</div>
          <table class="pdf-table">
            <thead>
              <tr>
                <th style="width:70px;">Mã NV</th>
                <th>Họ tên nhân viên</th>
                ${data.usedCategories.map(c => `<th style="text-align:center;">${Utils.escapeHTML(c)}</th>`).join('')}
                <th style="text-align:center;width:75px;">Tổng cộng</th>
              </tr>
            </thead>
            <tbody>
              ${data.empRows.length ? data.empRows.map(emp => `
                <tr>
                  <td><strong>${Utils.escapeHTML(emp.maNV)}</strong></td>
                  <td>${Utils.escapeHTML(emp.tenNV)}</td>
                  ${data.usedCategories.map(c => `<td style="text-align:center;">${emp.types[c] ? Number(emp.types[c].toFixed(2)) : '—'}</td>`).join('')}
                  <td style="text-align:center;"><strong>${Number(emp.total.toFixed(2))}</strong></td>
                </tr>
              `).join('') : `<tr><td colspan="${3 + data.usedCategories.length}" style="text-align:center;color:#64748b;">Không có dữ liệu</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;

    const fileName = `Bao Cao Tinh Hinh Su Dung Phep - ${data.filePeriod} - ${now.dateFile}.pdf`;
    this.showPdfPreviewModal(html, fileName);
  },

  /* =========================================================================
     3. BÁO CÁO TÌNH HÌNH PHÉP NĂM (QUỸ PHÉP + BIỂU ĐỒ CỘT + PDF A4)
     ========================================================================= */
  renderAnnualLeaveReport() {
    const wrap = document.getElementById('lr-section-body');
    const years = this.getAvailableYears();

    wrap.innerHTML = `
      <div class="card-panel">
        <div class="report-filter-bar">
          <div class="report-filter-group">
            <label style="font-weight:600;font-size:13px;color:#475569;margin:0;">Năm báo cáo:</label>
            <select id="ar-year">
              ${years.map(y => `<option value="${y}" ${y === this.annualReportYear ? 'selected' : ''}>Năm ${y}</option>`).join('')}
            </select>
          </div>
          <button type="button" id="btn-export-annual-pdf" class="btn btn-primary">
            <i class="fa-solid fa-file-pdf"></i> Xem trước & Xuất PDF (A4)
          </button>
        </div>

        <div id="ar-content"></div>
      </div>
    `;

    document.getElementById('ar-year').addEventListener('change', (e) => {
      this.annualReportYear = Number(e.target.value);
      this.computeAndRenderAnnualReport();
    });
    document.getElementById('btn-export-annual-pdf').addEventListener('click', () => this.openAnnualPdfPreview());

    this.computeAndRenderAnnualReport();
  },

  getAnnualReportData() {
    const year = this.annualReportYear;
    const yearQuotas = this.quotas.filter(q => q.NamApDung === year);

    let totalRemainingAll = 0;
    const empQuotaRows = [];

    yearQuotas.forEach(q => {
      const effective = Number(q.TongSoNgayPhepDuocCap) || 0;
      const used = Number(q.SoNgayDaNghi) || 0;
      const remaining = Math.max(0, Number((effective - used).toFixed(2)));
      totalRemainingAll += remaining;

      if (used > 0) {
        empQuotaRows.push({
          maNV: q.MaNhanVien,
          tenNV: q.HoTenNhanVien,
          effective,
          used,
          remaining
        });
      }
    });

    empQuotaRows.sort((a, b) => b.used - a.used);

    // Biểu đồ cột số ngày phép năm đã sử dụng theo 12 tháng
    const monthlyAnnualDays = Array(12).fill(0);
    this.requests.forEach(r => {
      if (r.TrangThai !== 'Đã duyệt' || !r.NgayBatDauISO) return;
      const isAnnual = r.MaLoaiPhep === 'PHEPNAM' || r.TruQuyPhepNam;
      if (!isAnnual) return;
      if (Number(r.NgayBatDauISO.slice(0, 4)) !== year) return;
      const mIdx = Number(r.NgayBatDauISO.slice(5, 7)) - 1;
      if (mIdx >= 0 && mIdx < 12) {
        monthlyAnnualDays[mIdx] += Number(r.TongSoNgayNghiThucTe) || 0;
      }
    });

    return {
      year,
      totalRemainingAll: Number(totalRemainingAll.toFixed(2)),
      empQuotaRows,
      monthlyAnnualDays: monthlyAnnualDays.map(v => Number(v.toFixed(2)))
    };
  },

  computeAndRenderAnnualReport() {
    this.destroyCharts();
    const data = this.getAnnualReportData();
    const content = document.getElementById('ar-content');

    content.innerHTML = `
      <div class="report-summary-strip">
        <div class="summary-mini-card highlight">
          <div class="summary-mini-label">Tổng số lượng phép năm còn tồn (còn hiệu lực) — Năm ${data.year}</div>
          <div class="summary-mini-val">${data.totalRemainingAll} <span style="font-size:13px;font-weight:600;">ngày</span></div>
        </div>
        <div class="summary-mini-card">
          <div class="summary-mini-label">Số nhân viên đã sử dụng phép năm</div>
          <div class="summary-mini-val" style="color:#0f172a;">${data.empQuotaRows.length} <span style="font-size:13px;font-weight:500;color:#64748b;">nhân viên</span></div>
        </div>
      </div>

      <div class="chart-panel">
        <div class="section-heading" style="margin-top:0;"><i class="fa-solid fa-chart-simple" style="color:#2563eb;"></i> Số lượng ngày phép năm đã sử dụng theo từng tháng (Năm ${data.year})</div>
        <div class="chart-box"><canvas id="chart-annual-bar"></canvas></div>
      </div>

      <div class="table-responsive">
        <table class="data-table">
          <thead>
            <tr>
              <th>Mã NV</th>
              <th>Họ tên nhân viên</th>
              <th style="text-align:center;">Phép năm còn hiệu lực</th>
              <th style="text-align:center;">Đã sử dụng</th>
              <th style="text-align:center;">Chưa sử dụng</th>
            </tr>
          </thead>
          <tbody>
            ${data.empQuotaRows.length ? data.empQuotaRows.map(r => `
              <tr>
                <td><strong>${Utils.escapeHTML(r.maNV)}</strong></td>
                <td>${Utils.escapeHTML(r.tenNV)}</td>
                <td style="text-align:center;">${r.effective}</td>
                <td style="text-align:center;"><strong style="color:#2563eb;">${r.used}</strong></td>
                <td style="text-align:center;"><strong style="color:#059669;">${r.remaining}</strong></td>
              </tr>
            `).join('') : `<tr><td colspan="5" style="text-align:center;color:#64748b;padding:24px;">Chưa có nhân viên nào sử dụng phép năm trong năm ${data.year}.</td></tr>`}
          </tbody>
        </table>
      </div>
    `;

    const ctx = document.getElementById('chart-annual-bar');
    this.annualChartInstance = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9', 'T10', 'T11', 'T12'],
        datasets: [{
          label: 'Ngày phép năm đã sử dụng',
          data: data.monthlyAnnualDays,
          backgroundColor: '#2563eb',
          borderRadius: 6
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: { y: { beginAtZero: true, title: { display: true, text: 'Số ngày' } } },
        plugins: { legend: { display: false } }
      }
    });
  },

  openAnnualPdfPreview() {
    const data = this.getAnnualReportData();
    const now = this.getNowVNFull();
    const chartImg = this.annualChartInstance
      ? `<div class="pdf-avoid-break" style="margin:12px 0;">
           <div class="pdf-section-title">Biểu đồ ngày phép năm đã sử dụng theo tháng (Năm ${data.year})</div>
           <img src="${this.annualChartInstance.toBase64Image()}" class="pdf-chart-img" />
         </div>`
      : '';

    const html = `
      <div class="pdf-a4-sheet" id="pdf-export-target">
        <div class="pdf-header">
          <div>
            <div class="pdf-brand">MSEC ONE</div>
            <div style="font-size:11px;color:#64748b;">Hệ thống Quản trị Nội bộ</div>
          </div>
          <div style="text-align:right;font-size:11px;color:#475569;">
            <div><strong>Năm báo cáo:</strong> ${data.year}</div>
            <div><strong>Thời điểm tạo:</strong> ${now.dateTime}</div>
          </div>
        </div>

        <div class="pdf-title">BÁO CÁO TÌNH HÌNH SỬ DỤNG PHÉP NĂM ${data.year}</div>
        <div class="pdf-meta">Thời điểm tạo báo cáo: ${now.dateTime}</div>

        <div class="pdf-avoid-break">
          <div class="pdf-section-title">1. Tổng quan quỹ phép năm ${data.year}</div>
          <table class="pdf-table">
            <tbody>
              <tr>
                <td><strong>Tổng số lượng phép năm còn tồn (còn hiệu lực) của tất cả nhân viên</strong></td>
                <td style="text-align:right;width:130px;color:#1d4ed8;font-weight:800;">${data.totalRemainingAll} ngày</td>
              </tr>
              <tr>
                <td>Số lượng nhân viên đã sử dụng phép năm</td>
                <td style="text-align:right;font-weight:700;">${data.empQuotaRows.length} nhân viên</td>
              </tr>
            </tbody>
          </table>
        </div>

        ${chartImg}

        <div>
          <div class="pdf-section-title">2. Danh sách nhân viên đã sử dụng phép năm ${data.year}</div>
          <table class="pdf-table">
            <thead>
              <tr>
                <th style="width:75px;">Mã NV</th>
                <th>Họ tên nhân viên</th>
                <th style="text-align:center;">Còn hiệu lực</th>
                <th style="text-align:center;">Đã sử dụng</th>
                <th style="text-align:center;">Chưa sử dụng</th>
              </tr>
            </thead>
            <tbody>
              ${data.empQuotaRows.length ? data.empQuotaRows.map(r => `
                <tr>
                  <td><strong>${Utils.escapeHTML(r.maNV)}</strong></td>
                  <td>${Utils.escapeHTML(r.tenNV)}</td>
                  <td style="text-align:center;">${r.effective}</td>
                  <td style="text-align:center;"><strong>${r.used}</strong></td>
                  <td style="text-align:center;"><strong>${r.remaining}</strong></td>
                </tr>
              `).join('') : `<tr><td colspan="5" style="text-align:center;color:#64748b;">Không có dữ liệu</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;

    const fileName = `Bao Cao Tinh Hinh Su Dung Phep Nam - Nam ${data.year} - ${now.dateFile}.pdf`;
    this.showPdfPreviewModal(html, fileName);
  },

  /* ==================== MODAL PREVIEW & TẢI XUỐNG PDF A4 ==================== */
  showPdfPreviewModal(sheetHtml, fileName) {
    const stage = document.getElementById('pdf-preview-stage');
    stage.innerHTML = sheetHtml;
    document.getElementById('modal-pdf-title').textContent = `Xem trước PDF: ${fileName}`;
    document.getElementById('modal-pdf-preview').classList.remove('hidden');

    this.bindCloseButtons();

    const btnDownload = document.getElementById('btn-download-pdf-confirm');
    btnDownload.onclick = async () => {
      const target = document.getElementById('pdf-export-target');
      if (!target || typeof html2pdf === 'undefined') {
        return Utils.showToast('Thư viện xuất PDF chưa sẵn sàng.', 'error');
      }

      API.showLoading('Đang tạo file PDF khổ A4...', true);
      try {
        await html2pdf().set({
          margin: 0,
          filename: fileName,
          image: { type: 'jpeg', quality: 0.98 },
          html2canvas: { scale: 2, useCORS: true, logging: false },
          jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
          pagebreak: { mode: ['avoid-all', 'css', 'legacy'] }
        }).from(target).save();
        Utils.showToast('Xuất file PDF thành công!', 'success');
      } catch (err) {
        Utils.showToast('Lỗi khi xuất PDF: ' + err.message, 'error');
      } finally {
        API.hideLoading();
      }
    };
  },

  bindCloseButtons() {
    document.querySelectorAll('.close-modal').forEach(btn => {
      btn.onclick = () => {
        const targetId = btn.dataset.target;
        document.getElementById(targetId).classList.add('hidden');
      };
    });
  }
};