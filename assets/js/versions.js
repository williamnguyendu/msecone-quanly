const VersionsModule = {
  list: [],
  _cacheTime: 0,
  CACHE_TTL_MS: 60 * 1000,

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

  /**
   * Lấy ngày hiện tại theo múi giờ Việt Nam định dạng yyyy-MM-dd (cho input type="date")
   */
  getTodayISO_VN() {
    const parts = new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      day: '2-digit', month: '2-digit', year: 'numeric'
    }).formatToParts(new Date()).reduce((acc, p) => {
      acc[p.type] = p.value;
      return acc;
    }, {});
    return `${parts.year}-${parts.month}-${parts.day}`;
  },

  async render(forceRefresh = false) {
    const container = document.getElementById('main-content');
    container.innerHTML = `
      <div class="card-panel">
        <div class="panel-toolbar">
          <div class="search-box" style="max-width:420px;">
            <i class="fa-solid fa-magnifying-glass"></i>
            <input type="text" id="ver-search-input" placeholder="Tìm theo Mã phiên bản, Tên phiên bản, Nội dung cập nhật..." />
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button id="btn-refresh-ver" class="btn btn-outline">
              <i class="fa-solid fa-rotate"></i> Làm mới
            </button>
            <button id="btn-open-create-ver" class="btn btn-primary">
              <i class="fa-solid fa-plus"></i> Thêm phiên bản mới
            </button>
          </div>
        </div>

        <div class="table-responsive">
          <table class="data-table">
            <thead>
              <tr>
                <th style="width:120px;">Mã phiên bản</th>
                <th style="width:200px;">Tên phiên bản</th>
                <th>Nội dung cập nhật</th>
                <th style="width:140px;">Ngày cập nhật</th>
              </tr>
            </thead>
            <tbody id="ver-table-body">
              <tr><td colspan="4" style="text-align:center;color:#64748b;padding:28px;">Đang tải danh sách phiên bản...</td></tr>
            </tbody>
          </table>
        </div>

        <div id="ver-pagination" class="pagination-bar"></div>
      </div>
    `;

    document.getElementById('ver-search-input').addEventListener('input', () => {
      this.currentPage = 1;
      this.renderTable();
    });
    document.getElementById('btn-refresh-ver').addEventListener('click', () => this.loadData(true));
    document.getElementById('btn-open-create-ver').addEventListener('click', () => this.openFormModal(null));

    await this.loadData(forceRefresh);
  },

  async loadData(forceRefresh = false) {
    const isCacheValid = !forceRefresh && this._cacheTime > 0 && (Date.now() - this._cacheTime < this.CACHE_TTL_MS);
    if (isCacheValid) {
      this.renderTable();
      return;
    }

    const res = await API.call('getVersions');
    if (App.currentPage !== 'versions') return;

    if (res && res.success) {
      this.list = (res.data || []).sort((a, b) => {
        const cmp = (b.NgayCapNhatISO || '').localeCompare(a.NgayCapNhatISO || '');
        if (cmp !== 0) return cmp;
        return (b.MaThongTinPhienBan || '').localeCompare(a.MaThongTinPhienBan || '');
      });
      this._cacheTime = Date.now();
      this.renderTable();
    }
  },

  renderTable() {
    const tbody = document.getElementById('ver-table-body');
    const pagBar = document.getElementById('ver-pagination');
    if (!tbody || !pagBar) return;

    const kw = this.normalizeText(document.getElementById('ver-search-input')?.value || '');
    const filtered = this.list.filter(item => {
      if (!kw) return true;
      return (
        this.normalizeText(item.MaThongTinPhienBan).includes(kw) ||
        this.normalizeText(item.TenPhienBan).includes(kw) ||
        this.normalizeText(item.NoiDungCapNhat).includes(kw) ||
        this.normalizeText(item.NgayCapNhat).includes(kw)
      );
    });

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / this.PAGE_SIZE));
    if (this.currentPage > totalPages) this.currentPage = totalPages;

    const start = (this.currentPage - 1) * this.PAGE_SIZE;
    const pageRows = filtered.slice(start, start + this.PAGE_SIZE);

    if (!pageRows.length) {
      tbody.innerHTML = `<tr><td colspan="4" style="text-align:center;color:#64748b;padding:24px;">Không có thông tin phiên bản nào phù hợp.</td></tr>`;
    } else {
      tbody.innerHTML = pageRows.map(item => `
        <tr data-id="${Utils.escapeHTML(item.MaThongTinPhienBan)}">
          <td><span class="code-tag">${Utils.escapeHTML(item.MaThongTinPhienBan)}</span></td>
          <td><strong style="color:#0f172a;">${Utils.escapeHTML(item.TenPhienBan)}</strong></td>
          <td><div style="white-space:pre-line;color:#334155;font-size:13.5px;">${Utils.escapeHTML(item.NoiDungCapNhat)}</div></td>
          <td style="white-space:nowrap;"><strong>${Utils.escapeHTML(item.NgayCapNhat || '—')}</strong></td>
        </tr>
      `).join('');

      tbody.querySelectorAll('tr[data-id]').forEach(tr => {
        tr.addEventListener('click', () => {
          const item = this.list.find(x => x.MaThongTinPhienBan === tr.dataset.id);
          if (item) this.openFormModal(item);
        });
      });
    }

    pagBar.innerHTML = `
      <div>Trang <strong>${this.currentPage}</strong> / ${totalPages} (Hiển thị ${pageRows.length} / ${total} phiên bản)</div>
      <div class="pagination-controls">
        <button type="button" id="ver-pg-prev" class="btn btn-outline btn-xs" ${this.currentPage <= 1 ? 'disabled' : ''}>
          <i class="fa-solid fa-chevron-left"></i> Trước
        </button>
        <button type="button" id="ver-pg-next" class="btn btn-outline btn-xs" ${this.currentPage >= totalPages ? 'disabled' : ''}>
          Sau <i class="fa-solid fa-chevron-right"></i>
        </button>
      </div>
    `;

    document.getElementById('ver-pg-prev').addEventListener('click', () => {
      if (this.currentPage > 1) { this.currentPage--; this.renderTable(); }
    });
    document.getElementById('ver-pg-next').addEventListener('click', () => {
      if (this.currentPage < totalPages) { this.currentPage++; this.renderTable(); }
    });
  },

  /**
   * Mở modal Thêm mới (item = null) hoặc Chỉnh sửa / Xoá (item != null)
   */
  openFormModal(item = null) {
    const isEdit = Boolean(item);
    document.getElementById('modal-ver-title').textContent = isEdit
      ? `Chỉnh sửa phiên bản — ${item.MaThongTinPhienBan}`
      : 'Thêm mới thông tin phiên bản';

    const defaultDateISO = isEdit ? Utils.vnDateToISO(item.NgayCapNhat) : this.getTodayISO_VN();
    const body = document.getElementById('modal-ver-body');

    body.innerHTML = `
      <form id="form-version" class="modern-form">
        <div class="form-section">
          <div class="form-section-title"><i class="fa-solid fa-code-branch"></i> Thông tin phiên bản</div>
          <div class="form-grid-2">
            <div class="form-group">
              <label>Mã thông tin phiên bản</label>
              <input type="text" value="${isEdit ? Utils.escapeHTML(item.MaThongTinPhienBan) : 'Tự động sinh (PBxxxx)'}" disabled />
            </div>
            <div class="form-group">
              <label>Ngày cập nhật <span class="required">*</span></label>
              <input type="date" id="ver-ngay" value="${defaultDateISO}" required />
            </div>
            <div class="form-group" style="grid-column: 1 / -1;">
              <label>Tên phiên bản <span class="required">*</span></label>
              <input type="text" id="ver-ten" value="${isEdit ? Utils.escapeHTML(item.TenPhienBan) : ''}" placeholder="VD: v1.2.0" required />
            </div>
            <div class="form-group" style="grid-column: 1 / -1; margin-bottom:0;">
              <label>Nội dung cập nhật <span class="required">*</span></label>
              <textarea id="ver-noidung" rows="5" placeholder="Mô tả chi tiết các tính năng mới, cải tiến hoặc bản vá lỗi..." required>${isEdit ? Utils.escapeHTML(item.NoiDungCapNhat) : ''}</textarea>
            </div>
          </div>
        </div>

        <div class="modal-actions" style="justify-content: ${isEdit ? 'space-between' : 'flex-end'}; flex-wrap: wrap;">
          ${isEdit ? `
            <button type="button" id="btn-delete-ver" class="btn btn-soft-danger">
              <i class="fa-solid fa-trash-can"></i> Xoá phiên bản
            </button>
          ` : ''}
          <div style="display:flex;gap:10px;">
            <button type="button" class="btn btn-secondary close-modal" data-target="modal-version">Đóng</button>
            <button type="submit" class="btn btn-primary">
              <i class="fa-solid fa-floppy-disk"></i> ${isEdit ? 'Lưu thay đổi' : 'Tạo phiên bản'}
            </button>
          </div>
        </div>
      </form>
    `;

    this.bindCloseButtons();

    // Xoá phiên bản (có popup xác nhận)
    const btnDelete = document.getElementById('btn-delete-ver');
    if (btnDelete && isEdit) {
      btnDelete.addEventListener('click', async () => {
        const ok = await Utils.confirm({
          title: 'Xác nhận xoá phiên bản',
          message: `Bạn có chắc chắn muốn xoá thông tin phiên bản ${item.MaThongTinPhienBan} (${item.TenPhienBan})?`,
          confirmText: 'Xoá phiên bản',
          cancelText: 'Huỷ bỏ',
          type: 'danger'
        });
        if (!ok) return;

        const res = await API.call('deleteVersion', {
          MaThongTinPhienBan: item.MaThongTinPhienBan
        }, { overlay: true, loadingText: 'Đang xoá phiên bản...' });

        if (res && res.success) {
          Utils.showToast(res.message, 'success');
          document.getElementById('modal-version').classList.add('hidden');
          await this.loadData(true);
        } else if (res) {
          Utils.showToast(res.message, 'error');
        }
      });
    }

    // Lưu Tạo mới / Chỉnh sửa
    document.getElementById('form-version').addEventListener('submit', async (e) => {
      e.preventDefault();
      const tenPB = document.getElementById('ver-ten').value.trim();
      const noiDung = document.getElementById('ver-noidung').value.trim();
      const ngayISO = document.getElementById('ver-ngay').value;

      if (!tenPB) return Utils.showToast('Vui lòng nhập Tên phiên bản.', 'warning');
      if (!noiDung) return Utils.showToast('Vui lòng nhập Nội dung cập nhật.', 'warning');
      if (!ngayISO) return Utils.showToast('Vui lòng chọn Ngày cập nhật.', 'warning');

      const payload = {
        MaThongTinPhienBan: isEdit ? item.MaThongTinPhienBan : '',
        TenPhienBan: tenPB,
        NoiDungCapNhat: noiDung,
        NgayCapNhat: Utils.isoToVNDate(ngayISO)
      };

      const action = isEdit ? 'updateVersion' : 'createVersion';
      const res = await API.call(action, payload, {
        overlay: true,
        loadingText: isEdit ? 'Đang cập nhật phiên bản...' : 'Đang tạo phiên bản mới...'
      });

      if (res && res.success) {
        Utils.showToast(res.message, 'success');
        document.getElementById('modal-version').classList.add('hidden');
        this.currentPage = 1;
        await this.loadData(true);
      } else if (res) {
        Utils.showToast(res.message, 'error');
      }
    });

    document.getElementById('modal-version').classList.remove('hidden');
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