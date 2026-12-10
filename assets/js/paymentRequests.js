const PaymentRequestsModule = {
  list: [],
  _cacheTime: 0,
  CACHE_TTL_MS: 60 * 1000,

  selectedYear: new Date().getFullYear(),
  currentPage: 1,
  PAGE_SIZE: 20,

  clearCache() {
    this.list = [];
    this._cacheTime = 0;
  },

  normalizeText(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase()
      .trim();
  },

  formatVND(amount) {
    return new Intl.NumberFormat('vi-VN').format(Number(amount) || 0) + ' đ';
  },

  renderStatusBadge(status) {
    const s = String(status || '').trim();
    if (s === 'Đã thanh toán' || s === 'Đã duyệt') {
      return `<span class="badge badge-active">${Utils.escapeHTML(s)}</span>`;
    }
    if (s === 'Chờ xem xét' || s === 'Yêu cầu điều chỉnh') {
      return `<span class="badge badge-signing">${Utils.escapeHTML(s)}</span>`;
    }
    if (s === 'Đang xử lý') {
      return `<span class="badge badge-draft">${Utils.escapeHTML(s)}</span>`;
    }
    if (s === 'Từ chối' || s === 'Không hợp lệ') {
      return `<span class="badge badge-locked">${Utils.escapeHTML(s)}</span>`;
    }
    return `<span class="badge badge-inactive">${Utils.escapeHTML(s || '—')}</span>`;
  },

  getAvailableYears() {
    const curY = new Date().getFullYear();
    const set = new Set([curY]);
    this.list.forEach(item => {
      if (item.NgayYeuCauISO) {
        const y = Number(item.NgayYeuCauISO.slice(0, 4));
        if (y) set.add(y);
      }
    });
    return Array.from(set).sort((a, b) => b - a);
  },

  getAvailableStatuses() {
    const base = [
      'Chờ xem xét', 'Yêu cầu điều chỉnh', 'Đang xử lý',
      'Đã duyệt', 'Đã thanh toán', 'Từ chối', 'Đã huỷ', 'Không hợp lệ'
    ];
    const set = new Set(base);
    this.list.forEach(item => {
      if (item.TrangThaiYeuCau) set.add(item.TrangThaiYeuCau);
    });
    return Array.from(set);
  },

  async render(forceRefresh = false) {
    const container = document.getElementById('main-content');
    container.innerHTML = `
      <div class="card-panel">
        <div class="panel-toolbar">
          <div style="display:flex;gap:10px;flex-wrap:wrap;flex:1;">
            <div class="search-box" style="max-width:420px;">
              <i class="fa-solid fa-magnifying-glass"></i>
              <input type="text" id="pr-search-input" placeholder="Tìm theo Mã YC, Nhân viên, Số tiền, Nội dung..." />
            </div>
            <select id="pr-year-filter" style="width:auto;min-width:120px;">
              <option value="${this.selectedYear}">Năm ${this.selectedYear}</option>
            </select>
            <select id="pr-status-filter" style="width:auto;min-width:175px;">
              <option value="">Tất cả trạng thái</option>
            </select>
          </div>
          <button id="btn-refresh-pr" class="btn btn-outline">
            <i class="fa-solid fa-rotate"></i> Làm mới
          </button>
        </div>

        <div class="table-responsive">
          <table class="data-table">
            <thead>
              <tr>
                <th>Mã YC</th>
                <th>Ngày yêu cầu</th>
                <th>Nhân viên yêu cầu</th>
                <th style="text-align:right;">Số tiền</th>
                <th>Nội dung yêu cầu</th>
                <th>Tài khoản ngân hàng</th>
                <th>Nhóm & Chi phí chi tiết</th>
                <th>Năm tài chính</th>
                <th>Trạng thái</th>
              </tr>
            </thead>
            <tbody id="pr-table-body">
              <tr><td colspan="9" style="text-align:center;color:#64748b;padding:28px;">Đang tải danh sách yêu cầu thanh toán...</td></tr>
            </tbody>
          </table>
        </div>

        <div id="pr-pagination" class="pagination-bar"></div>
      </div>
    `;

    document.getElementById('pr-search-input').addEventListener('input', () => {
      this.currentPage = 1;
      this.renderTable();
    });
    document.getElementById('pr-year-filter').addEventListener('change', (e) => {
      this.selectedYear = Number(e.target.value);
      this.currentPage = 1;
      this.renderTable();
    });
    document.getElementById('pr-status-filter').addEventListener('change', () => {
      this.currentPage = 1;
      this.renderTable();
    });
    document.getElementById('btn-refresh-pr').addEventListener('click', () => this.loadData(true));

    await this.loadData(forceRefresh);
  },

  populateFilters() {
    const yearSelect = document.getElementById('pr-year-filter');
    const statusSelect = document.getElementById('pr-status-filter');
    if (!yearSelect || !statusSelect) return;

    const years = this.getAvailableYears();
    yearSelect.innerHTML = years.map(y =>
      `<option value="${y}" ${y === this.selectedYear ? 'selected' : ''}>Năm ${y}</option>`
    ).join('');

    const curStatus = statusSelect.value;
    const statuses = this.getAvailableStatuses();
    statusSelect.innerHTML = `<option value="">Tất cả trạng thái</option>` +
      statuses.map(st => `<option value="${Utils.escapeHTML(st)}" ${st === curStatus ? 'selected' : ''}>${Utils.escapeHTML(st)}</option>`).join('');
  },

  async loadData(forceRefresh = false) {
    const isCacheValid = !forceRefresh && this._cacheTime > 0 && (Date.now() - this._cacheTime < this.CACHE_TTL_MS);
    if (isCacheValid) {
      this.populateFilters();
      this.renderTable();
      return;
    }

    const res = await API.call('getPaymentRequests');
    if (App.currentPage !== 'expense-approval') return;

    if (res && res.success) {
      this.list = res.data || [];
      this._cacheTime = Date.now();
      this.populateFilters();
      this.renderTable();
    }
  },

  renderTable() {
    const tbody = document.getElementById('pr-table-body');
    const pagBar = document.getElementById('pr-pagination');
    if (!tbody || !pagBar) return;

    const kw = this.normalizeText(document.getElementById('pr-search-input')?.value || '');
    const statusFilter = document.getElementById('pr-status-filter')?.value || '';

    const filtered = this.list.filter(item => {
      // Lọc theo năm của NgayYeuCau
      const itemYear = item.NgayYeuCauISO ? Number(item.NgayYeuCauISO.slice(0, 4)) : 0;
      if (itemYear !== this.selectedYear) return false;

      // Lọc theo trạng thái
      if (statusFilter && item.TrangThaiYeuCau !== statusFilter) return false;

      // Tìm kiếm theo MaYeuCauThanhToan, MaNhanVienYeuCau (và tên), SoTienYeuCau, NoiDungYeuCau
      if (kw) {
        const match =
          this.normalizeText(item.MaYeuCauThanhToan).includes(kw) ||
          this.normalizeText(item.MaNhanVienYeuCau).includes(kw) ||
          this.normalizeText(item.TenNhanVienYeuCau).includes(kw) ||
          String(item.SoTienYeuCau).includes(kw) ||
          this.normalizeText(item.NoiDungYeuCau).includes(kw);
        if (!match) return false;
      }

      return true;
    });

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / this.PAGE_SIZE));
    if (this.currentPage > totalPages) this.currentPage = totalPages;

    const start = (this.currentPage - 1) * this.PAGE_SIZE;
    const pageRows = filtered.slice(start, start + this.PAGE_SIZE);

    if (!pageRows.length) {
      tbody.innerHTML = `<tr><td colspan="9" style="text-align:center;color:#64748b;padding:24px;">Không có yêu cầu thanh toán nào phù hợp trong năm ${this.selectedYear}.</td></tr>`;
    } else {
      tbody.innerHTML = pageRows.map(item => `
        <tr data-id="${Utils.escapeHTML(item.MaYeuCauThanhToan)}">
          <td><span class="code-tag">${Utils.escapeHTML(item.MaYeuCauThanhToan)}</span></td>
          <td style="white-space:nowrap;">${Utils.escapeHTML(item.NgayYeuCau || '—')}</td>
          <td>
            <div style="font-weight:600;color:#0f172a;">${Utils.escapeHTML(item.TenNhanVienYeuCau)}</div>
            <div style="font-size:11.5px;color:#64748b;">${Utils.escapeHTML(item.MaNhanVienYeuCau)}</div>
          </td>
          <td style="text-align:right;white-space:nowrap;">
            <strong style="color:#1d4ed8;">${this.formatVND(item.SoTienYeuCau)}</strong>
          </td>
          <td><div class="desc-clamp" title="${Utils.escapeHTML(item.NoiDungYeuCau)}">${Utils.escapeHTML(item.NoiDungYeuCau || '—')}</div></td>
          <td>
            <div style="font-weight:600;color:#0f172a;font-size:12.5px;">${Utils.escapeHTML(item.NganHang || '—')}</div>
            <div style="font-size:12px;color:#334155;">${Utils.escapeHTML(item.SoTaiKhoan || '')}</div>
            <div style="font-size:11.5px;color:#64748b;">${Utils.escapeHTML(item.ChuTaiKhoan || '')}</div>
          </td>
          <td>
            <div style="font-size:11.5px;color:#64748b;">${Utils.escapeHTML(item.TenNhomChiPhi || '—')}</div>
            <div style="font-weight:600;color:#0f172a;font-size:12.5px;">${Utils.escapeHTML(item.TenNhomChiPhiChiTiet || '—')}</div>
          </td>
          <td style="white-space:nowrap;">${Utils.escapeHTML(item.TenNamTaiChinh || '—')}</td>
          <td>${this.renderStatusBadge(item.TrangThaiYeuCau)}</td>
        </tr>
      `).join('');

      tbody.querySelectorAll('tr[data-id]').forEach(tr => {
        tr.addEventListener('click', () => {
          const item = this.list.find(x => x.MaYeuCauThanhToan === tr.dataset.id);
          if (item) this.openDetailModal(item);
        });
      });
    }

    pagBar.innerHTML = `
      <div>Trang <strong>${this.currentPage}</strong> / ${totalPages} (Hiển thị ${pageRows.length} / ${total} yêu cầu)</div>
      <div class="pagination-controls">
        <button type="button" id="pr-pg-prev" class="btn btn-outline btn-xs" ${this.currentPage <= 1 ? 'disabled' : ''}>
          <i class="fa-solid fa-chevron-left"></i> Trước
        </button>
        <button type="button" id="pr-pg-next" class="btn btn-outline btn-xs" ${this.currentPage >= totalPages ? 'disabled' : ''}>
          Sau <i class="fa-solid fa-chevron-right"></i>
        </button>
      </div>
    `;

    document.getElementById('pr-pg-prev').addEventListener('click', () => {
      if (this.currentPage > 1) { this.currentPage--; this.renderTable(); }
    });
    document.getElementById('pr-pg-next').addEventListener('click', () => {
      if (this.currentPage < totalPages) { this.currentPage++; this.renderTable(); }
    });
  },

  /**
   * Modal xem chi tiết Yêu cầu thanh toán (Chỉ xem — không chỉnh sửa, không xoá)
   */
  openDetailModal(item) {
    document.getElementById('modal-pr-title').textContent = `Chi tiết Yêu cầu thanh toán — ${item.MaYeuCauThanhToan}`;
    const body = document.getElementById('modal-pr-body');

    const files = [item.FileDinhKem1, item.FileDinhKem2, item.FileDinhKem3].filter(Boolean);
    const filesHtml = files.length
      ? files.map((url, idx) => `
          <a href="${Utils.escapeHTML(url)}" target="_blank" rel="noopener" class="btn btn-soft-primary btn-xs" style="text-decoration:none;">
            <i class="fa-solid fa-paperclip"></i> File đính kèm ${idx + 1}
          </a>
        `).join('')
      : `<span style="color:#64748b;font-size:13px;">Không có file đính kèm</span>`;

    body.innerHTML = `
      <div class="status-bar-box">
        <div>
          <span style="font-size:12px;color:#64748b;display:block;">Trạng thái yêu cầu</span>
          ${this.renderStatusBadge(item.TrangThaiYeuCau)}
        </div>
        <div style="text-align:right;">
          <span style="font-size:12px;color:#64748b;display:block;">Số tiền yêu cầu</span>
          <strong style="font-size:19px;color:#1d4ed8;">${this.formatVND(item.SoTienYeuCau)}</strong>
        </div>
      </div>

      <div class="modern-form">
        <div class="form-section">
          <div class="form-section-title"><i class="fa-solid fa-file-invoice-dollar"></i> Thông tin chung (Chỉ xem)</div>
          <div class="form-grid-2">
            <div class="form-group">
              <label>Mã yêu cầu thanh toán</label>
              <input type="text" value="${Utils.escapeHTML(item.MaYeuCauThanhToan)}" disabled />
            </div>
            <div class="form-group">
              <label>Nhân viên yêu cầu</label>
              <input type="text" value="${Utils.escapeHTML(item.TenNhanVienYeuCau + ' (' + item.MaNhanVienYeuCau + ')')}" disabled />
            </div>
            <div class="form-group">
              <label>Ngày yêu cầu</label>
              <input type="text" value="${Utils.escapeHTML(item.NgayYeuCau || '—')}" disabled />
            </div>
            <div class="form-group">
              <label>Ngày thanh toán</label>
              <input type="text" value="${Utils.escapeHTML(item.NgayThanhToan || 'Chưa thanh toán')}" disabled />
            </div>
            <div class="form-group">
              <label>Nhóm chi phí</label>
              <input type="text" value="${Utils.escapeHTML(item.TenNhomChiPhi || '—')}" disabled />
            </div>
            <div class="form-group">
              <label>Chi phí chi tiết</label>
              <input type="text" value="${Utils.escapeHTML(item.TenNhomChiPhiChiTiet || '—')}" disabled />
            </div>
            <div class="form-group" style="grid-column: 1 / -1;">
              <label>Năm tài chính</label>
              <input type="text" value="${Utils.escapeHTML(item.TenNamTaiChinh || '—')}" disabled />
            </div>
            <div class="form-group" style="grid-column: 1 / -1; margin-bottom:0;">
              <label>Nội dung yêu cầu</label>
              <textarea disabled>${Utils.escapeHTML(item.NoiDungYeuCau || '—')}</textarea>
            </div>
          </div>
        </div>

        <div class="form-section">
          <div class="form-section-title"><i class="fa-solid fa-building-columns"></i> Tài khoản ngân hàng nhận thanh toán</div>
          <div class="form-grid-2">
            <div class="form-group" style="grid-column: 1 / -1;">
              <label>Ngân hàng</label>
              <input type="text" value="${Utils.escapeHTML(item.NganHang || '—')}" disabled />
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label>Số tài khoản</label>
              <input type="text" value="${Utils.escapeHTML(item.SoTaiKhoan || '—')}" disabled />
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label>Chủ tài khoản</label>
              <input type="text" value="${Utils.escapeHTML(item.ChuTaiKhoan || '—')}" disabled />
            </div>
          </div>
        </div>

        <div class="form-section">
          <div class="form-section-title"><i class="fa-solid fa-paperclip"></i> Chứng từ đính kèm</div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;">
            ${filesHtml}
          </div>
        </div>

        <div class="modal-actions">
          <button type="button" class="btn btn-secondary close-modal" data-target="modal-payment-detail">Đóng</button>
        </div>
      </div>
    `;

    this.bindCloseButtons();
    document.getElementById('modal-payment-detail').classList.remove('hidden');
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