const FiscalYearsModule = {
  list: [],
  _cacheTime: 0,
  CACHE_TTL_MS: 60 * 1000,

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

  renderStatusBadge(status) {
    if (status === 'Đang sử dụng') return `<span class="badge badge-active">Đang sử dụng</span>`;
    return `<span class="badge badge-locked">Đang khoá</span>`;
  },

  async render(forceRefresh = false) {
    const container = document.getElementById('main-content');
    container.innerHTML = `
      <div class="card-panel">
        <div class="panel-toolbar">
          <div style="display:flex;gap:10px;flex-wrap:wrap;flex:1;">
            <div class="search-box">
              <i class="fa-solid fa-magnifying-glass"></i>
              <input type="text" id="fy-search-input" placeholder="Tìm theo Mã năm tài chính, Tên năm tài chính..." />
            </div>
            <select id="fy-status-filter" style="width:auto;min-width:170px;">
              <option value="">Tất cả trạng thái</option>
              <option value="Đang sử dụng">Đang sử dụng</option>
              <option value="Đang khoá">Đang khoá</option>
            </select>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button id="btn-refresh-fy" class="btn btn-outline">
              <i class="fa-solid fa-rotate"></i> Làm mới
            </button>
            <button id="btn-open-create-fy" class="btn btn-primary">
              <i class="fa-solid fa-plus"></i> Thêm năm tài chính
            </button>
          </div>
        </div>

        <div class="table-responsive">
          <table class="data-table">
            <thead>
              <tr>
                <th>Mã năm tài chính</th>
                <th>Tên năm tài chính</th>
                <th>Từ ngày</th>
                <th>Đến ngày</th>
                <th>Trạng thái sử dụng</th>
              </tr>
            </thead>
            <tbody id="fy-table-body">
              <tr><td colspan="5" style="text-align:center;color:#64748b;padding:28px;">Đang tải danh sách năm tài chính...</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    `;

    const applyFilter = () => {
      const kw = document.getElementById('fy-search-input')?.value || '';
      const st = document.getElementById('fy-status-filter')?.value || '';
      this.renderTableRows(kw, st);
    };

    document.getElementById('fy-search-input').addEventListener('input', applyFilter);
    document.getElementById('fy-status-filter').addEventListener('change', applyFilter);
    document.getElementById('btn-refresh-fy').addEventListener('click', () => this.loadData(true));
    document.getElementById('btn-open-create-fy').addEventListener('click', () => this.openFormModal(null));

    await this.loadData(forceRefresh);
  },

  async loadData(forceRefresh = false) {
    const isCacheValid = !forceRefresh && this._cacheTime > 0 && (Date.now() - this._cacheTime < this.CACHE_TTL_MS);
    if (isCacheValid) {
      this.renderTableRows(
        document.getElementById('fy-search-input')?.value || '',
        document.getElementById('fy-status-filter')?.value || ''
      );
      return;
    }

    const res = await API.call('getFiscalYears');
    if (App.currentPage !== 'fiscal-year') return;

    if (res && res.success) {
      this.list = res.data || [];
      this._cacheTime = Date.now();
      this.renderTableRows(
        document.getElementById('fy-search-input')?.value || '',
        document.getElementById('fy-status-filter')?.value || ''
      );
    }
  },

  renderTableRows(keyword = '', statusFilter = '') {
    const tbody = document.getElementById('fy-table-body');
    if (!tbody) return;

    const q = this.normalizeText(keyword);
    const filtered = this.list.filter(item => {
      const matchText = !q ||
        this.normalizeText(item.MaNamTaiChinh).includes(q) ||
        this.normalizeText(item.TenNamTaiChinh).includes(q);
      const matchStatus = !statusFilter || item.TrangThaiSuDung === statusFilter;
      return matchText && matchStatus;
    });

    if (!filtered.length) {
      tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;color:#64748b;padding:24px;">Không có năm tài chính nào phù hợp.</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered.map(item => `
      <tr data-id="${Utils.escapeHTML(item.MaNamTaiChinh)}">
        <td><span class="code-tag">${Utils.escapeHTML(item.MaNamTaiChinh)}</span></td>
        <td><strong style="color:#0f172a;">${Utils.escapeHTML(item.TenNamTaiChinh)}</strong></td>
        <td>${Utils.escapeHTML(item.TuNgay || '—')}</td>
        <td>${Utils.escapeHTML(item.DenNgay || '—')}</td>
        <td>${this.renderStatusBadge(item.TrangThaiSuDung)}</td>
      </tr>
    `).join('');

    tbody.querySelectorAll('tr[data-id]').forEach(tr => {
      tr.addEventListener('click', () => {
        const item = this.list.find(x => x.MaNamTaiChinh === tr.dataset.id);
        if (item) this.openFormModal(item);
      });
    });
  },

  /**
   * Mở modal Thêm mới (item = null) hoặc Chi tiết & Chỉnh sửa (item != null)
   */
  openFormModal(item = null) {
    const isEdit = Boolean(item);
    document.getElementById('modal-fy-title').textContent = isEdit
      ? `Chi tiết Năm tài chính — ${item.MaNamTaiChinh}`
      : 'Thêm mới Năm tài chính';

    const isActive = isEdit ? item.TrangThaiSuDung === 'Đang sử dụng' : true;
    const tuISO = isEdit ? Utils.vnDateToISO(item.TuNgay) : '';
    const denISO = isEdit ? Utils.vnDateToISO(item.DenNgay) : '';
    const body = document.getElementById('modal-fy-body');

    body.innerHTML = `
      <form id="form-fiscal-year" class="modern-form">
        <div class="form-section">
          <div class="form-section-title"><i class="fa-solid fa-calendar-days"></i> Thông tin Năm tài chính</div>
          <div class="form-grid-2">
            <div class="form-group">
              <label>Mã năm tài chính</label>
              <input type="text" value="${isEdit ? Utils.escapeHTML(item.MaNamTaiChinh) : 'Tự động sinh (NTCxxx)'}" disabled />
            </div>
            <div class="form-group">
              <label>Tên năm tài chính <span class="required">*</span></label>
              <input type="text" id="fy-ten" value="${isEdit ? Utils.escapeHTML(item.TenNamTaiChinh) : ''}" placeholder="VD: Năm tài chính 2026" required />
            </div>
            <div class="form-group">
              <label>Từ ngày</label>
              <input type="date" id="fy-tungay" value="${tuISO}" />
            </div>
            <div class="form-group">
              <label>Đến ngày</label>
              <input type="date" id="fy-denngay" value="${denISO}" ${tuISO ? `min="${tuISO}"` : ''} />
              <div class="field-hint"><i class="fa-solid fa-circle-info"></i> Tự động gợi ý ngày cuối cùng của năm theo Từ ngày (không được trước Từ ngày).</div>
            </div>
          </div>

          <div class="form-group" style="margin-bottom:0;margin-top:6px;">
            <label>Trạng thái sử dụng</label>
            <div class="toggle-switch-row">
              <div>
                <strong id="fy-status-label" style="color:${isActive ? '#15803d' : '#b91c1c'};">
                  ${isActive ? 'Đang sử dụng' : 'Đang khoá'}
                </strong>
                <div style="font-size:12px;color:#64748b;">Bật để mở năm tài chính cho các yêu cầu thanh toán; tắt để khoá.</div>
              </div>
              <label class="switch">
                <input type="checkbox" id="fy-trangthai" ${isActive ? 'checked' : ''} />
                <span class="switch-slider"></span>
              </label>
            </div>
          </div>
        </div>

        <div class="modal-actions" style="justify-content: ${isEdit ? 'space-between' : 'flex-end'}; flex-wrap: wrap;">
          ${isEdit ? `
            <button type="button" id="btn-delete-fy" class="btn btn-soft-danger">
              <i class="fa-solid fa-trash-can"></i> Xoá năm tài chính
            </button>
          ` : ''}
          <div style="display:flex;gap:10px;">
            <button type="button" class="btn btn-secondary close-modal" data-target="modal-fiscal-year">Đóng</button>
            <button type="submit" class="btn btn-primary">
              <i class="fa-solid fa-floppy-disk"></i> ${isEdit ? 'Lưu thay đổi' : 'Tạo năm tài chính'}
            </button>
          </div>
        </div>
      </form>
    `;

    this.bindCloseButtons();

    const tuInput = document.getElementById('fy-tungay');
    const denInput = document.getElementById('fy-denngay');
    const statusToggle = document.getElementById('fy-trangthai');
    const statusLabel = document.getElementById('fy-status-label');

    // Khi chọn Từ ngày -> tự động điền Đến ngày là ngày cuối cùng của năm đó (31/12/YYYY) & đặt min
    tuInput.addEventListener('change', () => {
      const val = tuInput.value;
      if (val) {
        const year = val.slice(0, 4);
        denInput.min = val;
        denInput.value = `${year}-12-31`;
      } else {
        denInput.removeAttribute('min');
      }
    });

    // Cập nhật nhãn khi bật/tắt trạng thái
    statusToggle.addEventListener('change', () => {
      statusLabel.textContent = statusToggle.checked ? 'Đang sử dụng' : 'Đang khoá';
      statusLabel.style.color = statusToggle.checked ? '#15803d' : '#b91c1c';
    });

    // Xoá năm tài chính (yêu cầu nhập mật khẩu tài khoản hiện tại)
    const btnDelete = document.getElementById('btn-delete-fy');
    if (btnDelete && isEdit) {
      btnDelete.addEventListener('click', async () => {
        const password = await Utils.confirmPassword({
          title: 'Xác nhận xoá Năm tài chính',
          message: `Bạn có chắc chắn muốn xoá ${item.MaNamTaiChinh} (${item.TenNamTaiChinh})? Vui lòng nhập mật khẩu tài khoản đang đăng nhập để xác nhận:`,
          confirmText: 'Xoá năm tài chính',
          cancelText: 'Huỷ bỏ'
        });
        if (!password) return;

        const res = await API.call('deleteFiscalYear', {
          MaNamTaiChinh: item.MaNamTaiChinh,
          password: password
        }, { overlay: true, loadingText: 'Đang xác thực mật khẩu và kiểm tra ràng buộc...' });

        if (res && res.success) {
          Utils.showToast(res.message, 'success');
          document.getElementById('modal-fiscal-year').classList.add('hidden');
          await this.loadData(true);
        } else if (res) {
          Utils.showToast(res.message, 'warning');
        }
      });
    }

    // Lưu Tạo mới / Chỉnh sửa
    document.getElementById('form-fiscal-year').addEventListener('submit', async (e) => {
      e.preventDefault();
      const tenNTC = document.getElementById('fy-ten').value.trim();
      const tuVal = tuInput.value;
      const denVal = denInput.value;

      if (!tenNTC) {
        return Utils.showToast('Vui lòng nhập Tên năm tài chính.', 'warning');
      }
      if (tuVal && denVal && denVal < tuVal) {
        return Utils.showToast('Đến ngày không được trước Từ ngày.', 'warning');
      }

      const payload = {
        MaNamTaiChinh: isEdit ? item.MaNamTaiChinh : '',
        TenNamTaiChinh: tenNTC,
        TuNgay: Utils.isoToVNDate(tuVal),
        DenNgay: Utils.isoToVNDate(denVal),
        TrangThaiSuDung: statusToggle.checked ? 'Đang sử dụng' : 'Đang khoá'
      };

      const action = isEdit ? 'updateFiscalYear' : 'createFiscalYear';
      const res = await API.call(action, payload, {
        overlay: true,
        loadingText: isEdit ? 'Đang cập nhật năm tài chính...' : 'Đang tạo năm tài chính...'
      });

      if (res && res.success) {
        Utils.showToast(res.message, 'success');
        document.getElementById('modal-fiscal-year').classList.add('hidden');
        await this.loadData(true);
      } else if (res) {
        Utils.showToast(res.message, 'error');
      }
    });

    document.getElementById('modal-fiscal-year').classList.remove('hidden');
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