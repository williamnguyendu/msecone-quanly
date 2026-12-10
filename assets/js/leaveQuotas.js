const LeaveQuotasModule = {
  quotasList: [],
  activeEmployees: [],
  expandedYears: new Set([new Date().getFullYear()]),
  _cacheTime: 0,
  CACHE_TTL_MS: 60 * 1000,

  currentLogs: [],
  logsPage: 1,
  LOGS_PAGE_SIZE: 20,

  clearCache() {
    this.quotasList = [];
    this.activeEmployees = [];
    this.expandedYears = new Set([new Date().getFullYear()]);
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

  async render(forceRefresh = false) {
    const container = document.getElementById('main-content');
    container.innerHTML = `
      <div class="card-panel">
        <div class="panel-toolbar">
          <div class="search-box">
            <i class="fa-solid fa-magnifying-glass"></i>
            <input type="text" id="lq-search-input" placeholder="Tìm theo Mã nhân viên, Tên nhân viên..." />
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button id="btn-refresh-lq" class="btn btn-outline">
              <i class="fa-solid fa-rotate"></i> Làm mới
            </button>
            <button id="btn-open-create-lq" class="btn btn-primary">
              <i class="fa-solid fa-plus"></i> Thêm mới quỹ phép năm
            </button>
          </div>
        </div>

        <div id="lq-grouped-container" class="contracts-grouped-container">
          <div class="empty-state-box">
            <i class="fa-solid fa-circle-notch fa-spin" style="font-size:22px;color:#2563eb;margin-bottom:10px;display:block;"></i>
            Đang tải danh sách quỹ phép năm...
          </div>
        </div>
      </div>
    `;

    document.getElementById('lq-search-input').addEventListener('input', (e) => {
      this.renderGroupedList(e.target.value);
    });
    document.getElementById('btn-refresh-lq').addEventListener('click', () => this.loadData(true));
    document.getElementById('btn-open-create-lq').addEventListener('click', () => this.openCreateModal());

    await this.loadData(forceRefresh);
  },

  async loadData(forceRefresh = false) {
    const isCacheValid = !forceRefresh && this._cacheTime > 0 && (Date.now() - this._cacheTime < this.CACHE_TTL_MS);
    if (isCacheValid) {
      this.renderGroupedList(document.getElementById('lq-search-input')?.value || '');
      return;
    }

    const res = await API.call('getLeaveQuotas');
    if (App.currentPage !== 'leave-quotas') return;

    if (res && res.success) {
      this.quotasList = res.data.quotas || [];
      this.activeEmployees = res.data.activeEmployees || [];
      this._cacheTime = Date.now();
      this.renderGroupedList(document.getElementById('lq-search-input')?.value || '');
    }
  },

  renderGroupedList(keyword = '') {
    const wrap = document.getElementById('lq-grouped-container');
    if (!wrap) return;

    const q = this.normalizeText(keyword);
    const filtered = this.quotasList.filter(item =>
      !q ||
      this.normalizeText(item.MaNhanVien).includes(q) ||
      this.normalizeText(item.HoTenNhanVien).includes(q)
    );

    if (!filtered.length) {
      wrap.innerHTML = `<div class="empty-state-box">Không có dữ liệu quỹ phép năm phù hợp.</div>`;
      return;
    }

    const groupsMap = new Map();
    filtered.forEach(item => {
      const yr = item.NamApDung || 0;
      if (!groupsMap.has(yr)) groupsMap.set(yr, []);
      groupsMap.get(yr).push(item);
    });

    const sortedYears = Array.from(groupsMap.keys()).sort((a, b) => b - a);
    const isSearching = Boolean(q);

    wrap.innerHTML = sortedYears.map(year => {
      const items = groupsMap.get(year);
      const isOpen = isSearching || this.expandedYears.has(year);

      return `
        <div class="emp-group-card ${isOpen ? 'expanded' : ''}" data-year="${year}">
          <div class="emp-group-header" role="button" tabindex="0">
            <div class="emp-group-left">
              <div class="emp-group-avatar" style="border-radius:10px;font-size:13px;">${year}</div>
              <div>
                <div class="emp-group-name">Năm áp dụng ${year}</div>
                <div class="emp-group-code">Quỹ phép năm nhân sự</div>
              </div>
            </div>
            <div class="emp-group-right">
              <span class="emp-count-pill">${items.length} nhân viên</span>
              <i class="fa-solid fa-chevron-down emp-chevron"></i>
            </div>
          </div>

          <div class="emp-group-body">
            <div class="table-responsive">
              <table class="data-table sub-table">
                <thead>
                  <tr>
                    <th>Nhân viên</th>
                    <th style="text-align:center;">Năm</th>
                    <th style="text-align:center;">Phép năm cấp</th>
                    <th style="text-align:center;">Thâm niên</th>
                    <th style="text-align:center;">Phép tồn</th>
                    <th>Hết hạn tồn</th>
                    <th style="text-align:center;">Đã nghỉ</th>
                    <th style="text-align:center;">Chờ duyệt</th>
                    <th>Cập nhật lúc</th>
                    <th style="text-align:right;">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  ${items.map(r => `
                    <tr data-qpn-id="${Utils.escapeHTML(r.MaQuyPhepNam)}">
                      <td>
                        <div style="font-weight:600;color:#0f172a;">${Utils.escapeHTML(r.HoTenNhanVien)}</div>
                        <div style="font-size:11.5px;color:#64748b;">${Utils.escapeHTML(r.MaNhanVien)}</div>
                      </td>
                      <td style="text-align:center;"><strong>${r.NamApDung}</strong></td>
                      <td style="text-align:center;"><strong style="color:#2563eb;">${r.TongSoNgayPhepDuocCap}</strong></td>
                      <td style="text-align:center;">${r.PhepThamNienDuocCongThem}</td>
                      <td style="text-align:center;">${r.SoNgayPhepTonTuNamTruoc}</td>
                      <td>${Utils.escapeHTML(r.NgayHetHanPhepTon || '—')}</td>
                      <td style="text-align:center;">${r.SoNgayDaNghi}</td>
                      <td style="text-align:center;">${r.SoNgayChoDuyet}</td>
                      <td style="font-size:12px;color:#64748b;white-space:nowrap;">${Utils.escapeHTML(r.ThoiDiemCapNhat || '—')}</td>
                      <td style="text-align:right;">
                        <div class="row-actions-group">
                          <button type="button" class="btn btn-soft-primary btn-xs btn-act-annual" data-id="${Utils.escapeHTML(r.MaQuyPhepNam)}" title="Cập nhật ngày phép năm">
                            <i class="fa-solid fa-calendar-plus"></i> Phép năm
                          </button>
                          <button type="button" class="btn btn-soft-success btn-xs btn-act-seniority" data-id="${Utils.escapeHTML(r.MaQuyPhepNam)}" title="Cập nhật phép thâm niên">
                            <i class="fa-solid fa-award"></i> Thâm niên
                          </button>
                          <button type="button" class="btn btn-outline btn-xs btn-act-carryover" data-id="${Utils.escapeHTML(r.MaQuyPhepNam)}" title="Cập nhật phép tồn năm trước">
                            <i class="fa-solid fa-hourglass-half"></i> Phép tồn
                          </button>
                          <button type="button" class="btn btn-secondary btn-xs btn-act-logs" data-id="${Utils.escapeHTML(r.MaQuyPhepNam)}" title="Xem lịch sử">
                            <i class="fa-solid fa-clock-rotate-left"></i> Lịch sử
                          </button>
                        </div>
                      </td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      `;
    }).join('');

    wrap.querySelectorAll('.emp-group-header').forEach(header => {
      header.addEventListener('click', () => {
        const card = header.closest('.emp-group-card');
        const yr = Number(card.dataset.year);
        const willOpen = !card.classList.contains('expanded');
        card.classList.toggle('expanded', willOpen);
        if (willOpen) this.expandedYears.add(yr);
        else this.expandedYears.delete(yr);
      });
    });

    wrap.querySelectorAll('tr[data-qpn-id]').forEach(tr => {
      tr.addEventListener('click', () => {
        const item = this.quotasList.find(x => x.MaQuyPhepNam === tr.dataset.qpnId);
        if (item) this.openDetailModal(item);
      });
    });

    wrap.querySelectorAll('.btn-act-annual').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const item = this.quotasList.find(x => x.MaQuyPhepNam === btn.dataset.id);
        if (item) this.openAdjustAnnualModal(item);
      });
    });

    wrap.querySelectorAll('.btn-act-seniority').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const item = this.quotasList.find(x => x.MaQuyPhepNam === btn.dataset.id);
        if (item) this.openAdjustSeniorityModal(item);
      });
    });

    wrap.querySelectorAll('.btn-act-carryover').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const item = this.quotasList.find(x => x.MaQuyPhepNam === btn.dataset.id);
        if (item) this.openAdjustCarryoverModal(item);
      });
    });

    wrap.querySelectorAll('.btn-act-logs').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const item = this.quotasList.find(x => x.MaQuyPhepNam === btn.dataset.id);
        if (item) this.openLogsModal(item);
      });
    });
  },

  /* ==================== 1. MODAL CHI TIẾT (CHỈ XEM) ==================== */
  openDetailModal(item) {
    document.getElementById('modal-lq-title').textContent = `Chi tiết quỹ phép năm — ${item.MaQuyPhepNam}`;
    const body = document.getElementById('modal-lq-body');

    body.innerHTML = `
      <div class="modern-form">
        <div class="form-section">
          <div class="form-section-title"><i class="fa-solid fa-circle-info"></i> Thông tin quỹ phép năm (Chỉ xem)</div>
          <div class="form-grid-2">
            <div class="form-group">
              <label>Mã quỹ phép năm</label>
              <input type="text" value="${Utils.escapeHTML(item.MaQuyPhepNam)}" disabled />
            </div>
            <div class="form-group">
              <label>Năm áp dụng</label>
              <input type="text" value="${item.NamApDung}" disabled />
            </div>
            <div class="form-group" style="grid-column: 1 / -1;">
              <label>Nhân viên</label>
              <input type="text" value="${Utils.escapeHTML(item.HoTenNhanVien + ' (' + item.MaNhanVien + ')')}" disabled />
            </div>
            <div class="form-group">
              <label>Tổng số ngày phép được cấp</label>
              <input type="text" value="${item.TongSoNgayPhepDuocCap} ngày" disabled />
            </div>
            <div class="form-group">
              <label>Phép thâm niên được cộng thêm</label>
              <input type="text" value="${item.PhepThamNienDuocCongThem} ngày" disabled />
            </div>
            <div class="form-group">
              <label>Số ngày phép tồn từ năm trước</label>
              <input type="text" value="${item.SoNgayPhepTonTuNamTruoc} ngày" disabled />
            </div>
            <div class="form-group">
              <label>Ngày hết hạn phép tồn</label>
              <input type="text" value="${Utils.escapeHTML(item.NgayHetHanPhepTon || 'Chưa có')}" disabled />
            </div>
            <div class="form-group">
              <label>Số ngày đã nghỉ</label>
              <input type="text" value="${item.SoNgayDaNghi} ngày" disabled />
            </div>
            <div class="form-group">
              <label>Số ngày chờ duyệt</label>
              <input type="text" value="${item.SoNgayChoDuyet} ngày" disabled />
            </div>
            <div class="form-group" style="grid-column: 1 / -1; margin-bottom:0;">
              <label>Thời điểm cập nhật gần nhất</label>
              <input type="text" value="${Utils.escapeHTML(item.ThoiDiemCapNhat || '—')}" disabled />
            </div>
          </div>
        </div>
        <div class="modal-actions">
          <button type="button" class="btn btn-secondary close-modal" data-target="modal-leave-quota">Đóng</button>
        </div>
      </div>
    `;

    this.bindCloseButtons();
    document.getElementById('modal-leave-quota').classList.remove('hidden');
  },

  /* ==================== 2. MODAL THÊM MỚI QUỸ PHÉP NĂM ==================== */
  openCreateModal() {
    document.getElementById('modal-lq-title').textContent = 'Thêm mới quỹ phép năm';
    const body = document.getElementById('modal-lq-body');

    const curYear = new Date().getFullYear();
    const yearOptions = [];
    for (let y = curYear - 3; y <= curYear + 3; y++) {
      yearOptions.push(y);
    }

    body.innerHTML = `
      <form id="form-create-lq" class="modern-form">
        <div class="form-section">
          <div class="form-section-title"><i class="fa-solid fa-calendar-plus"></i> Khởi tạo quỹ phép</div>
          <div class="form-grid-2">
            <div class="form-group">
              <label>Mã quỹ phép năm</label>
              <input type="text" value="Tự động sinh (QPNxxxxx)" disabled />
            </div>
            <div class="form-group">
              <label>Năm áp dụng <span class="required">*</span></label>
              <select id="lq-create-year" required>
                ${yearOptions.map(y => `<option value="${y}" ${y === curYear ? 'selected' : ''}>Năm ${y}</option>`).join('')}
              </select>
            </div>
            <div class="form-group" style="grid-column: 1 / -1; margin-bottom:0;">
              <label>Nhân viên (Đang hoạt động) <span class="required">*</span></label>
              <div class="combo-wrapper" id="combo-lq-emp"></div>
            </div>
          </div>
        </div>

        <div class="modal-actions">
          <button type="button" class="btn btn-secondary close-modal" data-target="modal-leave-quota">Huỷ</button>
          <button type="submit" class="btn btn-primary"><i class="fa-solid fa-plus"></i> Tạo quỹ phép năm</button>
        </div>
      </form>
    `;

    this.initActiveEmployeeCombo();
    this.bindCloseButtons();

    document.getElementById('form-create-lq').addEventListener('submit', async (e) => {
      e.preventDefault();
      const maNV = document.getElementById('lq-create-emp-id').value;
      const namApDung = Number(document.getElementById('lq-create-year').value);

      if (!maNV) {
        return Utils.showToast('Vui lòng chọn Nhân viên từ danh sách gợi ý.', 'warning');
      }

      const isDuplicate = this.quotasList.some(q => q.MaNhanVien === maNV && q.NamApDung === namApDung);
      if (isDuplicate) {
        return Utils.showToast(`Cảnh báo: Nhân viên ${maNV} đã có quỹ phép cho năm ${namApDung}. Không thể tạo mới!`, 'warning');
      }

      const res = await API.call('createLeaveQuota', {
        MaNhanVien: maNV,
        NamApDung: namApDung
      }, { overlay: true, loadingText: 'Đang tạo quỹ phép năm...' });

      if (res && res.success) {
        Utils.showToast(res.message, 'success');
        document.getElementById('modal-leave-quota').classList.add('hidden');
        this.expandedYears.add(namApDung);
        await this.loadData(true);
      } else if (res) {
        Utils.showToast(res.message, 'warning');
      }
    });

    document.getElementById('modal-leave-quota').classList.remove('hidden');
  },

  initActiveEmployeeCombo() {
    const wrapper = document.getElementById('combo-lq-emp');
    if (!wrapper) return;

    const items = this.activeEmployees.map(emp => ({
      value: emp.MaNhanVien,
      label: `${emp.HoTenNhanVien} (${emp.MaNhanVien})`,
      sub: emp.Email
    }));

    wrapper.innerHTML = `
      <input type="text" class="combo-input" placeholder="Gõ tên hoặc mã nhân viên đang hoạt động..." autocomplete="off" />
      <input type="hidden" id="lq-create-emp-id" value="" />
      <i class="fa-solid fa-chevron-down combo-chevron"></i>
      <div class="combo-dropdown hidden"></div>
    `;

    const textInput = wrapper.querySelector('.combo-input');
    const hiddenInput = wrapper.querySelector('#lq-create-emp-id');
    const dropdown = wrapper.querySelector('.combo-dropdown');

    const renderOptions = (query = '') => {
      const q = this.normalizeText(query);
      const matched = items.filter(it =>
        !q || this.normalizeText(it.label).includes(q) || this.normalizeText(it.sub || '').includes(q)
      );

      if (!matched.length) {
        dropdown.innerHTML = `<div class="combo-empty">Không tìm thấy nhân viên đang hoạt động phù hợp</div>`;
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
        if (!hiddenInput.value) textInput.value = '';
      }, 150);
    });
  },

  /* ==================== 3. MODAL CẬP NHẬT NGÀY PHÉP NĂM ==================== */
  openAdjustAnnualModal(item) {
    document.getElementById('modal-lq-title').textContent = `Cập nhật ngày phép năm — ${item.HoTenNhanVien}`;
    const body = document.getElementById('modal-lq-body');

    body.innerHTML = `
      <form id="form-adjust-annual" class="modern-form">
        <div class="status-bar-box" style="margin-bottom:0;">
          <div>
            <div style="font-size:12px;color:#64748b;">Nhân viên / Năm áp dụng</div>
            <strong>${Utils.escapeHTML(item.HoTenNhanVien)} (${Utils.escapeHTML(item.MaNhanVien)}) — Năm ${item.NamApDung}</strong>
          </div>
          <div style="text-align:right;">
            <div style="font-size:12px;color:#64748b;">Phép năm hiện tại</div>
            <strong style="font-size:18px;color:#2563eb;">${item.TongSoNgayPhepDuocCap} ngày</strong>
          </div>
        </div>

        <div class="form-section">
          <div class="form-group">
            <label>Số ngày phép cập nhật (nhập số dương để cộng, số âm để trừ, khác 0) <span class="required">*</span></label>
            <input type="number" id="adj-annual-days" step="0.5" placeholder="VD: 1 hoặc -0.5" required />
          </div>
          <div class="form-group" style="margin-bottom:0;">
            <label>Diễn giải (lưu vào lịch sử biến động) <span class="required">*</span></label>
            <textarea id="adj-annual-note" rows="3" placeholder="VD: Cộng phép định kỳ tháng 12/2026..." required></textarea>
          </div>
        </div>

        <div class="modal-actions">
          <button type="button" class="btn btn-secondary close-modal" data-target="modal-leave-quota">Huỷ</button>
          <button type="submit" class="btn btn-primary"><i class="fa-solid fa-check"></i> Cập nhật</button>
        </div>
      </form>
    `;

    this.bindCloseButtons();

    document.getElementById('form-adjust-annual').addEventListener('submit', async (e) => {
      e.preventDefault();
      const rawVal = document.getElementById('adj-annual-days').value.trim();
      const soNgay = Number(rawVal);
      const dienGiai = document.getElementById('adj-annual-note').value.trim();

      if (rawVal === '' || isNaN(soNgay) || soNgay === 0) {
        return Utils.showToast('Số ngày phép cập nhật phải khác 0 và không được để trống.', 'warning');
      }
      if (!dienGiai) {
        return Utils.showToast('Vui lòng nhập Diễn giải.', 'warning');
      }

      const res = await API.call('adjustAnnualLeave', {
        MaQuyPhepNam: item.MaQuyPhepNam,
        soNgay,
        dienGiai
      }, { overlay: true, loadingText: 'Đang cập nhật ngày phép năm & ghi lịch sử...' });

      if (res && res.success) {
        Utils.showToast(res.message, 'success');
        document.getElementById('modal-leave-quota').classList.add('hidden');
        if (typeof LeaveRequestsModule !== 'undefined') LeaveRequestsModule.clearCache();
        await this.loadData(true);
      } else if (res) {
        Utils.showToast(res.message, 'error');
      }
    });

    document.getElementById('modal-leave-quota').classList.remove('hidden');
  },

  /* ==================== 4. MODAL CẬP NHẬT PHÉP THÂM NIÊN (ĐÃ BỎ NGÀY HẾT HẠN) ==================== */
  openAdjustSeniorityModal(item) {
    document.getElementById('modal-lq-title').textContent = `Cập nhật phép thâm niên — ${item.HoTenNhanVien}`;
    const body = document.getElementById('modal-lq-body');

    body.innerHTML = `
      <form id="form-adjust-seniority" class="modern-form">
        <div class="status-bar-box" style="margin-bottom:0;">
          <div>
            <div style="font-size:12px;color:#64748b;">Nhân viên / Năm áp dụng</div>
            <strong>${Utils.escapeHTML(item.HoTenNhanVien)} (${Utils.escapeHTML(item.MaNhanVien)}) — Năm ${item.NamApDung}</strong>
          </div>
          <div style="text-align:right;">
            <div style="font-size:12px;color:#64748b;">Phép thâm niên hiện tại</div>
            <strong style="font-size:18px;color:#059669;">${item.PhepThamNienDuocCongThem} ngày</strong>
          </div>
        </div>

        <div class="form-section">
          <div class="form-group">
            <label>Số ngày phép thâm niên cập nhật (nhập số dương để cộng, số âm để trừ, khác 0) <span class="required">*</span></label>
            <input type="number" id="adj-sen-days" step="0.5" placeholder="VD: 1 hoặc -1" required />
          </div>
          <div class="form-group" style="margin-bottom:0;">
            <label>Diễn giải (lưu vào lịch sử biến động) <span class="required">*</span></label>
            <textarea id="adj-sen-note" rows="3" placeholder="VD: Cộng phép thâm niên đủ 5 năm làm việc..." required></textarea>
          </div>
        </div>

        <div class="modal-actions">
          <button type="button" class="btn btn-secondary close-modal" data-target="modal-leave-quota">Huỷ</button>
          <button type="submit" class="btn btn-success"><i class="fa-solid fa-check"></i> Cập nhật</button>
        </div>
      </form>
    `;

    this.bindCloseButtons();

    document.getElementById('form-adjust-seniority').addEventListener('submit', async (e) => {
      e.preventDefault();
      const rawVal = document.getElementById('adj-sen-days').value.trim();
      const soNgay = Number(rawVal);
      const dienGiai = document.getElementById('adj-sen-note').value.trim();

      if (rawVal === '' || isNaN(soNgay) || soNgay === 0) {
        return Utils.showToast('Số ngày phép thâm niên cập nhật phải khác 0 và không được để trống.', 'warning');
      }
      if (!dienGiai) {
        return Utils.showToast('Vui lòng nhập Diễn giải.', 'warning');
      }

      const res = await API.call('adjustSeniorityLeave', {
        MaQuyPhepNam: item.MaQuyPhepNam,
        soNgay,
        dienGiai
      }, { overlay: true, loadingText: 'Đang cập nhật phép thâm niên & ghi lịch sử...' });

      if (res && res.success) {
        Utils.showToast(res.message, 'success');
        document.getElementById('modal-leave-quota').classList.add('hidden');
        if (typeof LeaveRequestsModule !== 'undefined') LeaveRequestsModule.clearCache();
        await this.loadData(true);
      } else if (res) {
        Utils.showToast(res.message, 'error');
      }
    });

    document.getElementById('modal-leave-quota').classList.remove('hidden');
  },

  /* ==================== 5. MODAL CẬP NHẬT PHÉP TỒN NĂM TRƯỚC ==================== */
  openAdjustCarryoverModal(item) {
    document.getElementById('modal-lq-title').textContent = `Cập nhật phép tồn năm trước — ${item.HoTenNhanVien}`;
    const body = document.getElementById('modal-lq-body');

    body.innerHTML = `
      <form id="form-adjust-carryover" class="modern-form">
        <div class="status-bar-box" style="margin-bottom:0;">
          <div>
            <div style="font-size:12px;color:#64748b;">Nhân viên / Năm áp dụng</div>
            <strong>${Utils.escapeHTML(item.HoTenNhanVien)} (${Utils.escapeHTML(item.MaNhanVien)}) — Năm ${item.NamApDung}</strong>
          </div>
          <div style="text-align:right;">
            <div style="font-size:12px;color:#64748b;">Phép tồn hiện tại</div>
            <strong style="font-size:18px;color:#2563eb;">${item.SoNgayPhepTonTuNamTruoc} ngày</strong>
          </div>
        </div>

        <div class="form-section">
          <div class="form-grid-2">
            <div class="form-group">
              <label>Số ngày phép tồn cập nhật (khác 0) <span class="required">*</span></label>
              <input type="number" id="adj-co-days" step="0.5" placeholder="VD: 2 hoặc -1" required />
            </div>
            <div class="form-group">
              <label>Ngày hết hạn phép tồn <span class="required">*</span></label>
              <input type="date" id="adj-co-expire" value="${Utils.vnDateToISO(item.NgayHetHanPhepTon)}" required />
            </div>
          </div>
          <div class="form-group" style="margin-bottom:0;">
            <label>Diễn giải (lưu vào lịch sử biến động) <span class="required">*</span></label>
            <textarea id="adj-co-note" rows="3" placeholder="VD: Kết chuyển phép tồn năm trước sang năm mới..." required></textarea>
          </div>
        </div>

        <div class="modal-actions">
          <button type="button" class="btn btn-secondary close-modal" data-target="modal-leave-quota">Huỷ</button>
          <button type="submit" class="btn btn-primary"><i class="fa-solid fa-check"></i> Cập nhật</button>
        </div>
      </form>
    `;

    this.bindCloseButtons();

    document.getElementById('form-adjust-carryover').addEventListener('submit', async (e) => {
      e.preventDefault();
      const rawVal = document.getElementById('adj-co-days').value.trim();
      const soNgay = Number(rawVal);
      const expireISO = document.getElementById('adj-co-expire').value;
      const dienGiai = document.getElementById('adj-co-note').value.trim();

      if (rawVal === '' || isNaN(soNgay) || soNgay === 0) {
        return Utils.showToast('Số ngày phép tồn cập nhật phải khác 0 và không được để trống.', 'warning');
      }
      if (!expireISO) {
        return Utils.showToast('Vui lòng chọn Ngày hết hạn phép tồn.', 'warning');
      }
      if (!dienGiai) {
        return Utils.showToast('Vui lòng nhập Diễn giải.', 'warning');
      }

      const res = await API.call('adjustCarryoverLeave', {
        MaQuyPhepNam: item.MaQuyPhepNam,
        soNgay,
        ngayHetHanPhepTon: Utils.isoToVNDate(expireISO),
        dienGiai
      }, { overlay: true, loadingText: 'Đang cập nhật phép tồn & ghi lịch sử...' });

      if (res && res.success) {
        Utils.showToast(res.message, 'success');
        document.getElementById('modal-leave-quota').classList.add('hidden');
        if (typeof LeaveRequestsModule !== 'undefined') LeaveRequestsModule.clearCache();
        await this.loadData(true);
      } else if (res) {
        Utils.showToast(res.message, 'error');
      }
    });

    document.getElementById('modal-leave-quota').classList.remove('hidden');
  },

  /* ==================== 6. MODAL XEM LỊCH SỬ (PHÂN TRANG 20 DÒNG + TÌM KIẾM) ==================== */
  async openLogsModal(item) {
    document.getElementById('modal-lq-logs-title').textContent = `Lịch sử quỹ phép — ${item.HoTenNhanVien} (${item.MaNhanVien}) — Năm ${item.NamApDung}`;
    const body = document.getElementById('modal-lq-logs-body');

    body.innerHTML = `
      <div style="padding:32px;text-align:center;color:#64748b;">
        <i class="fa-solid fa-circle-notch fa-spin" style="font-size:22px;color:#2563eb;margin-bottom:10px;display:block;"></i>
        Đang tải lịch sử biến động quỹ phép...
      </div>
    `;
    this.bindCloseButtons();
    document.getElementById('modal-quota-logs').classList.remove('hidden');

    const res = await API.call('getLeaveQuotaLogs', {
      MaNhanVien: item.MaNhanVien,
      NamApDung: item.NamApDung
    });

    if (!res || !res.success) {
      body.innerHTML = `<div class="empty-state-box">Không thể tải lịch sử biến động.</div>`;
      return;
    }

    this.currentLogs = res.data || [];
    this.logsPage = 1;

    body.innerHTML = `
      <div class="card-panel">
        <div class="panel-toolbar" style="padding:14px 16px;">
          <div class="search-box" style="max-width:460px;">
            <i class="fa-solid fa-magnifying-glass"></i>
            <input type="text" id="lq-logs-search" placeholder="Tìm theo Mã đơn, Số ngày, Loại biến động, Diễn giải, Người thực hiện..." />
          </div>
          <span id="lq-logs-total" style="font-size:13px;font-weight:600;color:#475569;"></span>
        </div>

        <div class="table-responsive">
          <table class="data-table">
            <thead>
              <tr>
                <th>Mã Log</th>
                <th>Mã NV</th>
                <th>Mã đơn nghỉ phép</th>
                <th style="text-align:center;">Số ngày</th>
                <th>Loại biến động</th>
                <th>Diễn giải</th>
                <th>Người thực hiện</th>
                <th>Thời điểm thực hiện</th>
              </tr>
            </thead>
            <tbody id="lq-logs-tbody"></tbody>
          </table>
        </div>

        <div id="lq-logs-pagination" class="pagination-bar"></div>
      </div>
    `;

    document.getElementById('lq-logs-search').addEventListener('input', () => {
      this.logsPage = 1;
      this.renderLogsTable();
    });

    this.renderLogsTable();
  },

  renderLogsTable() {
    const kw = this.normalizeText(document.getElementById('lq-logs-search')?.value || '');
    const filtered = this.currentLogs.filter(l => {
      if (!kw) return true;
      return (
        this.normalizeText(l.MaDonXinNghiPhep).includes(kw) ||
        this.normalizeText(String(l.SoNgayBienDong)).includes(kw) ||
        this.normalizeText(l.LoaiBienDong).includes(kw) ||
        this.normalizeText(l.DienGiai).includes(kw) ||
        this.normalizeText(l.NguoiThucHien).includes(kw) ||
        this.normalizeText(l.TenNguoiThucHien).includes(kw)
      );
    });

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / this.LOGS_PAGE_SIZE));
    if (this.logsPage > totalPages) this.logsPage = totalPages;

    const start = (this.logsPage - 1) * this.LOGS_PAGE_SIZE;
    const pageRows = filtered.slice(start, start + this.LOGS_PAGE_SIZE);

    document.getElementById('lq-logs-total').textContent = `Tổng cộng: ${total} bản ghi`;

    const tbody = document.getElementById('lq-logs-tbody');
    if (!pageRows.length) {
      tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;color:#64748b;padding:24px;">Không có dữ liệu lịch sử phù hợp.</td></tr>`;
    } else {
      tbody.innerHTML = pageRows.map(l => {
        const deltaClass = l.SoNgayBienDong > 0 ? 'delta-pos' : (l.SoNgayBienDong < 0 ? 'delta-neg' : '');
        const deltaText = l.SoNgayBienDong > 0 ? `+${l.SoNgayBienDong}` : `${l.SoNgayBienDong}`;
        return `
          <tr>
            <td style="font-size:12px;font-family:monospace;">${Utils.escapeHTML(l.MaQuyPhepNamLogs)}</td>
            <td><strong>${Utils.escapeHTML(l.MaNhanVien)}</strong></td>
            <td>${Utils.escapeHTML(l.MaDonXinNghiPhep || '—')}</td>
            <td style="text-align:center;"><span class="${deltaClass}">${deltaText}</span></td>
            <td><span class="badge badge-draft">${Utils.escapeHTML(l.LoaiBienDong)}</span></td>
            <td>${Utils.escapeHTML(l.DienGiai || '—')}</td>
            <td>${Utils.escapeHTML(l.NguoiThucHien)}${l.TenNguoiThucHien && l.TenNguoiThucHien !== l.NguoiThucHien ? ` <span style="font-size:11.5px;color:#64748b;">(${Utils.escapeHTML(l.TenNguoiThucHien)})</span>` : ''}</td>
            <td style="font-size:12px;white-space:nowrap;">${Utils.escapeHTML(l.ThoiDiemThucHien)}</td>
          </tr>
        `;
      }).join('');
    }

    const pagBar = document.getElementById('lq-logs-pagination');
    pagBar.innerHTML = `
      <div>Trang <strong>${this.logsPage}</strong> / ${totalPages} (Hiển thị ${pageRows.length} / ${total} dòng)</div>
      <div class="pagination-controls">
        <button type="button" id="lq-pg-prev" class="btn btn-outline btn-xs" ${this.logsPage <= 1 ? 'disabled' : ''}>
          <i class="fa-solid fa-chevron-left"></i> Trước
        </button>
        <button type="button" id="lq-pg-next" class="btn btn-outline btn-xs" ${this.logsPage >= totalPages ? 'disabled' : ''}>
          Sau <i class="fa-solid fa-chevron-right"></i>
        </button>
      </div>
    `;

    document.getElementById('lq-pg-prev').addEventListener('click', () => {
      if (this.logsPage > 1) { this.logsPage--; this.renderLogsTable(); }
    });
    document.getElementById('lq-pg-next').addEventListener('click', () => {
      if (this.logsPage < totalPages) { this.logsPage++; this.renderLogsTable(); }
    });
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