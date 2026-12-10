const ContractsModule = {
  contractsList: [],
  employeesList: [],
  expandedEmployees: new Set(),
  _cacheTime: 0,
  CACHE_TTL_MS: 60 * 1000,

  pendingScanBase64: '',
  pendingScanFileName: '',
  removeScanFlag: false,

  CONTRACT_TYPES: [
    'Hợp đồng xác định thời hạn 1 năm lần thứ 1',
    'Hợp đồng xác định thời hạn 1 năm lần thứ 2',
    'Hợp đồng không xác định thời hạn',
    'Phụ lục hợp đồng',
    'Biên bản thanh lý hợp đồng',
    'Đơn xin nghỉ việc',
    'Khác'
  ],

  CONTRACT_STATUSES: [
    'Đang soạn thảo',
    'Đang thực hiện ký',
    'Đã ký'
  ],

  clearCache() {
    this.contractsList = [];
    this.employeesList = [];
    this.expandedEmployees.clear();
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

  extractDriveFileId(url) {
    if (!url) return null;
    const m1 = String(url).match(/\/d\/([a-zA-Z0-9_-]+)/);
    if (m1) return m1[1];
    const m2 = String(url).match(/[?&]id=([a-zA-Z0-9_-]+)/);
    return m2 ? m2[1] : null;
  },

  renderStatusBadge(status) {
    if (status === 'Đã ký') return `<span class="badge badge-signed">Đã ký</span>`;
    if (status === 'Đang thực hiện ký') return `<span class="badge badge-signing">Đang thực hiện ký</span>`;
    return `<span class="badge badge-draft">${Utils.escapeHTML(status || 'Đang soạn thảo')}</span>`;
  },

  async render(forceRefresh = false) {
    const container = document.getElementById('main-content');
    container.innerHTML = `
      <div class="card-panel">
        <div class="panel-toolbar">
          <div style="display:flex;gap:10px;flex-wrap:wrap;flex:1;">
            <div class="search-box">
              <i class="fa-solid fa-magnifying-glass"></i>
              <input type="text" id="contract-search-input" placeholder="Tìm theo Tên nhân viên, Mã NV, Mã số HĐ, Loại HĐ..." />
            </div>
            <select id="contract-status-filter" style="width:auto;min-width:175px;">
              <option value="">Tất cả trạng thái</option>
              ${this.CONTRACT_STATUSES.map(st => `<option value="${st}">${st}</option>`).join('')}
            </select>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button id="btn-refresh-contracts" class="btn btn-outline">
              <i class="fa-solid fa-rotate"></i> Làm mới
            </button>
            <button id="btn-open-create-contract" class="btn btn-primary">
              <i class="fa-solid fa-file-circle-plus"></i> Tạo hợp đồng mới
            </button>
          </div>
        </div>

        <div id="contracts-grouped-container" class="contracts-grouped-container">
          <div class="empty-state-box">
            <i class="fa-solid fa-circle-notch fa-spin" style="font-size:22px;color:#2563eb;margin-bottom:10px;display:block;"></i>
            Đang tải danh sách hợp đồng...
          </div>
        </div>
      </div>
    `;

    const applyFilter = () => {
      const kw = document.getElementById('contract-search-input')?.value || '';
      const st = document.getElementById('contract-status-filter')?.value || '';
      this.renderGroupedList(kw, st);
    };

    document.getElementById('contract-search-input').addEventListener('input', applyFilter);
    document.getElementById('contract-status-filter').addEventListener('change', applyFilter);
    document.getElementById('btn-refresh-contracts').addEventListener('click', () => this.loadContracts(true));
    document.getElementById('btn-open-create-contract').addEventListener('click', () => this.openCreateModal());

    await this.loadContracts(forceRefresh);
  },

  async loadContracts(forceRefresh = false) {
    const isCacheValid = !forceRefresh && this.contractsList.length > 0 && (Date.now() - this._cacheTime < this.CACHE_TTL_MS);
    if (isCacheValid) {
      this.renderGroupedList(
        document.getElementById('contract-search-input')?.value || '',
        document.getElementById('contract-status-filter')?.value || ''
      );
      return;
    }

    const res = await API.call('getContracts');
    if (App.currentPage !== 'contracts') return;

    if (res && res.success) {
      this.contractsList = res.data.contracts || [];
      this.employeesList = res.data.employees || [];
      this._cacheTime = Date.now();
      this.renderGroupedList(
        document.getElementById('contract-search-input')?.value || '',
        document.getElementById('contract-status-filter')?.value || ''
      );
    }
  },

  /**
   * Hiển thị danh sách hợp đồng được nhóm theo từng Nhân viên ký (click để sổ ra)
   */
  renderGroupedList(keyword = '', statusFilter = '') {
    const wrap = document.getElementById('contracts-grouped-container');
    if (!wrap) return;

    const q = this.normalizeText(keyword);
    const filtered = this.contractsList.filter(c => {
      const matchText = !q ||
        this.normalizeText(c.MaSoHopDong).includes(q) ||
        this.normalizeText(c.TenNhanVienKy).includes(q) ||
        this.normalizeText(c.MaNhanVienKy).includes(q) ||
        this.normalizeText(c.LoaiHopDong).includes(q);
      const matchStatus = !statusFilter || c.TrangThai === statusFilter;
      return matchText && matchStatus;
    });

    if (!filtered.length) {
      wrap.innerHTML = `<div class="empty-state-box">Không có hợp đồng nào phù hợp với điều kiện tìm kiếm.</div>`;
      return;
    }

    // Nhóm hợp đồng theo MaNhanVienKy
    const groupsMap = new Map();
    filtered.forEach(c => {
      const key = c.MaNhanVienKy || 'UNKNOWN';
      if (!groupsMap.has(key)) {
        groupsMap.set(key, {
          maNV: c.MaNhanVienKy,
          tenNV: c.TenNhanVienKy || c.MaNhanVienKy,
          items: []
        });
      }
      groupsMap.get(key).items.push(c);
    });

    const isSearching = Boolean(q || statusFilter);

    wrap.innerHTML = Array.from(groupsMap.values()).map(group => {
      const isOpen = isSearching || this.expandedEmployees.has(group.maNV);
      const initial = (group.tenNV || 'N').charAt(0).toUpperCase();
      const pendingCount = group.items.filter(x => x.TrangThai !== 'Đã ký').length;

      return `
        <div class="emp-group-card ${isOpen ? 'expanded' : ''}" data-emp-id="${Utils.escapeHTML(group.maNV)}">
          <div class="emp-group-header" role="button" tabindex="0">
            <div class="emp-group-left">
              <div class="emp-group-avatar">${initial}</div>
              <div>
                <div class="emp-group-name">${Utils.escapeHTML(group.tenNV)}</div>
                <div class="emp-group-code">${Utils.escapeHTML(group.maNV)}</div>
              </div>
            </div>
            <div class="emp-group-right">
              ${pendingCount > 0 ? `<span class="badge badge-signing">${pendingCount} cần xử lý</span>` : ''}
              <span class="emp-count-pill">${group.items.length} hợp đồng</span>
              <i class="fa-solid fa-chevron-down emp-chevron"></i>
            </div>
          </div>

          <div class="emp-group-body">
            <div class="table-responsive">
              <table class="data-table sub-table">
                <thead>
                  <tr>
                    <th>Mã số HĐ</th>
                    <th>Loại hợp đồng</th>
                    <th>Thời hạn từ</th>
                    <th>Thời hạn đến</th>
                    <th>Dự kiến gia hạn</th>
                    <th>Ngày ký</th>
                    <th>Trạng thái</th>
                  </tr>
                </thead>
                <tbody>
                  ${group.items.map(c => `
                    <tr data-contract-id="${Utils.escapeHTML(c.MaHopDongLaoDong)}">
                      <td><strong>${Utils.escapeHTML(c.MaSoHopDong)}</strong></td>
                      <td>${Utils.escapeHTML(c.LoaiHopDong)}</td>
                      <td>${Utils.escapeHTML(c.ThoiHanTu || '—')}</td>
                      <td>${Utils.escapeHTML(c.ThoiHanDen || '—')}</td>
                      <td>${Utils.escapeHTML(c.NgayDuKienKyGiaHan || '—')}</td>
                      <td>${Utils.escapeHTML(c.NgayKy || '—')}</td>
                      <td>${this.renderStatusBadge(c.TrangThai)}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      `;
    }).join('');

    // Sự kiện click đóng/mở nhóm nhân viên
    wrap.querySelectorAll('.emp-group-header').forEach(header => {
      header.addEventListener('click', () => {
        const card = header.closest('.emp-group-card');
        const empId = card.dataset.empId;
        const willOpen = !card.classList.contains('expanded');
        card.classList.toggle('expanded', willOpen);
        if (willOpen) this.expandedEmployees.add(empId);
        else this.expandedEmployees.delete(empId);
      });
    });

    // Sự kiện click xem chi tiết hợp đồng
    wrap.querySelectorAll('tr[data-contract-id]').forEach(tr => {
      tr.addEventListener('click', (e) => {
        e.stopPropagation();
        const item = this.contractsList.find(x => x.MaHopDongLaoDong === tr.dataset.contractId);
        if (item) this.openEditModal(item);
      });
    });
  },

  /**
   * Khởi tạo Combobox gõ tìm kiếm & gợi ý (Searchable Dropdown)
   */
  initSearchableCombo({ wrapperId, hiddenInputId, items, initialValue = '', placeholder = 'Gõ để tìm kiếm...' }) {
    const wrapper = document.getElementById(wrapperId);
    if (!wrapper) return;

    const selectedItem = items.find(i => i.value === initialValue);
    wrapper.innerHTML = `
      <input type="text" class="combo-input" value="${selectedItem ? Utils.escapeHTML(selectedItem.label) : ''}" placeholder="${Utils.escapeHTML(placeholder)}" autocomplete="off" />
      <input type="hidden" id="${hiddenInputId}" value="${selectedItem ? Utils.escapeHTML(selectedItem.value) : ''}" />
      <i class="fa-solid fa-chevron-down combo-chevron"></i>
      <div class="combo-dropdown hidden"></div>
    `;

    const textInput = wrapper.querySelector('.combo-input');
    const hiddenInput = wrapper.querySelector(`#${hiddenInputId}`);
    const dropdown = wrapper.querySelector('.combo-dropdown');

    const renderOptions = (query = '') => {
      const q = this.normalizeText(query);
      const matched = items.filter(it =>
        !q || this.normalizeText(it.label).includes(q) || this.normalizeText(it.sub || '').includes(q)
      );

      if (!matched.length) {
        dropdown.innerHTML = `<div class="combo-empty">Không tìm thấy kết quả phù hợp</div>`;
      } else {
        dropdown.innerHTML = matched.map(it => `
          <div class="combo-option ${it.value === hiddenInput.value ? 'selected' : ''}" data-value="${Utils.escapeHTML(it.value)}" data-label="${Utils.escapeHTML(it.label)}">
            <div class="combo-opt-label">${Utils.escapeHTML(it.label)}</div>
            ${it.sub ? `<div class="combo-opt-sub">${Utils.escapeHTML(it.sub)}</div>` : ''}
          </div>
        `).join('');

        dropdown.querySelectorAll('.combo-option').forEach(opt => {
          opt.addEventListener('mousedown', (e) => {
            e.preventDefault();
            hiddenInput.value = opt.dataset.value;
            textInput.value = opt.dataset.label;
            dropdown.classList.add('hidden');
            wrapper.classList.remove('open');
          });
        });
      }
    };

    textInput.addEventListener('focus', () => {
      renderOptions('');
      dropdown.classList.remove('hidden');
      wrapper.classList.add('open');
    });

    textInput.addEventListener('input', () => {
      // Nếu người dùng sửa text thì reset hidden value cho đến khi chọn từ gợi ý
      const exact = items.find(it => this.normalizeText(it.label) === this.normalizeText(textInput.value));
      hiddenInput.value = exact ? exact.value : '';
      renderOptions(textInput.value);
      dropdown.classList.remove('hidden');
      wrapper.classList.add('open');
    });

    textInput.addEventListener('blur', () => {
      setTimeout(() => {
        dropdown.classList.add('hidden');
        wrapper.classList.remove('open');
        // Đồng bộ lại text nếu đã chọn
        const cur = items.find(i => i.value === hiddenInput.value);
        if (!cur) textInput.value = '';
      }, 150);
    });
  },

  getEmployeeComboItems() {
    return this.employeesList.map(emp => {
      const statusText = emp.TrangThaiHoatDong && emp.TrangThaiHoatDong !== 'Đang hoạt động'
        ? ` • ${emp.TrangThaiHoatDong}`
        : '';
      return {
        value: emp.MaNhanVien,
        label: `${emp.HoTenNhanVien} (${emp.MaNhanVien})`,
        sub: `Mã NV: ${emp.MaNhanVien}${statusText}`
      };
    });
  },

  getContractTypeComboItems() {
    return this.CONTRACT_TYPES.map(t => ({ value: t, label: t }));
  },

  buildStatusOptions(selectedStatus = 'Đang soạn thảo') {
    return this.CONTRACT_STATUSES.map(st =>
      `<option value="${Utils.escapeHTML(st)}" ${st === selectedStatus ? 'selected' : ''}>${Utils.escapeHTML(st)}</option>`
    ).join('');
  },

  /* ==================== MODAL CHI TIẾT & CHỈNH SỬA HỢP ĐỒNG ==================== */
  openEditModal(c) {
    this.pendingScanBase64 = '';
    this.pendingScanFileName = '';
    this.removeScanFlag = false;

    document.getElementById('modal-contract-title').textContent = `Chi tiết hợp đồng - ${c.MaHopDongLaoDong}`;
    const body = document.getElementById('modal-contract-body');

    const hasScan = Boolean(c.FileScanHopDong);
    const hasSoft = Boolean(c.FileMemHopDong);

    body.innerHTML = `
      <form id="form-edit-contract" class="modern-form">
        <div class="form-section">
          <div class="form-section-title"><i class="fa-solid fa-file-lines"></i> Thông tin hợp đồng</div>
          <div class="form-grid-2">
            <div class="form-group">
              <label>Mã hợp đồng lao động</label>
              <input type="text" value="${Utils.escapeHTML(c.MaHopDongLaoDong)}" disabled />
            </div>
            <div class="form-group">
              <label>Mã số hợp đồng <span class="required">*</span></label>
              <input type="text" id="ct-maso" value="${Utils.escapeHTML(c.MaSoHopDong)}" required />
            </div>
            <div class="form-group">
              <label>Nhân viên ký <span class="required">*</span></label>
              <div class="combo-wrapper" id="combo-manv"></div>
            </div>
            <div class="form-group">
              <label>Trạng thái <span class="required">*</span></label>
              <select id="ct-trangthai" required>
                ${this.buildStatusOptions(c.TrangThai)}
              </select>
            </div>
            <div class="form-group" style="grid-column: 1 / -1;">
              <label>Loại hợp đồng <span class="required">*</span></label>
              <div class="combo-wrapper" id="combo-loai"></div>
            </div>
          </div>
        </div>

        <div class="form-section">
          <div class="form-section-title"><i class="fa-regular fa-calendar-check"></i> Thời hạn & Ngày ký</div>
          <div class="form-grid-2">
            <div class="form-group">
              <label>Thời hạn từ</label>
              <input type="date" id="ct-tu" value="${Utils.vnDateToISO(c.ThoiHanTu)}" />
            </div>
            <div class="form-group">
              <label>Thời hạn đến</label>
              <input type="date" id="ct-den" value="${Utils.vnDateToISO(c.ThoiHanDen)}" />
            </div>
            <div class="form-group">
              <label>Ngày dự kiến ký gia hạn</label>
              <input type="date" id="ct-giahan" value="${Utils.vnDateToISO(c.NgayDuKienKyGiaHan)}" />
            </div>
            <div class="form-group">
              <label>Ngày ký</label>
              <input type="date" id="ct-ngayky" value="${Utils.vnDateToISO(c.NgayKy)}" />
            </div>
          </div>
        </div>

        <div class="form-section">
          <div class="form-section-title"><i class="fa-solid fa-paperclip"></i> Tài liệu & Ghi chú</div>
          <div class="form-group">
            <label>File mềm hợp đồng (Link URL)</label>
            <div class="password-gen-row">
              <input type="text" id="ct-filemem" value="${Utils.escapeHTML(c.FileMemHopDong)}" placeholder="https://docs.google.com/..." />
              ${hasSoft ? `<a href="${Utils.escapeHTML(c.FileMemHopDong)}" target="_blank" rel="noopener" class="btn btn-soft-primary" style="white-space:nowrap;text-decoration:none;"><i class="fa-solid fa-arrow-up-right-from-square"></i> Mở link</a>` : ''}
            </div>
          </div>

          <div class="form-group">
            <label>File scan hợp đồng</label>
            <div class="file-box">
              <div id="ct-scan-status" style="font-size:13px;color:#334155;">
                ${hasScan
                  ? `<i class="fa-solid fa-file-pdf" style="color:#ef4444;margin-right:6px;"></i> <strong>Đã có file scan đính kèm</strong>`
                  : `<i class="fa-regular fa-file" style="color:#94a3b8;margin-right:6px;"></i> Chưa có file scan`}
              </div>
              <div class="file-box-actions">
                ${hasScan ? `
                  <button type="button" id="btn-preview-scan" class="btn btn-soft-primary"><i class="fa-regular fa-eye"></i> Xem trước</button>
                  <button type="button" id="btn-download-scan" class="btn btn-soft-success"><i class="fa-solid fa-download"></i> Tải xuống</button>
                  <button type="button" id="btn-remove-scan" class="btn btn-soft-danger"><i class="fa-solid fa-trash"></i> Xoá file</button>
                ` : ''}
                <label class="btn btn-primary" style="cursor:pointer;">
                  <i class="fa-solid fa-upload"></i> ${hasScan ? 'Thay thế file' : 'Upload file'}
                  <input type="file" id="input-contract-scan" accept=".pdf,image/*" hidden />
                </label>
              </div>
            </div>
            <p style="font-size:12px;color:#64748b;margin-top:6px;">Hỗ trợ PDF, hình ảnh (tối đa 15MB). Khi thay thế, file cũ sẽ tự động bị xoá khỏi Drive.</p>
          </div>

          <div class="form-group" style="margin-bottom:0;">
            <label>Ghi chú</label>
            <textarea id="ct-ghichu" placeholder="Nhập ghi chú nếu có...">${Utils.escapeHTML(c.GhiChu)}</textarea>
          </div>
        </div>

        <div class="modal-actions" style="justify-content: space-between; flex-wrap: wrap;">
          <button type="button" id="btn-delete-contract" class="btn btn-soft-danger">
            <i class="fa-solid fa-trash-can"></i> Xoá hợp đồng
          </button>
          <div style="display:flex;gap:10px;">
            <button type="button" class="btn btn-secondary close-modal" data-target="modal-contract-detail">Đóng</button>
            <button type="submit" class="btn btn-primary"><i class="fa-solid fa-floppy-disk"></i> Lưu thay đổi</button>
          </div>
        </div>
      </form>
    `;

    this.initSearchableCombo({
      wrapperId: 'combo-manv',
      hiddenInputId: 'ct-manv',
      items: this.getEmployeeComboItems(),
      initialValue: c.MaNhanVienKy,
      placeholder: 'Gõ tên hoặc mã nhân viên...'
    });
    this.initSearchableCombo({
      wrapperId: 'combo-loai',
      hiddenInputId: 'ct-loai',
      items: this.getContractTypeComboItems(),
      initialValue: c.LoaiHopDong,
      placeholder: 'Gõ để tìm loại hợp đồng...'
    });

    this.bindScanFileInput();
    this.bindCloseButtons();

    const btnPreview = document.getElementById('btn-preview-scan');
    if (btnPreview) {
      btnPreview.addEventListener('click', () => {
        const fileId = this.extractDriveFileId(c.FileScanHopDong);
        if (!fileId) {
          window.open(c.FileScanHopDong, '_blank');
          return;
        }
        document.getElementById('modal-preview-title').textContent = `Xem trước: ${c.MaSoHopDong} - ${c.TenNhanVienKy}`;
        document.getElementById('preview-iframe').src = `https://drive.google.com/file/d/${fileId}/preview`;
        document.getElementById('modal-file-preview').classList.remove('hidden');
      });
    }

    const btnDownload = document.getElementById('btn-download-scan');
    if (btnDownload) {
      btnDownload.addEventListener('click', async () => {
        const res = await API.call('downloadContractScan', {
          fileUrl: c.FileScanHopDong
        }, { overlay: true, loadingText: 'Đang chuẩn bị file tải xuống...' });

        if (!res || !res.success) {
          if (res) Utils.showToast(res.message, 'error');
          return;
        }

        const byteChars = atob(res.data.base64);
        const byteNumbers = new Array(byteChars.length);
        for (let i = 0; i < byteChars.length; i++) {
          byteNumbers[i] = byteChars.charCodeAt(i);
        }
        const blob = new Blob([new Uint8Array(byteNumbers)], { type: res.data.mimeType });
        const safeName = `Song Hành - HDLD - ${c.TenNhanVienKy} - ${c.MaSoHopDong}`
          .replace(/[\\/:*?"<>|]/g, '-');
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = safeName + (res.data.extension || '.pdf');
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(link.href), 5000);
      });
    }

    const btnRemoveScan = document.getElementById('btn-remove-scan');
    if (btnRemoveScan) {
      btnRemoveScan.addEventListener('click', () => {
        this.pendingScanBase64 = '';
        this.pendingScanFileName = '';
        this.removeScanFlag = true;
        document.getElementById('ct-scan-status').innerHTML = `<i class="fa-solid fa-trash" style="color:#dc2626;margin-right:6px;"></i> Đã đánh dấu xoá file scan (bấm Lưu thay đổi để hoàn tất)`;
      });
    }

    document.getElementById('btn-delete-contract').addEventListener('click', async () => {
      const password = await Utils.confirmPassword({
        title: 'Xác nhận xoá hợp đồng',
        message: `Hợp đồng ${c.MaHopDongLaoDong} (${c.MaSoHopDong} - ${c.TenNhanVienKy}) sẽ bị xoá vĩnh viễn cùng file scan đính kèm. Vui lòng nhập mật khẩu của bạn để xác nhận:`,
        confirmText: 'Xoá vĩnh viễn',
        cancelText: 'Huỷ bỏ'
      });
      if (!password) return;

      const res = await API.call('deleteContract', {
        MaHopDongLaoDong: c.MaHopDongLaoDong,
        password: password
      }, { overlay: true, loadingText: 'Đang xác thực mật khẩu và xoá hợp đồng...' });

      if (res && res.success) {
        Utils.showToast(res.message, 'success');
        document.getElementById('modal-contract-detail').classList.add('hidden');
        DashboardModule.clearCache();
        await this.loadContracts(true);
      } else if (res) {
        Utils.showToast(res.message, 'error');
      }
    });

    document.getElementById('form-edit-contract').addEventListener('submit', async (e) => {
      e.preventDefault();
      const maNV = document.getElementById('ct-manv').value;
      const loaiHD = document.getElementById('ct-loai').value;
      if (!maNV) return Utils.showToast('Vui lòng chọn Nhân viên ký từ danh sách gợi ý.', 'warning');
      if (!loaiHD) return Utils.showToast('Vui lòng chọn Loại hợp đồng từ danh sách gợi ý.', 'warning');

      const payload = {
        MaHopDongLaoDong: c.MaHopDongLaoDong,
        MaSoHopDong: document.getElementById('ct-maso').value.trim(),
        MaNhanVienKy: maNV,
        LoaiHopDong: loaiHD,
        ThoiHanTu: Utils.isoToVNDate(document.getElementById('ct-tu').value),
        ThoiHanDen: Utils.isoToVNDate(document.getElementById('ct-den').value),
        NgayDuKienKyGiaHan: Utils.isoToVNDate(document.getElementById('ct-giahan').value),
        NgayKy: Utils.isoToVNDate(document.getElementById('ct-ngayky').value),
        FileMemHopDong: document.getElementById('ct-filemem').value.trim(),
        GhiChu: document.getElementById('ct-ghichu').value.trim(),
        TrangThai: document.getElementById('ct-trangthai').value,
        scanFileBase64: this.pendingScanBase64,
        scanFileName: this.pendingScanFileName,
        removeScanFile: this.removeScanFlag
      };

      const res = await API.call('updateContract', payload, {
        overlay: true,
        loadingText: 'Đang lưu thông tin hợp đồng...'
      });

      if (res && res.success) {
        Utils.showToast(res.message, 'success');
        document.getElementById('modal-contract-detail').classList.add('hidden');
        DashboardModule.clearCache();
        this.expandedEmployees.add(maNV);
        await this.loadContracts(true);
      } else if (res) {
        Utils.showToast(res.message, 'error');
      }
    });

    document.getElementById('modal-contract-detail').classList.remove('hidden');
  },

  /* ==================== MODAL TẠO HỢP ĐỒNG MỚI ==================== */
  openCreateModal() {
    this.pendingScanBase64 = '';
    this.pendingScanFileName = '';
    this.removeScanFlag = false;

    document.getElementById('modal-contract-title').textContent = 'Tạo hợp đồng lao động mới';
    const body = document.getElementById('modal-contract-body');

    body.innerHTML = `
      <form id="form-create-contract" class="modern-form">
        <div class="form-section">
          <div class="form-section-title"><i class="fa-solid fa-file-lines"></i> Thông tin hợp đồng</div>
          <div class="form-grid-2">
            <div class="form-group">
              <label>Mã hợp đồng lao động</label>
              <input type="text" value="Tự động sinh (HDxxxx)" disabled />
            </div>
            <div class="form-group">
              <label>Mã số hợp đồng <span class="required">*</span></label>
              <input type="text" id="ct-maso" placeholder="VD: 01/2026/HDLD-MSEC" required />
            </div>
            <div class="form-group">
              <label>Nhân viên ký <span class="required">*</span></label>
              <div class="combo-wrapper" id="combo-manv"></div>
            </div>
            <div class="form-group">
              <label>Trạng thái <span class="required">*</span></label>
              <select id="ct-trangthai" required>
                ${this.buildStatusOptions('Đang soạn thảo')}
              </select>
            </div>
            <div class="form-group" style="grid-column: 1 / -1;">
              <label>Loại hợp đồng <span class="required">*</span></label>
              <div class="combo-wrapper" id="combo-loai"></div>
            </div>
          </div>
        </div>

        <div class="form-section">
          <div class="form-section-title"><i class="fa-regular fa-calendar-check"></i> Thời hạn & Ngày ký</div>
          <div class="form-grid-2">
            <div class="form-group">
              <label>Thời hạn từ</label>
              <input type="date" id="ct-tu" />
            </div>
            <div class="form-group">
              <label>Thời hạn đến</label>
              <input type="date" id="ct-den" />
            </div>
            <div class="form-group">
              <label>Ngày dự kiến ký gia hạn</label>
              <input type="date" id="ct-giahan" />
            </div>
            <div class="form-group">
              <label>Ngày ký</label>
              <input type="date" id="ct-ngayky" />
            </div>
          </div>
        </div>

        <div class="form-section">
          <div class="form-section-title"><i class="fa-solid fa-paperclip"></i> Tài liệu & Ghi chú</div>
          <div class="form-group">
            <label>File mềm hợp đồng (Link URL)</label>
            <input type="text" id="ct-filemem" placeholder="https://docs.google.com/..." />
          </div>

          <div class="form-group">
            <label>File scan hợp đồng (Upload)</label>
            <div class="file-box">
              <div id="ct-scan-status" style="font-size:13px;color:#64748b;">
                <i class="fa-regular fa-file" style="margin-right:6px;"></i> Chưa chọn file scan
              </div>
              <label class="btn btn-soft-primary" style="cursor:pointer;">
                <i class="fa-solid fa-upload"></i> Chọn file scan
                <input type="file" id="input-contract-scan" accept=".pdf,image/*" hidden />
              </label>
            </div>
          </div>

          <div class="form-group" style="margin-bottom:0;">
            <label>Ghi chú</label>
            <textarea id="ct-ghichu" placeholder="Nhập ghi chú nếu có..."></textarea>
          </div>
        </div>

        <div class="modal-actions">
          <button type="button" class="btn btn-secondary close-modal" data-target="modal-contract-detail">Huỷ</button>
          <button type="submit" class="btn btn-primary"><i class="fa-solid fa-file-circle-plus"></i> Tạo hợp đồng</button>
        </div>
      </form>
    `;

    this.initSearchableCombo({
      wrapperId: 'combo-manv',
      hiddenInputId: 'ct-manv',
      items: this.getEmployeeComboItems(),
      initialValue: '',
      placeholder: 'Gõ tên hoặc mã nhân viên...'
    });
    this.initSearchableCombo({
      wrapperId: 'combo-loai',
      hiddenInputId: 'ct-loai',
      items: this.getContractTypeComboItems(),
      initialValue: '',
      placeholder: 'Gõ để tìm loại hợp đồng...'
    });

    this.bindScanFileInput();
    this.bindCloseButtons();

    document.getElementById('form-create-contract').addEventListener('submit', async (e) => {
      e.preventDefault();
      const maNV = document.getElementById('ct-manv').value;
      const loaiHD = document.getElementById('ct-loai').value;
      if (!maNV) return Utils.showToast('Vui lòng chọn Nhân viên ký từ danh sách gợi ý.', 'warning');
      if (!loaiHD) return Utils.showToast('Vui lòng chọn Loại hợp đồng từ danh sách gợi ý.', 'warning');

      const payload = {
        MaSoHopDong: document.getElementById('ct-maso').value.trim(),
        MaNhanVienKy: maNV,
        LoaiHopDong: loaiHD,
        ThoiHanTu: Utils.isoToVNDate(document.getElementById('ct-tu').value),
        ThoiHanDen: Utils.isoToVNDate(document.getElementById('ct-den').value),
        NgayDuKienKyGiaHan: Utils.isoToVNDate(document.getElementById('ct-giahan').value),
        NgayKy: Utils.isoToVNDate(document.getElementById('ct-ngayky').value),
        FileMemHopDong: document.getElementById('ct-filemem').value.trim(),
        GhiChu: document.getElementById('ct-ghichu').value.trim(),
        TrangThai: document.getElementById('ct-trangthai').value,
        scanFileBase64: this.pendingScanBase64,
        scanFileName: this.pendingScanFileName
      };

      const res = await API.call('createContract', payload, {
        overlay: true,
        loadingText: 'Đang tạo hợp đồng lao động...'
      });

      if (res && res.success) {
        Utils.showToast(res.message, 'success');
        document.getElementById('modal-contract-detail').classList.add('hidden');
        DashboardModule.clearCache();
        this.expandedEmployees.add(maNV);
        await this.loadContracts(true);
      } else if (res) {
        Utils.showToast(res.message, 'error');
      }
    });

    document.getElementById('modal-contract-detail').classList.remove('hidden');
  },

  bindScanFileInput() {
    const fileInput = document.getElementById('input-contract-scan');
    if (!fileInput) return;

    fileInput.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;

      if (file.size > 15 * 1024 * 1024) {
        Utils.showToast('Dung lượng file vượt quá 15MB. Vui lòng nén nhỏ lại trước khi tải lên.', 'warning');
        fileInput.value = '';
        return;
      }

      const reader = new FileReader();
      reader.onload = (ev) => {
        this.pendingScanBase64 = ev.target.result;
        this.pendingScanFileName = file.name;
        this.removeScanFlag = false;
        document.getElementById('ct-scan-status').innerHTML = `
          <i class="fa-solid fa-file-circle-check" style="color:#10b981;margin-right:6px;"></i>
          Đã chọn: <strong>${Utils.escapeHTML(file.name)}</strong> (${(file.size / 1024 / 1024).toFixed(2)} MB)
        `;
      };
      reader.readAsDataURL(file);
    });
  },

  bindCloseButtons() {
    document.querySelectorAll('.close-modal').forEach(btn => {
      btn.onclick = () => {
        const targetId = btn.dataset.target;
        document.getElementById(targetId).classList.add('hidden');
        if (targetId === 'modal-file-preview') {
          document.getElementById('preview-iframe').src = '';
        }
      };
    });
  }
};