const ExpenseSettingsModule = {
  groups: [],
  details: [],
  expandedGroups: new Set(),
  _cacheTime: 0,
  CACHE_TTL_MS: 60 * 1000,

  clearCache() {
    this.groups = [];
    this.details = [];
    this.expandedGroups.clear();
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

  async render(forceRefresh = false) {
    const container = document.getElementById('main-content');
    container.innerHTML = `
      <div class="card-panel">
        <div class="panel-toolbar">
          <div style="display:flex;gap:10px;flex-wrap:wrap;flex:1;">
            <div class="search-box">
              <i class="fa-solid fa-magnifying-glass"></i>
              <input type="text" id="es-search-input" placeholder="Tìm theo Mã nhóm, Tên nhóm, Mã/Tên chi phí chi tiết..." />
            </div>
            <select id="es-status-filter" style="width:auto;min-width:170px;">
              <option value="">Tất cả trạng thái</option>
              <option value="Đang sử dụng">Đang sử dụng</option>
              <option value="Ngừng sử dụng">Ngừng sử dụng</option>
            </select>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button id="btn-refresh-es" class="btn btn-outline">
              <i class="fa-solid fa-rotate"></i> Làm mới
            </button>
            <button id="btn-open-create-group" class="btn btn-primary">
              <i class="fa-solid fa-folder-plus"></i> Tạo nhóm chi phí
            </button>
          </div>
        </div>

        <div id="es-grouped-container" class="contracts-grouped-container">
          <div class="empty-state-box">
            <i class="fa-solid fa-circle-notch fa-spin" style="font-size:22px;color:#2563eb;margin-bottom:10px;display:block;"></i>
            Đang tải danh sách nhóm chi phí...
          </div>
        </div>
      </div>
    `;

    const applyFilter = () => {
      const kw = document.getElementById('es-search-input')?.value || '';
      const st = document.getElementById('es-status-filter')?.value || '';
      this.renderGroupedList(kw, st);
    };

    document.getElementById('es-search-input').addEventListener('input', applyFilter);
    document.getElementById('es-status-filter').addEventListener('change', applyFilter);
    document.getElementById('btn-refresh-es').addEventListener('click', () => this.loadData(true));
    document.getElementById('btn-open-create-group').addEventListener('click', () => this.openGroupModal(null));

    await this.loadData(forceRefresh);
  },

  async loadData(forceRefresh = false) {
    const isCacheValid = !forceRefresh && this._cacheTime > 0 && (Date.now() - this._cacheTime < this.CACHE_TTL_MS);
    if (isCacheValid) {
      this.renderGroupedList(
        document.getElementById('es-search-input')?.value || '',
        document.getElementById('es-status-filter')?.value || ''
      );
      return;
    }

    const res = await API.call('getExpenseSettings');
    if (App.currentPage !== 'expense-settings') return;

    if (res && res.success) {
      this.groups = res.data.groups || [];
      this.details = res.data.details || [];
      this._cacheTime = Date.now();
      // Mặc định mở sẵn các nhóm lần đầu tải nếu chưa mở nhóm nào
      if (this.expandedGroups.size === 0) {
        this.groups.forEach(g => this.expandedGroups.add(g.MaNhomChiPhi));
      }
      this.renderGroupedList(
        document.getElementById('es-search-input')?.value || '',
        document.getElementById('es-status-filter')?.value || ''
      );
    }
  },

  renderGroupedList(keyword = '', statusFilter = '') {
    const wrap = document.getElementById('es-grouped-container');
    if (!wrap) return;

    const q = this.normalizeText(keyword);
    const isSearching = Boolean(q || statusFilter);

    const visibleGroups = this.groups.filter(g => {
      const childList = this.details.filter(d => d.MaNhomChiPhi === g.MaNhomChiPhi);
      const groupMatchText = !q ||
        this.normalizeText(g.MaNhomChiPhi).includes(q) ||
        this.normalizeText(g.TenNhomChiPhi).includes(q);
      const childMatchText = childList.some(d =>
        this.normalizeText(d.MaNhomChiPhiChiTiet).includes(q) ||
        this.normalizeText(d.TenNhomChiPhiChiTiet).includes(q)
      );

      const groupMatchStatus = !statusFilter || g.TrangThai === statusFilter;
      const childMatchStatus = childList.some(d => d.TrangThai === statusFilter);

      return (groupMatchText || childMatchText) && (groupMatchStatus || childMatchStatus);
    });

    if (!visibleGroups.length) {
      wrap.innerHTML = `<div class="empty-state-box">Không có nhóm chi phí nào phù hợp.</div>`;
      return;
    }

    wrap.innerHTML = visibleGroups.map(g => {
      let children = this.details.filter(d => d.MaNhomChiPhi === g.MaNhomChiPhi);
      if (statusFilter) {
        const groupMatchStatus = g.TrangThai === statusFilter;
        if (!groupMatchStatus) {
          children = children.filter(d => d.TrangThai === statusFilter);
        }
      }

      const isOpen = isSearching || this.expandedGroups.has(g.MaNhomChiPhi);

      return `
        <div class="emp-group-card ${isOpen ? 'expanded' : ''}" data-group-id="${Utils.escapeHTML(g.MaNhomChiPhi)}">
          <div class="emp-group-header" role="button" tabindex="0">
            <div class="emp-group-left">
              <span class="code-tag" style="font-size:12.5px;padding:4px 9px;">${Utils.escapeHTML(g.MaNhomChiPhi)}</span>
              <div>
                <div class="emp-group-name">${Utils.escapeHTML(g.TenNhomChiPhi)}</div>
                <div class="emp-group-code">${children.length} chi phí chi tiết</div>
              </div>
            </div>
            <div class="emp-group-right">
              ${this.renderStatusBadge(g.TrangThai)}
              <button type="button" class="btn btn-soft-primary btn-xs btn-add-detail" data-group-id="${Utils.escapeHTML(g.MaNhomChiPhi)}" title="Thêm chi phí chi tiết vào nhóm này">
                <i class="fa-solid fa-plus"></i> Thêm chi tiết
              </button>
              <button type="button" class="btn btn-outline btn-xs btn-edit-group" data-group-id="${Utils.escapeHTML(g.MaNhomChiPhi)}" title="Xem chi tiết / Sửa nhóm chi phí">
                <i class="fa-regular fa-pen-to-square"></i> Chi tiết
              </button>
              <i class="fa-solid fa-chevron-down emp-chevron"></i>
            </div>
          </div>

          <div class="emp-group-body">
            <div class="table-responsive">
              <table class="data-table sub-table">
                <thead>
                  <tr>
                    <th style="width:150px;">Mã chi tiết</th>
                    <th>Tên chi phí chi tiết</th>
                    <th style="width:170px;">Trạng thái</th>
                  </tr>
                </thead>
                <tbody>
                  ${children.length ? children.map(d => `
                    <tr data-detail-id="${Utils.escapeHTML(d.MaNhomChiPhiChiTiet)}">
                      <td><span class="code-tag">${Utils.escapeHTML(d.MaNhomChiPhiChiTiet)}</span></td>
                      <td><strong style="color:#0f172a;">${Utils.escapeHTML(d.TenNhomChiPhiChiTiet)}</strong></td>
                      <td>${this.renderStatusBadge(d.TrangThai)}</td>
                    </tr>
                  `).join('') : `
                    <tr>
                      <td colspan="3" style="text-align:center;color:#94a3b8;padding:18px;font-size:13px;">
                        Chưa có chi phí chi tiết nào. Bấm nút <strong>+ Thêm chi tiết</strong> để tạo mới.
                      </td>
                    </tr>
                  `}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      `;
    }).join('');

    // Đóng/mở nhóm
    wrap.querySelectorAll('.emp-group-header').forEach(header => {
      header.addEventListener('click', () => {
        const card = header.closest('.emp-group-card');
        const gid = card.dataset.groupId;
        const willOpen = !card.classList.contains('expanded');
        card.classList.toggle('expanded', willOpen);
        if (willOpen) this.expandedGroups.add(gid);
        else this.expandedGroups.delete(gid);
      });
    });

    // Nút + Thêm chi tiết
    wrap.querySelectorAll('.btn-add-detail').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const group = this.groups.find(x => x.MaNhomChiPhi === btn.dataset.groupId);
        if (group) this.openDetailModal(null, group);
      });
    });

    // Nút Chi tiết / Sửa nhóm
    wrap.querySelectorAll('.btn-edit-group').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const group = this.groups.find(x => x.MaNhomChiPhi === btn.dataset.groupId);
        if (group) this.openGroupModal(group);
      });
    });

    // Click dòng chi phí chi tiết -> mở modal sửa/xoá
    wrap.querySelectorAll('tr[data-detail-id]').forEach(tr => {
      tr.addEventListener('click', (e) => {
        e.stopPropagation();
        const detail = this.details.find(x => x.MaNhomChiPhiChiTiet === tr.dataset.detailId);
        if (detail) {
          const parentGroup = this.groups.find(g => g.MaNhomChiPhi === detail.MaNhomChiPhi);
          this.openDetailModal(detail, parentGroup);
        }
      });
    });
  },

  /* ==================== MODAL NHÓM CHI PHÍ (TẠO / XEM & SỬA / XOÁ) ==================== */
  openGroupModal(group = null) {
    const isEdit = Boolean(group);
    document.getElementById('modal-es-title').textContent = isEdit
      ? `Chi tiết Nhóm chi phí — ${group.MaNhomChiPhi}`
      : 'Tạo mới Nhóm chi phí';

    const wasActive = isEdit ? group.TrangThai === 'Đang sử dụng' : true;
    const body = document.getElementById('modal-es-body');

    body.innerHTML = `
      <form id="form-expense-group" class="modern-form">
        <div class="form-section">
          <div class="form-section-title"><i class="fa-solid fa-layer-group"></i> Thông tin Nhóm chi phí</div>
          <div class="form-grid-2">
            <div class="form-group">
              <label>Mã nhóm chi phí</label>
              <input type="text" value="${isEdit ? Utils.escapeHTML(group.MaNhomChiPhi) : 'Tự động sinh (NPxxxx)'}" disabled />
            </div>
            <div class="form-group">
              <label>Tên nhóm chi phí <span class="required">*</span></label>
              <input type="text" id="es-group-name" value="${isEdit ? Utils.escapeHTML(group.TenNhomChiPhi) : ''}" placeholder="VD: Chi phí văn phòng phẩm" required />
            </div>
          </div>

          <div class="form-group" style="margin-bottom:0;">
            <label>Trạng thái sử dụng</label>
            <div class="toggle-switch-row">
              <div>
                <strong id="es-group-status-label" style="color:${wasActive ? '#15803d' : '#475569'};">
                  ${wasActive ? 'Đang sử dụng' : 'Ngừng sử dụng'}
                </strong>
                <div style="font-size:12px;color:#64748b;">Khi tắt sang Ngừng sử dụng, toàn bộ chi phí chi tiết thuộc nhóm này cũng sẽ ngừng sử dụng.</div>
              </div>
              <label class="switch">
                <input type="checkbox" id="es-group-status" ${wasActive ? 'checked' : ''} />
                <span class="switch-slider"></span>
              </label>
            </div>
          </div>
        </div>

        <div class="modal-actions" style="justify-content: ${isEdit ? 'space-between' : 'flex-end'}; flex-wrap: wrap;">
          ${isEdit ? `
            <button type="button" id="btn-delete-group" class="btn btn-soft-danger">
              <i class="fa-solid fa-trash-can"></i> Xoá nhóm chi phí
            </button>
          ` : ''}
          <div style="display:flex;gap:10px;">
            <button type="button" class="btn btn-secondary close-modal" data-target="modal-expense-settings">Đóng</button>
            <button type="submit" class="btn btn-primary">
              <i class="fa-solid fa-floppy-disk"></i> ${isEdit ? 'Lưu thay đổi' : 'Tạo nhóm chi phí'}
            </button>
          </div>
        </div>
      </form>
    `;

    this.bindCloseButtons();

    const statusToggle = document.getElementById('es-group-status');
    const statusLabel = document.getElementById('es-group-status-label');
    statusToggle.addEventListener('change', () => {
      statusLabel.textContent = statusToggle.checked ? 'Đang sử dụng' : 'Ngừng sử dụng';
      statusLabel.style.color = statusToggle.checked ? '#15803d' : '#475569';
    });

    // Xoá Nhóm chi phí
    const btnDelete = document.getElementById('btn-delete-group');
    if (btnDelete && isEdit) {
      btnDelete.addEventListener('click', async () => {
        const ok = await Utils.confirm({
          title: 'Xác nhận xoá Nhóm chi phí',
          message: `Bạn có chắc chắn muốn xoá nhóm chi phí ${group.MaNhomChiPhi} (${group.TenNhomChiPhi})? Hệ thống sẽ kiểm tra xem nhóm có chi phí chi tiết con hay không.`,
          confirmText: 'Xoá nhóm',
          cancelText: 'Huỷ bỏ',
          type: 'danger'
        });
        if (!ok) return;

        const res = await API.call('deleteExpenseGroup', {
          MaNhomChiPhi: group.MaNhomChiPhi
        }, { overlay: true, loadingText: 'Đang kiểm tra ràng buộc và xoá...' });

        if (res && res.success) {
          Utils.showToast(res.message, 'success');
          document.getElementById('modal-expense-settings').classList.add('hidden');
          await this.loadData(true);
        } else if (res) {
          Utils.showToast(res.message, 'warning');
        }
      });
    }

    // Lưu Tạo mới / Chỉnh sửa Nhóm chi phí
    document.getElementById('form-expense-group').addEventListener('submit', async (e) => {
      e.preventDefault();
      const tenNhom = document.getElementById('es-group-name').value.trim();
      const isNowActive = statusToggle.checked;

      if (!tenNhom) {
        return Utils.showToast('Vui lòng nhập Tên nhóm chi phí.', 'warning');
      }

      // Nếu đang sửa và chuyển từ Đang sử dụng -> Ngừng sử dụng -> xác nhận trước khi tắt đồng loạt con
      if (isEdit && wasActive && !isNowActive) {
        const childCount = this.details.filter(d => d.MaNhomChiPhi === group.MaNhomChiPhi && d.TrangThai === 'Đang sử dụng').length;
        const ok = await Utils.confirm({
          title: 'Xác nhận Ngừng sử dụng nhóm chi phí',
          message: childCount > 0
            ? `Khi tắt nhóm chi phí ${group.MaNhomChiPhi}, toàn bộ ${childCount} chi phí chi tiết đang hoạt động thuộc nhóm này cũng sẽ chuyển sang "Ngừng sử dụng". Bạn có chắc chắn muốn tiếp tục?`
            : `Xác nhận chuyển nhóm chi phí ${group.MaNhomChiPhi} sang trạng thái "Ngừng sử dụng"?`,
          confirmText: 'Ngừng sử dụng',
          cancelText: 'Huỷ bỏ',
          type: 'warning'
        });
        if (!ok) return;
      }

      const payload = {
        MaNhomChiPhi: isEdit ? group.MaNhomChiPhi : '',
        TenNhomChiPhi: tenNhom,
        TrangThai: isNowActive ? 'Đang sử dụng' : 'Ngừng sử dụng'
      };

      const action = isEdit ? 'updateExpenseGroup' : 'createExpenseGroup';
      const res = await API.call(action, payload, {
        overlay: true,
        loadingText: isEdit ? 'Đang cập nhật nhóm chi phí...' : 'Đang tạo nhóm chi phí...'
      });

      if (res && res.success) {
        Utils.showToast(res.message, 'success');
        document.getElementById('modal-expense-settings').classList.add('hidden');
        if (!isEdit && res.data && res.data.MaNhomChiPhi) {
          this.expandedGroups.add(res.data.MaNhomChiPhi);
        }
        await this.loadData(true);
      } else if (res) {
        Utils.showToast(res.message, 'error');
      }
    });

    document.getElementById('modal-expense-settings').classList.remove('hidden');
  },

  /* ==================== MODAL CHI PHÍ CHI TIẾT (TẠO / SỬA / XOÁ) ==================== */
  openDetailModal(detail = null, parentGroup = null) {
    const isEdit = Boolean(detail);
    const maNhom = isEdit ? detail.MaNhomChiPhi : (parentGroup ? parentGroup.MaNhomChiPhi : '');
    const tenNhom = parentGroup ? parentGroup.TenNhomChiPhi : maNhom;

    document.getElementById('modal-es-title').textContent = isEdit
      ? `Chi tiết chi phí — ${detail.MaNhomChiPhiChiTiet}`
      : `Thêm chi phí chi tiết (${maNhom})`;

    const isActive = isEdit ? detail.TrangThai === 'Đang sử dụng' : true;
    const body = document.getElementById('modal-es-body');

    body.innerHTML = `
      <form id="form-expense-detail" class="modern-form">
        <div class="status-bar-box" style="margin-bottom:0;">
          <div>
            <span style="font-size:12px;color:#64748b;display:block;">Trực thuộc Nhóm chi phí</span>
            <strong>${Utils.escapeHTML(tenNhom)} (${Utils.escapeHTML(maNhom)})</strong>
          </div>
          ${parentGroup ? this.renderStatusBadge(parentGroup.TrangThai) : ''}
        </div>

        <div class="form-section">
          <div class="form-section-title"><i class="fa-solid fa-tag"></i> Thông tin Chi phí chi tiết</div>
          <div class="form-grid-2">
            <div class="form-group">
              <label>Mã chi phí chi tiết</label>
              <input type="text" value="${isEdit ? Utils.escapeHTML(detail.MaNhomChiPhiChiTiet) : 'Tự động sinh (CPxxxx)'}" disabled />
            </div>
            <div class="form-group">
              <label>Tên chi phí chi tiết <span class="required">*</span></label>
              <input type="text" id="es-detail-name" value="${isEdit ? Utils.escapeHTML(detail.TenNhomChiPhiChiTiet) : ''}" placeholder="VD: Mua giấy in A4" required />
            </div>
          </div>

          <div class="form-group" style="margin-bottom:0;">
            <label>Trạng thái sử dụng</label>
            <div class="toggle-switch-row">
              <div>
                <strong id="es-detail-status-label" style="color:${isActive ? '#15803d' : '#475569'};">
                  ${isActive ? 'Đang sử dụng' : 'Ngừng sử dụng'}
                </strong>
                <div style="font-size:12px;color:#64748b;">Bật để cho phép chọn khoản chi phí này trong Yêu cầu thanh toán.</div>
              </div>
              <label class="switch">
                <input type="checkbox" id="es-detail-status" ${isActive ? 'checked' : ''} />
                <span class="switch-slider"></span>
              </label>
            </div>
          </div>
        </div>

        <div class="modal-actions" style="justify-content: ${isEdit ? 'space-between' : 'flex-end'}; flex-wrap: wrap;">
          ${isEdit ? `
            <button type="button" id="btn-delete-detail" class="btn btn-soft-danger">
              <i class="fa-solid fa-trash-can"></i> Xoá chi phí chi tiết
            </button>
          ` : ''}
          <div style="display:flex;gap:10px;">
            <button type="button" class="btn btn-secondary close-modal" data-target="modal-expense-settings">Đóng</button>
            <button type="submit" class="btn btn-primary">
              <i class="fa-solid fa-floppy-disk"></i> ${isEdit ? 'Lưu thay đổi' : 'Tạo chi phí chi tiết'}
            </button>
          </div>
        </div>
      </form>
    `;

    this.bindCloseButtons();

    const statusToggle = document.getElementById('es-detail-status');
    const statusLabel = document.getElementById('es-detail-status-label');
    statusToggle.addEventListener('change', () => {
      statusLabel.textContent = statusToggle.checked ? 'Đang sử dụng' : 'Ngừng sử dụng';
      statusLabel.style.color = statusToggle.checked ? '#15803d' : '#475569';
    });

    // Xoá Chi phí chi tiết (có xác nhận & kiểm tra YeuCauThanhToan)
    const btnDelete = document.getElementById('btn-delete-detail');
    if (btnDelete && isEdit) {
      btnDelete.addEventListener('click', async () => {
        const ok = await Utils.confirm({
          title: 'Xác nhận xoá Chi phí chi tiết',
          message: `Bạn có chắc chắn muốn xoá chi phí chi tiết ${detail.MaNhomChiPhiChiTiet} (${detail.TenNhomChiPhiChiTiet})? Hệ thống sẽ kiểm tra xem mã này đã được sử dụng trong Yêu cầu thanh toán hay chưa.`,
          confirmText: 'Xoá chi phí',
          cancelText: 'Huỷ bỏ',
          type: 'danger'
        });
        if (!ok) return;

        const res = await API.call('deleteExpenseDetail', {
          MaNhomChiPhiChiTiet: detail.MaNhomChiPhiChiTiet
        }, { overlay: true, loadingText: 'Đang kiểm tra ràng buộc và xoá...' });

        if (res && res.success) {
          Utils.showToast(res.message, 'success');
          document.getElementById('modal-expense-settings').classList.add('hidden');
          await this.loadData(true);
        } else if (res) {
          Utils.showToast(res.message, 'warning');
        }
      });
    }

    // Lưu Tạo mới / Chỉnh sửa Chi phí chi tiết
    document.getElementById('form-expense-detail').addEventListener('submit', async (e) => {
      e.preventDefault();
      const tenChiTiet = document.getElementById('es-detail-name').value.trim();
      if (!tenChiTiet) {
        return Utils.showToast('Vui lòng nhập Tên chi phí chi tiết.', 'warning');
      }

      const payload = {
        MaNhomChiPhiChiTiet: isEdit ? detail.MaNhomChiPhiChiTiet : '',
        MaNhomChiPhi: maNhom,
        TenNhomChiPhiChiTiet: tenChiTiet,
        TrangThai: statusToggle.checked ? 'Đang sử dụng' : 'Ngừng sử dụng'
      };

      const action = isEdit ? 'updateExpenseDetail' : 'createExpenseDetail';
      const res = await API.call(action, payload, {
        overlay: true,
        loadingText: isEdit ? 'Đang cập nhật chi phí chi tiết...' : 'Đang tạo chi phí chi tiết...'
      });

      if (res && res.success) {
        Utils.showToast(res.message, 'success');
        document.getElementById('modal-expense-settings').classList.add('hidden');
        this.expandedGroups.add(maNhom);
        await this.loadData(true);
      } else if (res) {
        Utils.showToast(res.message, 'error');
      }
    });

    document.getElementById('modal-expense-settings').classList.remove('hidden');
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