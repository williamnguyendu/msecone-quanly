const EventsModule = {
  list: [],
  expandedMonths: new Set(),
  selectedYear: new Date().getFullYear(),
  _cacheTime: 0,
  CACHE_TTL_MS: 60 * 1000,

  EVENT_TYPES: [
    { value: 'Ngày lễ', label: 'Ngày lễ', sub: 'Ngày nghỉ lễ theo quy định Pháp luật / Công ty' },
    { value: 'Ngày kỷ niệm', label: 'Ngày kỷ niệm', sub: 'Ngày thành lập, kỷ niệm nội bộ công ty' },
    { value: 'Sự kiện', label: 'Sự kiện', sub: 'Hoạt động, chương trình, hội thảo công ty' }
  ],

  clearCache() {
    this.list = [];
    this.expandedMonths.clear();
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

  renderTypeBadge(type) {
    if (type === 'Ngày lễ') return `<span class="badge badge-locked">Ngày lễ</span>`;
    if (type === 'Ngày kỷ niệm') return `<span class="badge badge-signing">Ngày kỷ niệm</span>`;
    return `<span class="badge badge-draft">${Utils.escapeHTML(type || 'Sự kiện')}</span>`;
  },

  getAvailableYears() {
    const curY = new Date().getFullYear();
    const set = new Set([curY, curY - 1, curY + 1]);
    this.list.forEach(item => {
      if (item.NgaySuKienISO) {
        const y = Number(item.NgaySuKienISO.slice(0, 4));
        if (y) set.add(y);
      }
    });
    return Array.from(set).sort((a, b) => b - a);
  },

  async render(forceRefresh = false) {
    const container = document.getElementById('main-content');
    container.innerHTML = `
      <div class="card-panel">
        <div class="panel-toolbar">
          <div style="display:flex;gap:10px;flex-wrap:wrap;flex:1;">
            <div class="search-box">
              <i class="fa-solid fa-magnifying-glass"></i>
              <input type="text" id="ev-search-input" placeholder="Tìm theo Mã SK, Tên sự kiện, Nội dung..." />
            </div>
            <select id="ev-year-filter" style="width:auto;min-width:120px;">
              <option value="${this.selectedYear}">Năm ${this.selectedYear}</option>
            </select>
            <select id="ev-type-filter" style="width:auto;min-width:155px;">
              <option value="">Tất cả loại</option>
              <option value="Ngày lễ">Ngày lễ</option>
              <option value="Ngày kỷ niệm">Ngày kỷ niệm</option>
              <option value="Sự kiện">Sự kiện</option>
            </select>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button id="btn-refresh-ev" class="btn btn-outline">
              <i class="fa-solid fa-rotate"></i> Làm mới
            </button>
            <button id="btn-open-create-ev" class="btn btn-primary">
              <i class="fa-solid fa-calendar-plus"></i> Thêm sự kiện / Ngày lễ
            </button>
          </div>
        </div>

        <div id="ev-grouped-container" class="contracts-grouped-container">
          <div class="empty-state-box">
            <i class="fa-solid fa-circle-notch fa-spin" style="font-size:22px;color:#2563eb;margin-bottom:10px;display:block;"></i>
            Đang tải danh sách sự kiện / ngày nghỉ lễ...
          </div>
        </div>
      </div>
    `;

    const applyFilter = () => {
      this.renderGroupedByMonth();
    };

    document.getElementById('ev-search-input').addEventListener('input', applyFilter);
    document.getElementById('ev-year-filter').addEventListener('change', (e) => {
      this.selectedYear = Number(e.target.value);
      this.renderGroupedByMonth();
    });
    document.getElementById('ev-type-filter').addEventListener('change', applyFilter);
    document.getElementById('btn-refresh-ev').addEventListener('click', () => this.loadData(true));
    document.getElementById('btn-open-create-ev').addEventListener('click', () => this.openFormModal(null));

    await this.loadData(forceRefresh);
  },

  populateYearFilter() {
    const sel = document.getElementById('ev-year-filter');
    if (!sel) return;
    const years = this.getAvailableYears();
    sel.innerHTML = years.map(y =>
      `<option value="${y}" ${y === this.selectedYear ? 'selected' : ''}>Năm ${y}</option>`
    ).join('');
  },

  async loadData(forceRefresh = false) {
    const isCacheValid = !forceRefresh && this._cacheTime > 0 && (Date.now() - this._cacheTime < this.CACHE_TTL_MS);
    if (isCacheValid) {
      this.populateYearFilter();
      this.renderGroupedByMonth();
      return;
    }

    const res = await API.call('getEvents');
    if (App.currentPage !== 'events') return;

    if (res && res.success) {
      this.list = res.data || [];
      this._cacheTime = Date.now();
      // Mặc định mở sẵn các tháng có dữ liệu
      if (this.expandedMonths.size === 0) {
        for (let m = 1; m <= 12; m++) this.expandedMonths.add(m);
      }
      this.populateYearFilter();
      this.renderGroupedByMonth();
    }
  },

  /**
   * Hiển thị danh sách gom nhóm theo Tháng trong năm được chọn (không phân trang)
   * Mỗi nhóm tháng hiển thị tổng số theo Ngày lễ, Ngày kỷ niệm, Sự kiện
   */
  renderGroupedByMonth() {
    const wrap = document.getElementById('ev-grouped-container');
    if (!wrap) return;

    const kw = this.normalizeText(document.getElementById('ev-search-input')?.value || '');
    const typeFilter = document.getElementById('ev-type-filter')?.value || '';
    const isSearching = Boolean(kw || typeFilter);

    const filtered = this.list.filter(item => {
      const y = item.NgaySuKienISO ? Number(item.NgaySuKienISO.slice(0, 4)) : 0;
      if (y !== this.selectedYear) return false;
      if (typeFilter && item.LoaiSuKien !== typeFilter) return false;
      if (kw) {
        const match =
          this.normalizeText(item.MaSuKienCongTy).includes(kw) ||
          this.normalizeText(item.TenSuKienCongTy).includes(kw) ||
          this.normalizeText(item.NoiDungSuKien).includes(kw);
        if (!match) return false;
      }
      return true;
    });

    if (!filtered.length) {
      wrap.innerHTML = `<div class="empty-state-box">Không có sự kiện / ngày nghỉ lễ nào trong năm ${this.selectedYear}.</div>`;
      return;
    }

    // Gom nhóm theo tháng (1 -> 12)
    const monthsMap = new Map();
    filtered.forEach(item => {
      const m = item.NgaySuKienISO ? Number(item.NgaySuKienISO.slice(5, 7)) : 0;
      if (!monthsMap.has(m)) monthsMap.set(m, []);
      monthsMap.get(m).push(item);
    });

    const sortedMonths = Array.from(monthsMap.keys()).sort((a, b) => a - b);

    wrap.innerHTML = sortedMonths.map(month => {
      const items = monthsMap.get(month).sort((a, b) =>
        (a.NgaySuKienISO || '').localeCompare(b.NgaySuKienISO || '')
      );
      const isOpen = isSearching || this.expandedMonths.has(month);

      const countHoliday = items.filter(i => i.LoaiSuKien === 'Ngày lễ').length;
      const countAnniv = items.filter(i => i.LoaiSuKien === 'Ngày kỷ niệm').length;
      const countEvent = items.filter(i => i.LoaiSuKien === 'Sự kiện').length;

      return `
        <div class="emp-group-card ${isOpen ? 'expanded' : ''}" data-month="${month}">
          <div class="emp-group-header" role="button" tabindex="0">
            <div class="emp-group-left">
              <div class="emp-group-avatar" style="border-radius:10px;font-size:13px;">T${month}</div>
              <div>
                <div class="emp-group-name">Tháng ${month}/${this.selectedYear}</div>
                <div class="emp-group-code">Tổng cộng ${items.length} mục</div>
              </div>
            </div>
            <div class="emp-group-right">
              <span class="badge badge-locked">Ngày lễ: ${countHoliday}</span>
              <span class="badge badge-signing">Ngày kỷ niệm: ${countAnniv}</span>
              <span class="badge badge-draft">Sự kiện: ${countEvent}</span>
              <i class="fa-solid fa-chevron-down emp-chevron"></i>
            </div>
          </div>

          <div class="emp-group-body">
            <div class="table-responsive">
              <table class="data-table sub-table">
                <thead>
                  <tr>
                    <th style="width:110px;">Mã SK</th>
                    <th style="width:130px;">Ngày sự kiện</th>
                    <th>Tên sự kiện</th>
                    <th>Nội dung sự kiện</th>
                    <th style="width:140px;">Loại sự kiện</th>
                  </tr>
                </thead>
                <tbody>
                  ${items.map(ev => `
                    <tr data-ev-id="${Utils.escapeHTML(ev.MaSuKienCongTy)}">
                      <td><span class="code-tag">${Utils.escapeHTML(ev.MaSuKienCongTy)}</span></td>
                      <td style="white-space:nowrap;"><strong>${Utils.escapeHTML(ev.NgaySuKien)}</strong></td>
                      <td><strong style="color:#0f172a;">${Utils.escapeHTML(ev.TenSuKienCongTy)}</strong></td>
                      <td><div class="desc-clamp" title="${Utils.escapeHTML(ev.NoiDungSuKien)}">${Utils.escapeHTML(ev.NoiDungSuKien || '—')}</div></td>
                      <td>${this.renderTypeBadge(ev.LoaiSuKien)}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      `;
    }).join('');

    // Đóng/mở nhóm tháng
    wrap.querySelectorAll('.emp-group-header').forEach(header => {
      header.addEventListener('click', () => {
        const card = header.closest('.emp-group-card');
        const m = Number(card.dataset.month);
        const willOpen = !card.classList.contains('expanded');
        card.classList.toggle('expanded', willOpen);
        if (willOpen) this.expandedMonths.add(m);
        else this.expandedMonths.delete(m);
      });
    });

    // Click dòng -> mở modal chỉnh sửa / xoá
    wrap.querySelectorAll('tr[data-ev-id]').forEach(tr => {
      tr.addEventListener('click', (e) => {
        e.stopPropagation();
        const item = this.list.find(x => x.MaSuKienCongTy === tr.dataset.evId);
        if (item) this.openFormModal(item);
      });
    });
  },

  /**
   * Combobox gõ tìm kiếm & gợi ý cho LoaiSuKien
   */
  initEventTypeCombo(initialValue = '', onChangeCallback = null) {
    const wrapper = document.getElementById('combo-ev-type');
    if (!wrapper) return;

    const items = this.EVENT_TYPES;
    const selected = items.find(i => i.value === initialValue);

    wrapper.innerHTML = `
      <input type="text" class="combo-input" value="${selected ? Utils.escapeHTML(selected.label) : ''}" placeholder="Gõ để tìm loại sự kiện (Ngày lễ, Ngày kỷ niệm, Sự kiện)..." autocomplete="off" />
      <input type="hidden" id="ev-loai" value="${selected ? Utils.escapeHTML(selected.value) : ''}" />
      <i class="fa-solid fa-chevron-down combo-chevron"></i>
      <div class="combo-dropdown hidden"></div>
    `;

    const textInput = wrapper.querySelector('.combo-input');
    const hiddenInput = wrapper.querySelector('#ev-loai');
    const dropdown = wrapper.querySelector('.combo-dropdown');

    const notifyChange = (val) => {
      if (typeof onChangeCallback === 'function') onChangeCallback(val);
    };

    const renderOptions = (query = '') => {
      const q = this.normalizeText(query);
      const matched = items.filter(it =>
        !q || this.normalizeText(it.label).includes(q) || this.normalizeText(it.sub).includes(q)
      );

      if (!matched.length) {
        dropdown.innerHTML = `<div class="combo-empty">Không tìm thấy loại sự kiện phù hợp</div>`;
      } else {
        dropdown.innerHTML = matched.map(it => `
          <div class="combo-option ${it.value === hiddenInput.value ? 'selected' : ''}" data-value="${Utils.escapeHTML(it.value)}" data-label="${Utils.escapeHTML(it.label)}">
            <div class="combo-opt-label">${Utils.escapeHTML(it.label)}</div>
            <div class="combo-opt-sub">${Utils.escapeHTML(it.sub)}</div>
          </div>
        `).join('');

        dropdown.querySelectorAll('.combo-option').forEach(opt => {
          opt.addEventListener('mousedown', (e) => {
            e.preventDefault();
            hiddenInput.value = opt.dataset.value;
            textInput.value = opt.dataset.label;
            dropdown.classList.add('hidden');
            wrapper.classList.remove('open');
            notifyChange(opt.dataset.value);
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
      notifyChange(hiddenInput.value);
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
   * Mở modal Tạo mới (item = null) hoặc Chỉnh sửa / Xoá (item != null)
   */
  openFormModal(item = null) {
    const isEdit = Boolean(item);
    document.getElementById('modal-ev-title').textContent = isEdit
      ? `Chi tiết Sự kiện — ${item.MaSuKienCongTy}`
      : 'Tạo mới Sự kiện / Ngày nghỉ lễ';

    const initType = isEdit ? item.LoaiSuKien : '';
    const body = document.getElementById('modal-ev-body');

    body.innerHTML = `
      <form id="form-event" class="modern-form">
        <div id="ev-holiday-warning" class="${initType === 'Ngày lễ' ? '' : 'hidden'}" style="background:#fffbeb;border:1px solid #fcd34d;border-left:4px solid #d97706;border-radius:10px;padding:12px 15px;color:#92400e;font-size:13px;line-height:1.5;display:flex;gap:10px;align-items:flex-start;">
          <i class="fa-solid fa-triangle-exclamation" style="color:#d97706;font-size:16px;margin-top:2px;flex-shrink:0;"></i>
          <div>
            <strong>Lưu ý quan trọng đối với Ngày lễ:</strong><br/>
            Cần kiểm tra chính xác ngày và các quy định của Pháp luật và Công ty liên quan vì sẽ ảnh hưởng đến việc tính Ngày nghỉ phép.
          </div>
        </div>

        <div class="form-section">
          <div class="form-section-title"><i class="fa-solid fa-champagne-glasses"></i> Thông tin Sự kiện / Ngày nghỉ lễ</div>
          <div class="form-grid-2">
            <div class="form-group">
              <label>Mã sự kiện</label>
              <input type="text" value="${isEdit ? Utils.escapeHTML(item.MaSuKienCongTy) : 'Tự động sinh (SKxxxx)'}" disabled />
            </div>
            <div class="form-group">
              <label>Ngày sự kiện <span class="required">*</span></label>
              <input type="date" id="ev-ngay" value="${isEdit ? Utils.vnDateToISO(item.NgaySuKien) : ''}" required />
            </div>
            <div class="form-group" style="grid-column: 1 / -1;">
              <label>Tên sự kiện <span class="required">*</span></label>
              <input type="text" id="ev-ten" value="${isEdit ? Utils.escapeHTML(item.TenSuKienCongTy) : ''}" placeholder="VD: Ngày Quốc khánh 2/9" required />
            </div>
            <div class="form-group" style="grid-column: 1 / -1;">
              <label>Loại sự kiện <span class="required">*</span></label>
              <div class="combo-wrapper" id="combo-ev-type"></div>
            </div>
            <div class="form-group" style="grid-column: 1 / -1; margin-bottom:0;">
              <label>Nội dung sự kiện</label>
              <textarea id="ev-noidung" rows="3" placeholder="Nhập mô tả chi tiết (không bắt buộc)...">${isEdit ? Utils.escapeHTML(item.NoiDungSuKien) : ''}</textarea>
            </div>
          </div>
        </div>

        <div class="modal-actions" style="justify-content: ${isEdit ? 'space-between' : 'flex-end'}; flex-wrap: wrap;">
          ${isEdit ? `
            <button type="button" id="btn-delete-ev" class="btn btn-soft-danger">
              <i class="fa-solid fa-trash-can"></i> Xoá sự kiện
            </button>
          ` : ''}
          <div style="display:flex;gap:10px;">
            <button type="button" class="btn btn-secondary close-modal" data-target="modal-event">Đóng</button>
            <button type="submit" class="btn btn-primary">
              <i class="fa-solid fa-floppy-disk"></i> ${isEdit ? 'Lưu thay đổi' : 'Tạo sự kiện'}
            </button>
          </div>
        </div>
      </form>
    `;

    const warningBox = document.getElementById('ev-holiday-warning');
    this.initEventTypeCombo(initType, (selectedType) => {
      warningBox.classList.toggle('hidden', selectedType !== 'Ngày lễ');
    });

    this.bindCloseButtons();

    // Xoá sự kiện (lưu ý đặc biệt nếu là Ngày lễ)
    const btnDelete = document.getElementById('btn-delete-ev');
    if (btnDelete && isEdit) {
      btnDelete.addEventListener('click', async () => {
        const isHoliday = item.LoaiSuKien === 'Ngày lễ';
        const msg = isHoliday
          ? `CẢNH BÁO: "${item.TenSuKienCongTy}" (${item.NgaySuKien}) là NGÀY LỄ. Việc xoá ngày lễ này có thể ảnh hưởng trực tiếp đến cách tính số ngày Nghỉ phép của nhân viên. Bạn có chắc chắn muốn xoá không?`
          : `Bạn có chắc chắn muốn xoá sự kiện ${item.MaSuKienCongTy} (${item.TenSuKienCongTy})?`;

        const ok = await Utils.confirm({
          title: isHoliday ? 'Cảnh báo xoá Ngày lễ' : 'Xác nhận xoá sự kiện',
          message: msg,
          confirmText: 'Xoá sự kiện',
          cancelText: 'Huỷ bỏ',
          type: 'danger'
        });
        if (!ok) return;

        const res = await API.call('deleteEvent', {
          MaSuKienCongTy: item.MaSuKienCongTy
        }, { overlay: true, loadingText: 'Đang xoá sự kiện...' });

        if (res && res.success) {
          Utils.showToast(res.message, 'success');
          document.getElementById('modal-event').classList.add('hidden');
          await this.loadData(true);
        } else if (res) {
          Utils.showToast(res.message, 'error');
        }
      });
    }

    // Lưu Tạo mới / Chỉnh sửa
    document.getElementById('form-event').addEventListener('submit', async (e) => {
      e.preventDefault();
      const tenSK = document.getElementById('ev-ten').value.trim();
      const ngayISO = document.getElementById('ev-ngay').value;
      const loaiSK = document.getElementById('ev-loai').value;

      if (!tenSK) return Utils.showToast('Vui lòng nhập Tên sự kiện.', 'warning');
      if (!ngayISO) return Utils.showToast('Vui lòng chọn Ngày sự kiện.', 'warning');
      if (!loaiSK) return Utils.showToast('Vui lòng chọn Loại sự kiện từ danh sách gợi ý.', 'warning');

      const payload = {
        MaSuKienCongTy: isEdit ? item.MaSuKienCongTy : '',
        TenSuKienCongTy: tenSK,
        NoiDungSuKien: document.getElementById('ev-noidung').value.trim(),
        NgaySuKien: Utils.isoToVNDate(ngayISO),
        LoaiSuKien: loaiSK
      };

      const action = isEdit ? 'updateEvent' : 'createEvent';
      const res = await API.call(action, payload, {
        overlay: true,
        loadingText: isEdit ? 'Đang cập nhật sự kiện...' : 'Đang tạo sự kiện mới...'
      });

      if (res && res.success) {
        Utils.showToast(res.message, 'success');
        document.getElementById('modal-event').classList.add('hidden');
        this.selectedYear = Number(ngayISO.slice(0, 4));
        this.expandedMonths.add(Number(ngayISO.slice(5, 7)));
        await this.loadData(true);
      } else if (res) {
        Utils.showToast(res.message, 'error');
      }
    });

    document.getElementById('modal-event').classList.remove('hidden');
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