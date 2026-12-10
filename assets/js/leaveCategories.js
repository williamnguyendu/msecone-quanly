const LeaveCategoriesModule = {
  list: [],
  _cacheTime: 0,
  CACHE_TTL_MS: 60 * 1000,

  LEAVE_TYPE_CODES: [
    { value: 'PHEPNAM', label: 'PHEPNAM', sub: 'Nghỉ phép năm' },
    { value: 'BENH', label: 'BENH', sub: 'Nghỉ ốm / bệnh' },
    { value: 'CUOIHOI', label: 'CUOIHOI', sub: 'Nghỉ cưới hỏi' },
    { value: 'NGHIKHONGLUONG', label: 'NGHIKHONGLUONG', sub: 'Nghỉ không hưởng lương' },
    { value: 'NGHIBU', label: 'NGHIBU', sub: 'Nghỉ bù' },
    { value: 'TANG', label: 'TANG', sub: 'Nghỉ tang chế' },
    { value: 'CHINHSACH', label: 'CHINHSACH', sub: 'Nghỉ chế độ chính sách' }
  ],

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
    return `<span class="badge badge-inactive">Ngừng sử dụng</span>`;
  },

  renderBoolIcon(val) {
    return val
      ? `<i class="fa-solid fa-circle-check check-pill-yes" title="Có"></i>`
      : `<i class="fa-regular fa-circle-xmark check-pill-no" title="Không"></i>`;
  },

  async render(forceRefresh = false) {
    const container = document.getElementById('main-content');
    container.innerHTML = `
      <div class="card-panel">
        <div class="panel-toolbar">
          <div style="display:flex;gap:10px;flex-wrap:wrap;flex:1;">
            <div class="search-box">
              <i class="fa-solid fa-magnifying-glass"></i>
              <input type="text" id="lc-search-input" placeholder="Tìm theo Mã DMP, Mã loại phép, Tên loại phép..." />
            </div>
            <select id="lc-status-filter" style="width:auto;min-width:170px;">
              <option value="">Tất cả trạng thái</option>
              <option value="Đang sử dụng">Đang sử dụng</option>
              <option value="Ngừng sử dụng">Ngừng sử dụng</option>
            </select>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button id="btn-refresh-lc" class="btn btn-outline">
              <i class="fa-solid fa-rotate"></i> Làm mới
            </button>
            <button id="btn-open-create-lc" class="btn btn-primary">
              <i class="fa-solid fa-plus"></i> Tạo danh mục phép
            </button>
          </div>
        </div>

        <div class="table-responsive">
          <table class="data-table">
            <thead>
              <tr>
                <th>Mã DMP</th>
                <th>Mã loại phép</th>
                <th>Tên loại phép</th>
                <th>Mô tả</th>
                <th style="text-align:center;">Hưởng lương</th>
                <th style="text-align:center;">Trừ quỹ năm</th>
                <th style="text-align:center;">Tối đa / tháng</th>
                <th style="text-align:center;">Minh chứng</th>
                <th>Trạng thái</th>
              </tr>
            </thead>
            <tbody id="lc-table-body">
              <tr><td colspan="9" style="text-align:center;color:#64748b;padding:28px;">Đang tải danh mục phép...</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    `;

    const applyFilter = () => {
      const kw = document.getElementById('lc-search-input')?.value || '';
      const st = document.getElementById('lc-status-filter')?.value || '';
      this.renderTableRows(kw, st);
    };

    document.getElementById('lc-search-input').addEventListener('input', applyFilter);
    document.getElementById('lc-status-filter').addEventListener('change', applyFilter);
    document.getElementById('btn-refresh-lc').addEventListener('click', () => this.loadData(true));
    document.getElementById('btn-open-create-lc').addEventListener('click', () => this.openFormModal(null));

    await this.loadData(forceRefresh);
  },

  async loadData(forceRefresh = false) {
    const isCacheValid = !forceRefresh && this.list.length > 0 && (Date.now() - this._cacheTime < this.CACHE_TTL_MS);
    if (isCacheValid) {
      this.renderTableRows(
        document.getElementById('lc-search-input')?.value || '',
        document.getElementById('lc-status-filter')?.value || ''
      );
      return;
    }

    const res = await API.call('getLeaveCategories');
    if (App.currentPage !== 'leave-categories') return;

    if (res && res.success) {
      this.list = res.data || [];
      this._cacheTime = Date.now();
      this.renderTableRows(
        document.getElementById('lc-search-input')?.value || '',
        document.getElementById('lc-status-filter')?.value || ''
      );
    }
  },

  renderTableRows(keyword = '', statusFilter = '') {
    const tbody = document.getElementById('lc-table-body');
    if (!tbody) return;

    const q = this.normalizeText(keyword);
    const filtered = this.list.filter(item => {
      const matchText = !q ||
        this.normalizeText(item.MaDanhMucPhep).includes(q) ||
        this.normalizeText(item.MaLoaiPhep).includes(q) ||
        this.normalizeText(item.TenLoaiPhep).includes(q) ||
        this.normalizeText(item.MoTaLoaiPhep).includes(q);
      const matchStatus = !statusFilter || item.TrangThaiSuDung === statusFilter;
      return matchText && matchStatus;
    });

    if (!filtered.length) {
      tbody.innerHTML = `<tr><td colspan="9" style="text-align:center;color:#64748b;padding:24px;">Không có danh mục phép nào phù hợp.</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered.map(item => `
      <tr data-id="${Utils.escapeHTML(item.MaDanhMucPhep)}">
        <td><strong>${Utils.escapeHTML(item.MaDanhMucPhep)}</strong></td>
        <td><span class="code-tag">${Utils.escapeHTML(item.MaLoaiPhep)}</span></td>
        <td><strong style="color:#0f172a;">${Utils.escapeHTML(item.TenLoaiPhep)}</strong></td>
        <td><div class="desc-clamp" title="${Utils.escapeHTML(item.MoTaLoaiPhep)}">${Utils.escapeHTML(item.MoTaLoaiPhep || '—')}</div></td>
        <td style="text-align:center;">${this.renderBoolIcon(item.HuongLuong)}</td>
        <td style="text-align:center;">${this.renderBoolIcon(item.TruQuyPhepNam)}</td>
        <td style="text-align:center;">${item.SoNgayToiDa === '' ? '<span style="color:#64748b;font-size:12.5px;">Không giới hạn</span>' : `<strong>${item.SoNgayToiDa}</strong> ngày`}</td>
        <td style="text-align:center;">${this.renderBoolIcon(item.DinhKemMinhChung)}</td>
        <td>${this.renderStatusBadge(item.TrangThaiSuDung)}</td>
      </tr>
    `).join('');

    tbody.querySelectorAll('tr[data-id]').forEach(tr => {
      tr.addEventListener('click', () => {
        const item = this.list.find(x => x.MaDanhMucPhep === tr.dataset.id);
        if (item) this.openFormModal(item);
      });
    });
  },

  /**
   * Khởi tạo Combobox gõ tìm kiếm cho MaLoaiPhep
   */
  initLeaveTypeCombo(initialValue = '') {
    const wrapper = document.getElementById('combo-maloaiphep');
    if (!wrapper) return;

    const items = this.LEAVE_TYPE_CODES;
    const selected = items.find(i => i.value === initialValue);

    wrapper.innerHTML = `
      <input type="text" class="combo-input" value="${selected ? Utils.escapeHTML(selected.label) : ''}" placeholder="Gõ để tìm mã loại phép (VD: PHEPNAM, BENH...)" autocomplete="off" />
      <input type="hidden" id="lc-maloaiphep" value="${selected ? Utils.escapeHTML(selected.value) : ''}" />
      <i class="fa-solid fa-chevron-down combo-chevron"></i>
      <div class="combo-dropdown hidden"></div>
    `;

    const textInput = wrapper.querySelector('.combo-input');
    const hiddenInput = wrapper.querySelector('#lc-maloaiphep');
    const dropdown = wrapper.querySelector('.combo-dropdown');

    const renderOptions = (query = '') => {
      const q = this.normalizeText(query);
      const matched = items.filter(it =>
        !q || this.normalizeText(it.label).includes(q) || this.normalizeText(it.sub).includes(q)
      );

      if (!matched.length) {
        dropdown.innerHTML = `<div class="combo-empty">Không tìm thấy mã loại phép phù hợp</div>`;
      } else {
        dropdown.innerHTML = matched.map(it => `
          <div class="combo-option ${it.value === hiddenInput.value ? 'selected' : ''}" data-value="${it.value}" data-label="${it.label}">
            <div class="combo-opt-label">${it.label}</div>
            <div class="combo-opt-sub">${it.sub}</div>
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
      const exact = items.find(it => this.normalizeText(it.value) === this.normalizeText(textInput.value));
      hiddenInput.value = exact ? exact.value : '';
      renderOptions(textInput.value);
      dropdown.classList.remove('hidden');
      wrapper.classList.add('open');
    });

    textInput.addEventListener('blur', () => {
      setTimeout(() => {
        dropdown.classList.add('hidden');
        wrapper.classList.remove('open');
        const cur = items.find(i => i.value === hiddenInput.value);
        if (!cur) textInput.value = '';
      }, 150);
    });
  },

  /**
   * Mở modal Tạo mới (item = null) hoặc Chỉnh sửa (item != null)
   */
  openFormModal(item = null) {
    const isEdit = Boolean(item);
    document.getElementById('modal-lc-title').textContent = isEdit
      ? `Chỉnh sửa danh mục phép - ${item.MaDanhMucPhep}`
      : 'Tạo mới danh mục phép';

    const isActive = isEdit ? item.TrangThaiSuDung === 'Đang sử dụng' : true;
    const body = document.getElementById('modal-lc-body');

    body.innerHTML = `
      <form id="form-leave-category" class="modern-form">
        <div class="form-section">
          <div class="form-section-title"><i class="fa-solid fa-tag"></i> Thông tin danh mục</div>
          <div class="form-grid-2">
            <div class="form-group">
              <label>Mã danh mục phép</label>
              <input type="text" value="${isEdit ? Utils.escapeHTML(item.MaDanhMucPhep) : 'Tự động sinh (DMPxxxx)'}" disabled />
            </div>
            <div class="form-group">
              <label>Mã loại phép <span class="required">*</span></label>
              <div class="combo-wrapper" id="combo-maloaiphep"></div>
            </div>
            <div class="form-group" style="grid-column: 1 / -1;">
              <label>Tên loại phép <span class="required">*</span></label>
              <input type="text" id="lc-ten" value="${isEdit ? Utils.escapeHTML(item.TenLoaiPhep) : ''}" placeholder="VD: Nghỉ phép năm tiêu chuẩn" required />
            </div>
            <div class="form-group" style="grid-column: 1 / -1; margin-bottom: 0;">
              <label>Mô tả loại phép</label>
              <textarea id="lc-mota" rows="3" placeholder="Nhập mô tả chi tiết quy định áp dụng...">${isEdit ? Utils.escapeHTML(item.MoTaLoaiPhep) : ''}</textarea>
            </div>
          </div>
        </div>

        <div class="form-section">
          <div class="form-section-title"><i class="fa-solid fa-sliders"></i> Cấu hình chính sách</div>
          <div class="form-group">
            <label>Số ngày tối đa</label>
            <input type="number" id="lc-songay" min="0" step="0.5" value="${isEdit && item.SoNgayToiDa !== '' ? item.SoNgayToiDa : ''}" placeholder="Để trống nếu không giới hạn" />
            <div class="field-hint"><i class="fa-solid fa-circle-info"></i> Số ngày nghỉ tối đa trong 1 tháng (không nhập là không giới hạn, không được nhập số âm).</div>
          </div>

          <div class="form-group">
            <label>Tuỳ chọn áp dụng</label>
            <div class="perm-box">
              <label class="perm-item"><input type="checkbox" id="lc-huongluong" ${isEdit && item.HuongLuong ? 'checked' : ''} /> Hưởng lương</label>
              <label class="perm-item"><input type="checkbox" id="lc-truquy" ${isEdit && item.TruQuyPhepNam ? 'checked' : ''} /> Trừ quỹ phép năm</label>
              <label class="perm-item"><input type="checkbox" id="lc-minhchung" ${isEdit && item.DinhKemMinhChung ? 'checked' : ''} /> Đính kèm minh chứng</label>
            </div>
          </div>

          <div class="form-group" style="margin-bottom:0;">
            <label>Trạng thái sử dụng</label>
            <div class="toggle-switch-row">
              <div>
                <strong id="lc-status-label" style="color:${isActive ? '#15803d' : '#475569'};">
                  ${isActive ? 'Đang sử dụng' : 'Ngừng sử dụng'}
                </strong>
                <div style="font-size:12px;color:#64748b;">Bật để cho phép nhân viên chọn loại phép này khi tạo đơn.</div>
              </div>
              <label class="switch">
                <input type="checkbox" id="lc-trangthai" ${isActive ? 'checked' : ''} />
                <span class="switch-slider"></span>
              </label>
            </div>
          </div>
        </div>

        <div class="modal-actions" style="justify-content: ${isEdit ? 'space-between' : 'flex-end'}; flex-wrap: wrap;">
          ${isEdit ? `
            <button type="button" id="btn-delete-lc" class="btn btn-soft-danger">
              <i class="fa-solid fa-trash-can"></i> Xoá danh mục
            </button>
          ` : ''}
          <div style="display:flex;gap:10px;">
            <button type="button" class="btn btn-secondary close-modal" data-target="modal-leave-category">Đóng</button>
            <button type="submit" class="btn btn-primary">
              <i class="fa-solid fa-floppy-disk"></i> ${isEdit ? 'Lưu thay đổi' : 'Tạo danh mục'}
            </button>
          </div>
        </div>
      </form>
    `;

    this.initLeaveTypeCombo(isEdit ? item.MaLoaiPhep : '');
    this.bindCloseButtons();

    // Cập nhật nhãn khi bật/tắt trạng thái
    const statusToggle = document.getElementById('lc-trangthai');
    const statusLabel = document.getElementById('lc-status-label');
    statusToggle.addEventListener('change', () => {
      statusLabel.textContent = statusToggle.checked ? 'Đang sử dụng' : 'Ngừng sử dụng';
      statusLabel.style.color = statusToggle.checked ? '#15803d' : '#475569';
    });

    // Xoá danh mục phép
    const btnDelete = document.getElementById('btn-delete-lc');
    if (btnDelete && isEdit) {
      btnDelete.addEventListener('click', async () => {
        const ok = await Utils.confirm({
          title: 'Xoá danh mục phép',
          message: `Bạn có chắc chắn muốn xoá danh mục phép ${item.MaDanhMucPhep} (${item.TenLoaiPhep})? Hệ thống sẽ kiểm tra xem có đơn nghỉ phép nào đã sử dụng danh mục này hay chưa.`,
          confirmText: 'Xoá danh mục',
          cancelText: 'Huỷ bỏ',
          type: 'danger'
        });
        if (!ok) return;

        const res = await API.call('deleteLeaveCategory', {
          MaDanhMucPhep: item.MaDanhMucPhep
        }, { overlay: true, loadingText: 'Đang kiểm tra ràng buộc và xoá...' });

        if (res && res.success) {
          Utils.showToast(res.message, 'success');
          document.getElementById('modal-leave-category').classList.add('hidden');
          await this.loadData(true);
        } else if (res) {
          Utils.showToast(res.message, 'warning');
        }
      });
    }

    // Lưu tạo mới / chỉnh sửa
    document.getElementById('form-leave-category').addEventListener('submit', async (e) => {
      e.preventDefault();
      const maLoaiPhep = document.getElementById('lc-maloaiphep').value;
      if (!maLoaiPhep) {
        return Utils.showToast('Vui lòng chọn Mã loại phép từ danh sách gợi ý.', 'warning');
      }

      const soNgayRaw = document.getElementById('lc-songay').value.trim();
      if (soNgayRaw !== '' && Number(soNgayRaw) < 0) {
        return Utils.showToast('Số ngày tối đa không được nhập số âm.', 'warning');
      }

      const payload = {
        MaDanhMucPhep: isEdit ? item.MaDanhMucPhep : '',
        MaLoaiPhep: maLoaiPhep,
        TenLoaiPhep: document.getElementById('lc-ten').value.trim(),
        MoTaLoaiPhep: document.getElementById('lc-mota').value.trim(),
        HuongLuong: document.getElementById('lc-huongluong').checked,
        TruQuyPhepNam: document.getElementById('lc-truquy').checked,
        SoNgayToiDa: soNgayRaw === '' ? '' : Number(soNgayRaw),
        DinhKemMinhChung: document.getElementById('lc-minhchung').checked,
        TrangThaiSuDung: statusToggle.checked ? 'Đang sử dụng' : 'Ngừng sử dụng'
      };

      const action = isEdit ? 'updateLeaveCategory' : 'createLeaveCategory';
      const res = await API.call(action, payload, {
        overlay: true,
        loadingText: isEdit ? 'Đang cập nhật danh mục phép...' : 'Đang tạo danh mục phép...'
      });

      if (res && res.success) {
        Utils.showToast(res.message, 'success');
        document.getElementById('modal-leave-category').classList.add('hidden');
        await this.loadData(true);
      } else if (res) {
        Utils.showToast(res.message, 'error');
      }
    });

    document.getElementById('modal-leave-category').classList.remove('hidden');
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