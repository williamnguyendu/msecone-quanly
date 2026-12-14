const UsersModule = {
  usersList: [],
  _cacheTime: 0,
  CACHE_TTL_MS: 60 * 1000,
  cropperInstance: null,
  pendingAvatarBase64: '',
  removeAvatarFlag: false,

  clearCache() {
    this.usersList = [];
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
            <input type="text" id="user-search-input" placeholder="Tìm theo Mã NV, Họ tên, Email..." />
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button id="btn-refresh-users" class="btn btn-outline" title="Tải lại danh sách">
              <i class="fa-solid fa-rotate"></i> Làm mới
            </button>
            <button id="btn-open-create-user" class="btn btn-primary">
              <i class="fa-solid fa-user-plus"></i> Tạo mới nhân viên
            </button>
          </div>
        </div>
        <div class="table-responsive">
          <table class="data-table">
            <thead>
              <tr>
                <th>Ảnh</th>
                <th>Mã NV</th>
                <th>Họ tên nhân viên</th>
                <th>Giới tính</th>
                <th>Email</th>
                <th>Đăng nhập lần cuối</th>
                <th>Trạng thái</th>
              </tr>
            </thead>
            <tbody id="users-table-body">
              <tr><td colspan="7" style="text-align:center;color:#64748b;padding:28px;">Đang tải danh sách tài khoản...</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    `;

    document.getElementById('user-search-input').addEventListener('input', (e) => {
      this.renderTableRows(e.target.value);
    });
    document.getElementById('btn-open-create-user').addEventListener('click', () => {
      this.openCreateModal();
    });
    document.getElementById('btn-refresh-users').addEventListener('click', () => {
      this.loadUsers(true);
    });

    await this.loadUsers(forceRefresh);
  },

  async loadUsers(forceRefresh = false) {
    const isCacheValid = !forceRefresh && this.usersList.length > 0 && (Date.now() - this._cacheTime < this.CACHE_TTL_MS);
    if (isCacheValid) {
      this.renderTableRows(document.getElementById('user-search-input')?.value || '');
      return;
    }

    const res = await API.call('getUsers');
    if (App.currentPage !== 'users') return;

    if (res && res.success) {
      this.usersList = res.data || [];
      this._cacheTime = Date.now();
      this.renderTableRows(document.getElementById('user-search-input')?.value || '');
    }
  },

  renderStatusBadge(status) {
    if (status === 'Đang hoạt động') return `<span class="badge badge-active">Đang hoạt động</span>`;
    if (status === 'Tạm khoá') return `<span class="badge badge-locked">Tạm khoá</span>`;
    return `<span class="badge badge-inactive">${Utils.escapeHTML(status)}</span>`;
  },

  renderTableRows(keyword = '') {
    const tbody = document.getElementById('users-table-body');
    if (!tbody) return;

    const q = this.normalizeText(keyword);
    const filtered = this.usersList.filter(u =>
      !q ||
      this.normalizeText(u.MaNhanVien).includes(q) ||
      this.normalizeText(u.HoTenNhanVien).includes(q) ||
      this.normalizeText(u.Email).includes(q)
    );

    if (!filtered.length) {
      tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;color:#64748b;padding:24px;">Không có dữ liệu phù hợp.</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered.map(u => {
      const initial = (u.HoTenNhanVien || 'U').charAt(0).toUpperCase();
      const avatarHtml = u.HinhAnhDaiDien
        ? `<img src="${Utils.escapeHTML(u.HinhAnhDaiDien)}" class="table-avatar" alt="avatar" />`
        : `<div class="table-avatar">${initial}</div>`;

      return `
        <tr data-id="${Utils.escapeHTML(u.MaNhanVien)}">
          <td>${avatarHtml}</td>
          <td><strong>${Utils.escapeHTML(u.MaNhanVien)}</strong></td>
          <td>${Utils.escapeHTML(u.HoTenNhanVien)}</td>
          <td>${Utils.escapeHTML(u.GioiTinh)}</td>
          <td>${Utils.escapeHTML(u.Email)}</td>
          <td>${Utils.escapeHTML(u.DangNhapLanCuoi || 'Chưa đăng nhập')}</td>
          <td>${this.renderStatusBadge(u.TrangThaiHoatDong)}</td>
        </tr>
      `;
    }).join('');

    tbody.querySelectorAll('tr[data-id]').forEach(tr => {
      tr.addEventListener('click', () => {
        const user = this.usersList.find(x => x.MaNhanVien === tr.dataset.id);
        if (user) this.openEditModal(user);
      });
    });
  },

  /**
   * Combobox gõ tìm kiếm cho trường Quản lý trực tiếp (cho phép để trống)
   */
  initManagerCombo({ wrapperId, hiddenInputId, excludeId = '', initialValue = '' }) {
    const wrapper = document.getElementById(wrapperId);
    if (!wrapper) return;

    const items = this.usersList
      .filter(u => u.MaNhanVien !== excludeId)
      .map(u => ({
        value: u.MaNhanVien,
        label: `${u.HoTenNhanVien} (${u.MaNhanVien})`,
        sub: `${u.Email}${u.TrangThaiHoatDong !== 'Đang hoạt động' ? ' • ' + u.TrangThaiHoatDong : ''}`
      }));

    const selected = items.find(i => i.value === initialValue);
    wrapper.innerHTML = `
      <input type="text" class="combo-input" value="${selected ? Utils.escapeHTML(selected.label) : ''}" placeholder="Gõ tên hoặc mã NV quản lý (không bắt buộc)..." autocomplete="off" />
      <input type="hidden" id="${hiddenInputId}" value="${selected ? Utils.escapeHTML(selected.value) : ''}" />
      <i class="fa-solid fa-chevron-down combo-chevron"></i>
      <div class="combo-dropdown hidden"></div>
    `;

    const textInput = wrapper.querySelector('.combo-input');
    const hiddenInput = wrapper.querySelector(`#${hiddenInputId}`);
    const dropdown = wrapper.querySelector('.combo-dropdown');

    const renderOptions = (query = '') => {
      const q = this.normalizeText(query);
      const matched = items.filter(it =>
        !q || this.normalizeText(it.label).includes(q) || this.normalizeText(it.sub).includes(q)
      );

      let html = `
        <div class="combo-option ${!hiddenInput.value ? 'selected' : ''}" data-value="" data-label="">
          <div class="combo-opt-label" style="color:#64748b;font-weight:500;">— Không có quản lý trực tiếp —</div>
        </div>
      `;

      if (!matched.length) {
        html += `<div class="combo-empty">Không tìm thấy nhân viên phù hợp</div>`;
      } else {
        html += matched.map(it => `
          <div class="combo-option ${it.value === hiddenInput.value ? 'selected' : ''}" data-value="${Utils.escapeHTML(it.value)}" data-label="${Utils.escapeHTML(it.label)}">
            <div class="combo-opt-label">${Utils.escapeHTML(it.label)}</div>
            <div class="combo-opt-sub">${Utils.escapeHTML(it.sub)}</div>
          </div>
        `).join('');
      }

      dropdown.innerHTML = html;
      dropdown.querySelectorAll('.combo-option').forEach(opt => {
        opt.addEventListener('mousedown', (e) => {
          e.preventDefault();
          hiddenInput.value = opt.dataset.value;
          textInput.value = opt.dataset.label;
          dropdown.classList.add('hidden');
          wrapper.classList.remove('open');
        });
      });
    };

    textInput.addEventListener('focus', () => {
      renderOptions('');
      dropdown.classList.remove('hidden');
      wrapper.classList.add('open');
    });

    textInput.addEventListener('input', () => {
      if (!textInput.value.trim()) {
        hiddenInput.value = '';
      } else {
        const exact = items.find(it => this.normalizeText(it.label) === this.normalizeText(textInput.value));
        hiddenInput.value = exact ? exact.value : '';
      }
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

  /* ==================== MODAL CHI TIẾT & SỬA ==================== */
  openEditModal(user) {
    this.pendingAvatarBase64 = '';
    this.removeAvatarFlag = false;

    document.getElementById('modal-user-title').textContent = `Chi tiết tài khoản - ${user.MaNhanVien}`;
    const body = document.getElementById('modal-user-body');

    let statusActionBtn = '';
    if (user.TrangThaiHoatDong === 'Đang hoạt động') {
      statusActionBtn = `<button type="button" class="btn btn-danger" id="btn-change-status" data-action="deactivate" data-next="Ngừng hoạt động"><i class="fa-solid fa-ban"></i> Ngừng hoạt động</button>`;
    } else if (user.TrangThaiHoatDong === 'Tạm khoá') {
      statusActionBtn = `<button type="button" class="btn btn-success" id="btn-change-status" data-action="unlock" data-next="Đang hoạt động"><i class="fa-solid fa-lock-open"></i> Mở khoá</button>`;
    } else if (user.TrangThaiHoatDong === 'Ngừng hoạt động') {
      statusActionBtn = `<button type="button" class="btn btn-success" id="btn-change-status" data-action="activate" data-next="Đang hoạt động"><i class="fa-solid fa-circle-check"></i> Kích hoạt lại</button>`;
    }

    const avatarInner = user.HinhAnhDaiDien
      ? `<img src="${Utils.escapeHTML(user.HinhAnhDaiDien)}" alt="avatar" />`
      : `<i class="fa-solid fa-user"></i>`;

    const wrongCount = Number(user.SoLanDangNhapSai) || 0;
    const resetWrongBtn = wrongCount > 0
      ? `<button type="button" id="btn-reset-wrong-login" class="btn btn-warning" style="white-space:nowrap;"><i class="fa-solid fa-rotate-left"></i> Reset đăng nhập</button>`
      : '';

    const pq = user.PhanQuyen || {};

    body.innerHTML = `
      <div class="status-bar-box">
        <div>
          <span style="font-size:12px;color:#64748b;display:block;">Trạng thái hoạt động</span>
          ${this.renderStatusBadge(user.TrangThaiHoatDong)}
        </div>
        ${statusActionBtn}
      </div>

      <form id="form-edit-user">
        <div class="avatar-editor">
          <div class="avatar-preview-lg" id="avatar-preview-box">${avatarInner}</div>
          <div>
            <label class="btn btn-outline" style="cursor:pointer;">
              <i class="fa-solid fa-camera"></i> Tải ảnh mới & Cắt ảnh
              <input type="file" id="input-avatar-file" accept="image/*" hidden />
            </label>
            ${user.HinhAnhDaiDien ? `<button type="button" id="btn-remove-avatar" class="btn btn-secondary" style="margin-left:6px;">Xoá ảnh</button>` : ''}
            <p style="font-size:12px;color:#64748b;margin-top:6px;">Khi tải ảnh mới, ảnh cũ sẽ tự động bị xoá khỏi hệ thống.</p>
          </div>
        </div>

        <div class="form-grid-2">
          <div class="form-group">
            <label>Mã nhân viên</label>
            <input type="text" value="${Utils.escapeHTML(user.MaNhanVien)}" disabled />
          </div>
          <div class="form-group">
            <label>Họ và tên <span class="required">*</span></label>
            <input type="text" id="edit-hoten" value="${Utils.escapeHTML(user.HoTenNhanVien)}" required />
          </div>
          <div class="form-group">
            <label>Giới tính <span class="required">*</span></label>
            <select id="edit-gioitinh" required>
              <option value="Nam" ${user.GioiTinh === 'Nam' ? 'selected' : ''}>Nam</option>
              <option value="Nữ" ${user.GioiTinh === 'Nữ' ? 'selected' : ''}>Nữ</option>
            </select>
          </div>
          <div class="form-group">
            <label>Ngày sinh <span class="required">*</span></label>
            <input type="date" id="edit-ngaysinh" value="${Utils.vnDateToISO(user.NgaySinh)}" required />
          </div>
          <div class="form-group">
            <label>Email <span class="required">*</span></label>
            <input type="email" id="edit-email" value="${Utils.escapeHTML(user.Email)}" required />
          </div>
          <div class="form-group">
            <label>Quản lý trực tiếp</label>
            <div class="combo-wrapper" id="combo-edit-manager"></div>
          </div>
          <div class="form-group">
            <label>Đăng nhập lần cuối</label>
            <input type="text" value="${Utils.escapeHTML(user.DangNhapLanCuoi || 'Chưa có')}" disabled />
          </div>
          <div class="form-group">
            <label>Số lần đăng nhập sai</label>
            <div class="password-gen-row">
              <input type="text" id="edit-wrong-login-count" value="${wrongCount}" disabled />
              ${resetWrongBtn}
            </div>
          </div>
          <div class="form-group" style="grid-column: 1 / -1;">
            <label>Mã đổi mật khẩu</label>
            <input type="text" value="${Utils.escapeHTML(user.MaDoiMatKhau || 'Không có')}" disabled />
          </div>
        </div>

        <div class="form-group">
          <label>Phân quyền truy cập</label>
          <div class="perm-box">
            <label class="perm-item"><input type="checkbox" id="perm-nv" ${pq.NhomQuyen_CapNhanVien ? 'checked' : ''} /> Cấp Nhân viên</label>
            <label class="perm-item"><input type="checkbox" id="perm-ql" ${pq.NhomQuyen_CapQuanLy ? 'checked' : ''} /> Cấp Quản lý</label>
            <label class="perm-item"><input type="checkbox" id="perm-ad" ${pq.NhomQuyen_CapAdmin ? 'checked' : ''} /> Cấp Admin</label>
          </div>
        </div>

        <div class="form-group">
          <label>Phân quyền phân hệ</label>
          <div class="perm-box">
            <label class="perm-item"><input type="checkbox" id="perm-ph-duan" ${pq.PhanHe_DuAn ? 'checked' : ''} /> Phân hệ Dự án</label>
            <label class="perm-item"><input type="checkbox" id="perm-ph-ketoan" ${pq.PhanHe_KeToan ? 'checked' : ''} /> Phân hệ Kế toán</label>
            <label class="perm-item"><input type="checkbox" id="perm-ph-nhansu" ${pq.PhanHe_NhanSu ? 'checked' : ''} /> Phân hệ Nhân sự</label>
            <label class="perm-item"><input type="checkbox" id="perm-ph-hanhchinh" ${pq.PhanHe_HanhChinh ? 'checked' : ''} /> Phân hệ Hành chính</label>
          </div>
        </div>

        <div class="modal-actions">
          <button type="button" class="btn btn-secondary close-modal" data-target="modal-user-detail">Đóng</button>
          <button type="submit" class="btn btn-primary"><i class="fa-solid fa-floppy-disk"></i> Lưu thay đổi</button>
        </div>
      </form>
    `;

    this.initManagerCombo({
      wrapperId: 'combo-edit-manager',
      hiddenInputId: 'edit-manager-id',
      excludeId: user.MaNhanVien,
      initialValue: user.MaNhanVien_QuanLyTrucTiep || ''
    });

    this.bindAvatarInput();
    this.bindModalCloseButtons();

    const btnResetWrong = document.getElementById('btn-reset-wrong-login');
    if (btnResetWrong) {
      btnResetWrong.addEventListener('click', async () => {
        const ok = await Utils.confirm({
          title: 'Reset số lần đăng nhập sai',
          message: `Bạn có chắc chắn muốn đặt lại số lần đăng nhập sai của tài khoản ${user.MaNhanVien} (${user.HoTenNhanVien}) về 0?`,
          confirmText: 'Reset về 0',
          cancelText: 'Huỷ bỏ',
          type: 'warning'
        });
        if (!ok) return;

        const res = await API.call('resetWrongLogin', {
          MaNhanVien: user.MaNhanVien
        }, { overlay: true, loadingText: 'Đang reset số lần đăng nhập sai...' });

        if (res && res.success) {
          Utils.showToast(res.message, 'success');
          document.getElementById('edit-wrong-login-count').value = '0';
          btnResetWrong.remove();
          await this.loadUsers(true);
        } else if (res) {
          Utils.showToast(res.message, 'error');
        }
      });
    }

    const btnStatus = document.getElementById('btn-change-status');
    if (btnStatus) {
      btnStatus.addEventListener('click', async () => {
        const actionType = btnStatus.dataset.action;
        const nextStatus = btnStatus.dataset.next;

        let confirmConfig = {
          title: 'Thay đổi trạng thái tài khoản',
          message: `Xác nhận chuyển trạng thái tài khoản ${user.MaNhanVien} sang "${nextStatus}"?`,
          confirmText: 'Xác nhận',
          type: 'primary'
        };

        if (actionType === 'unlock') {
          confirmConfig = {
            title: 'Mở khoá tài khoản',
            message: `Tài khoản ${user.MaNhanVien} (${user.HoTenNhanVien}) sẽ được chuyển sang "Đang hoạt động" và tự động reset số lần đăng nhập sai về 0.`,
            confirmText: 'Mở khoá ngay',
            cancelText: 'Huỷ bỏ',
            type: 'success'
          };
        } else if (actionType === 'deactivate') {
          confirmConfig = {
            title: 'Ngừng hoạt động tài khoản',
            message: `Tài khoản ${user.MaNhanVien} (${user.HoTenNhanVien}) sẽ không thể đăng nhập hệ thống sau khi ngừng hoạt động.`,
            confirmText: 'Ngừng hoạt động',
            cancelText: 'Huỷ bỏ',
            type: 'danger'
          };
        } else if (actionType === 'activate') {
          confirmConfig = {
            title: 'Kích hoạt lại tài khoản',
            message: `Chuyển trạng thái tài khoản ${user.MaNhanVien} (${user.HoTenNhanVien}) sang "Đang hoạt động"?`,
            confirmText: 'Kích hoạt',
            cancelText: 'Huỷ bỏ',
            type: 'success'
          };
        }

        const ok = await Utils.confirm(confirmConfig);
        if (!ok) return;

        const res = await API.call('updateUserStatus', {
          MaNhanVien: user.MaNhanVien,
          newStatus: nextStatus
        }, { overlay: true, loadingText: 'Đang cập nhật trạng thái tài khoản...' });

        if (res && res.success) {
          Utils.showToast(res.message, 'success');
          document.getElementById('modal-user-detail').classList.add('hidden');
          DashboardModule.clearCache();
          await this.loadUsers(true);
        } else if (res) {
          Utils.showToast(res.message, 'error');
        }
      });
    }

    document.getElementById('form-edit-user').addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = document.getElementById('edit-email').value.trim();
      if (!Utils.validateEmail(email)) {
        return Utils.showToast('Email không đúng định dạng.', 'error');
      }

      const payload = {
        MaNhanVien: user.MaNhanVien,
        MaNhanVien_QuanLyTrucTiep: document.getElementById('edit-manager-id').value,
        HoTenNhanVien: document.getElementById('edit-hoten').value.trim(),
        GioiTinh: document.getElementById('edit-gioitinh').value,
        NgaySinh: Utils.isoToVNDate(document.getElementById('edit-ngaysinh').value),
        Email: email,
        avatarBase64: this.pendingAvatarBase64,
        removeAvatar: this.removeAvatarFlag,
        PhanQuyen: {
          NhomQuyen_CapNhanVien: document.getElementById('perm-nv').checked,
          NhomQuyen_CapQuanLy: document.getElementById('perm-ql').checked,
          NhomQuyen_CapAdmin: document.getElementById('perm-ad').checked,
          PhanHe_DuAn: document.getElementById('perm-ph-duan').checked,
          PhanHe_KeToan: document.getElementById('perm-ph-ketoan').checked,
          PhanHe_NhanSu: document.getElementById('perm-ph-nhansu').checked,
          PhanHe_HanhChinh: document.getElementById('perm-ph-hanhchinh').checked
        }
      };

      const res = await API.call('updateUser', payload, { overlay: true, loadingText: 'Đang lưu thông tin tài khoản...' });
      if (res && res.success) {
        Utils.showToast(res.message, 'success');
        document.getElementById('modal-user-detail').classList.add('hidden');
        await this.loadUsers(true);
      } else if (res) {
        Utils.showToast(res.message, 'error');
      }
    });

    document.getElementById('modal-user-detail').classList.remove('hidden');
  },

  /* ==================== MODAL TẠO MỚI NHÂN VIÊN ==================== */
  openCreateModal() {
    this.pendingAvatarBase64 = '';
    this.removeAvatarFlag = false;

    document.getElementById('modal-user-title').textContent = 'Tạo mới tài khoản nhân viên';
    const body = document.getElementById('modal-user-body');
    const initialPwd = Utils.generateRandomPassword();

    body.innerHTML = `
      <form id="form-create-user">
        <div class="avatar-editor">
          <div class="avatar-preview-lg" id="avatar-preview-box"><i class="fa-solid fa-user"></i></div>
          <div>
            <label class="btn btn-outline" style="cursor:pointer;">
              <i class="fa-solid fa-camera"></i> Chọn & Cắt ảnh đại diện (Không bắt buộc)
              <input type="file" id="input-avatar-file" accept="image/*" hidden />
            </label>
          </div>
        </div>

        <div class="form-grid-2">
          <div class="form-group">
            <label>Mã nhân viên</label>
            <input type="text" value="Tự động sinh (NVxxxx)" disabled />
          </div>
          <div class="form-group">
            <label>Họ và tên <span class="required">*</span></label>
            <input type="text" id="create-hoten" placeholder="Nguyễn Văn A" required />
          </div>
          <div class="form-group">
            <label>Giới tính <span class="required">*</span></label>
            <select id="create-gioitinh" required>
              <option value="Nam">Nam</option>
              <option value="Nữ">Nữ</option>
            </select>
          </div>
          <div class="form-group">
            <label>Ngày sinh <span class="required">*</span></label>
            <input type="date" id="create-ngaysinh" required />
          </div>
          <div class="form-group">
            <label>Email <span class="required">*</span></label>
            <input type="email" id="create-email" placeholder="nhanvien@msec.vn" required />
          </div>
          <div class="form-group">
            <label>Quản lý trực tiếp</label>
            <div class="combo-wrapper" id="combo-create-manager"></div>
          </div>
          <div class="form-group" style="grid-column: 1 / -1;">
            <label>Mật khẩu khởi tạo (8 ký tự chữ & số) <span class="required">*</span></label>
            <div class="password-gen-row">
              <input type="text" id="create-password" value="${initialPwd}" readonly required />
              <button type="button" id="btn-regen-pwd" class="btn btn-secondary" title="Đổi mật khẩu khác">
                <i class="fa-solid fa-rotate"></i> Đổi
              </button>
            </div>
          </div>
        </div>

        <div class="form-group">
          <label>Phân quyền ban đầu</label>
          <div class="perm-box">
            <label class="perm-item"><input type="checkbox" id="create-perm-nv" checked /> Cấp Nhân viên</label>
            <label class="perm-item"><input type="checkbox" id="create-perm-ql" /> Cấp Quản lý</label>
            <label class="perm-item"><input type="checkbox" id="create-perm-ad" /> Cấp Admin</label>
          </div>
        </div>

        <div class="form-group">
          <label>Phân quyền phân hệ</label>
          <div class="perm-box">
            <label class="perm-item"><input type="checkbox" id="create-perm-ph-duan" /> Phân hệ Dự án</label>
            <label class="perm-item"><input type="checkbox" id="create-perm-ph-ketoan" /> Phân hệ Kế toán</label>
            <label class="perm-item"><input type="checkbox" id="create-perm-ph-nhansu" /> Phân hệ Nhân sự</label>
            <label class="perm-item"><input type="checkbox" id="create-perm-ph-hanhchinh" /> Phân hệ Hành chính</label>
          </div>
        </div>

        <div class="modal-actions">
          <button type="button" class="btn btn-secondary close-modal" data-target="modal-user-detail">Huỷ</button>
          <button type="submit" class="btn btn-primary"><i class="fa-solid fa-user-plus"></i> Tạo tài khoản</button>
        </div>
      </form>
    `;

    this.initManagerCombo({
      wrapperId: 'combo-create-manager',
      hiddenInputId: 'create-manager-id',
      excludeId: '',
      initialValue: ''
    });

    this.bindAvatarInput();
    this.bindModalCloseButtons();

    document.getElementById('btn-regen-pwd').addEventListener('click', () => {
      document.getElementById('create-password').value = Utils.generateRandomPassword();
    });

    document.getElementById('form-create-user').addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = document.getElementById('create-email').value.trim();
      if (!Utils.validateEmail(email)) {
        return Utils.showToast('Email không đúng định dạng.', 'error');
      }

      const confirmed = await Utils.confirm({
        title: 'Xác nhận tạo tài khoản mới',
        message: `Tài khoản sẽ được tạo mới và sẽ gửi thông tin đăng nhập cho ${email}.`,
        confirmText: 'Tạo & Gửi email',
        cancelText: 'Huỷ bỏ',
        type: 'primary'
      });
      if (!confirmed) return;

      const payload = {
        MaNhanVien_QuanLyTrucTiep: document.getElementById('create-manager-id').value,
        HoTenNhanVien: document.getElementById('create-hoten').value.trim(),
        GioiTinh: document.getElementById('create-gioitinh').value,
        NgaySinh: Utils.isoToVNDate(document.getElementById('create-ngaysinh').value),
        Email: email,
        MatKhau: document.getElementById('create-password').value.trim(),
        avatarBase64: this.pendingAvatarBase64,
        PhanQuyen: {
          NhomQuyen_CapNhanVien: document.getElementById('create-perm-nv').checked,
          NhomQuyen_CapQuanLy: document.getElementById('create-perm-ql').checked,
          NhomQuyen_CapAdmin: document.getElementById('create-perm-ad').checked,
          PhanHe_DuAn: document.getElementById('create-perm-ph-duan').checked,
          PhanHe_KeToan: document.getElementById('create-perm-ph-ketoan').checked,
          PhanHe_NhanSu: document.getElementById('create-perm-ph-nhansu').checked,
          PhanHe_HanhChinh: document.getElementById('create-perm-ph-hanhchinh').checked
        }
      };

      const res = await API.call('createUser', payload, {
        overlay: true,
        loadingText: 'Đang tạo tài khoản và gửi email thông báo...'
      });

      if (res && res.success) {
        Utils.showToast(res.message, 'success');
        document.getElementById('modal-user-detail').classList.add('hidden');
        DashboardModule.clearCache();
        await this.loadUsers(true);
      } else if (res) {
        Utils.showToast(res.message, 'error');
      }
    });

    document.getElementById('modal-user-detail').classList.remove('hidden');
  },

  bindAvatarInput() {
    const fileInput = document.getElementById('input-avatar-file');
    const removeBtn = document.getElementById('btn-remove-avatar');

    if (removeBtn) {
      removeBtn.addEventListener('click', () => {
        this.pendingAvatarBase64 = '';
        this.removeAvatarFlag = true;
        document.getElementById('avatar-preview-box').innerHTML = `<i class="fa-solid fa-user"></i>`;
      });
    }

    if (fileInput) {
      fileInput.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (ev) => {
          const img = document.getElementById('cropper-image');
          img.src = ev.target.result;
          document.getElementById('modal-cropper').classList.remove('hidden');

          if (this.cropperInstance) this.cropperInstance.destroy();
          this.cropperInstance = new Cropper(img, {
            aspectRatio: 1,
            viewMode: 1,
            autoCropArea: 0.9
          });
        };
        reader.readAsDataURL(file);
        fileInput.value = '';
      });
    }

    const confirmCropBtn = document.getElementById('btn-confirm-crop');
    confirmCropBtn.onclick = () => {
      if (!this.cropperInstance) return;
      const canvas = this.cropperInstance.getCroppedCanvas({ width: 300, height: 300 });
      this.pendingAvatarBase64 = canvas.toDataURL('image/jpeg', 0.85);
      this.removeAvatarFlag = false;
      document.getElementById('avatar-preview-box').innerHTML = `<img src="${this.pendingAvatarBase64}" alt="avatar" />`;
      document.getElementById('modal-cropper').classList.add('hidden');
      this.cropperInstance.destroy();
      this.cropperInstance = null;
    };
  },

  bindModalCloseButtons() {
    document.querySelectorAll('.close-modal').forEach(btn => {
      btn.onclick = () => {
        const targetId = btn.dataset.target;
        document.getElementById(targetId).classList.add('hidden');
      };
    });
  }
};