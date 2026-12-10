const Utils = {
  showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const icons = {
      success: 'fa-solid fa-circle-check',
      error: 'fa-solid fa-circle-exclamation',
      warning: 'fa-solid fa-triangle-exclamation',
      info: 'fa-solid fa-circle-info'
    };

    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.innerHTML = `
      <i class="${icons[type] || icons.info} toast-icon"></i>
      <span class="toast-text">${this.escapeHTML(message)}</span>
      <button type="button" class="toast-close" aria-label="Đóng"><i class="fa-solid fa-xmark"></i></button>
    `;

    const dismiss = () => {
      if (el.classList.contains('closing')) return;
      el.classList.add('closing');
      setTimeout(() => el.remove(), 220);
    };

    el.querySelector('.toast-close').addEventListener('click', dismiss);
    container.appendChild(el);
    setTimeout(dismiss, 4200);
  },

  confirm({
    title = 'Xác nhận thao tác',
    message = '',
    confirmText = 'Xác nhận',
    cancelText = 'Huỷ bỏ',
    type = 'primary'
  } = {}) {
    return new Promise((resolve) => {
      let modal = document.getElementById('modal-confirm');
      if (!modal) {
        const wrapper = document.createElement('div');
        wrapper.innerHTML = `
          <div id="modal-confirm" class="confirm-overlay hidden" role="dialog" aria-modal="true">
            <div class="confirm-dialog">
              <div id="confirm-icon-wrap" class="confirm-icon-wrap primary">
                <i id="confirm-icon" class="fa-solid fa-circle-question"></i>
              </div>
              <h3 id="confirm-title" class="confirm-title">Xác nhận thao tác</h3>
              <p id="confirm-message" class="confirm-message"></p>
              <div class="confirm-actions">
                <button type="button" id="btn-confirm-cancel" class="btn btn-secondary">Huỷ bỏ</button>
                <button type="button" id="btn-confirm-ok" class="btn btn-primary">Xác nhận</button>
              </div>
            </div>
          </div>
        `;
        document.body.appendChild(wrapper.firstElementChild);
        modal = document.getElementById('modal-confirm');
      }

      const iconWrap = document.getElementById('confirm-icon-wrap');
      const iconEl = document.getElementById('confirm-icon');
      const titleEl = document.getElementById('confirm-title');
      const msgEl = document.getElementById('confirm-message');
      const btnOk = document.getElementById('btn-confirm-ok');
      const btnCancel = document.getElementById('btn-confirm-cancel');

      const iconMap = {
        primary: 'fa-solid fa-circle-question',
        warning: 'fa-solid fa-triangle-exclamation',
        danger: 'fa-solid fa-circle-exclamation',
        success: 'fa-solid fa-circle-check'
      };
      const btnClassMap = {
        primary: 'btn btn-primary',
        warning: 'btn btn-warning',
        danger: 'btn btn-danger',
        success: 'btn btn-success'
      };

      iconWrap.className = `confirm-icon-wrap ${type}`;
      iconEl.className = iconMap[type] || iconMap.primary;
      titleEl.textContent = title;
      msgEl.textContent = message;
      btnOk.textContent = confirmText;
      btnOk.className = btnClassMap[type] || btnClassMap.primary;
      btnCancel.textContent = cancelText;

      const cleanup = (result) => {
        modal.classList.add('hidden');
        btnOk.removeEventListener('click', onOk);
        btnCancel.removeEventListener('click', onCancel);
        modal.removeEventListener('click', onBackdrop);
        document.removeEventListener('keydown', onKeydown);
        resolve(result);
      };

      const onOk = () => cleanup(true);
      const onCancel = () => cleanup(false);
      const onBackdrop = (e) => { if (e.target === modal) cleanup(false); };
      const onKeydown = (e) => { if (e.key === 'Escape') cleanup(false); };

      btnOk.addEventListener('click', onOk);
      btnCancel.addEventListener('click', onCancel);
      modal.addEventListener('click', onBackdrop);
      document.addEventListener('keydown', onKeydown);

      modal.classList.remove('hidden');
      btnOk.focus();
    });
  },

  confirmPassword({
    title = 'Xác nhận mật khẩu',
    message = 'Vui lòng nhập mật khẩu đăng nhập của bạn để xác nhận thao tác này.',
    confirmText = 'Xác nhận xoá',
    cancelText = 'Huỷ bỏ'
  } = {}) {
    return new Promise((resolve) => {
      const overlay = document.createElement('div');
      overlay.className = 'confirm-overlay';
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-modal', 'true');
      overlay.innerHTML = `
        <div class="confirm-dialog">
          <div class="confirm-icon-wrap danger">
            <i class="fa-solid fa-shield-halved"></i>
          </div>
          <h3 class="confirm-title">${this.escapeHTML(title)}</h3>
          <p class="confirm-message" style="margin-bottom:0;">${this.escapeHTML(message)}</p>
          <div class="confirm-pwd-input">
            <input type="password" id="pwd-confirm-field" placeholder="Nhập mật khẩu hiện tại của bạn..." autocomplete="current-password" />
          </div>
          <div class="confirm-actions" style="margin-top:20px;">
            <button type="button" id="pwd-btn-cancel" class="btn btn-secondary">${this.escapeHTML(cancelText)}</button>
            <button type="button" id="pwd-btn-ok" class="btn btn-danger">${this.escapeHTML(confirmText)}</button>
          </div>
        </div>
      `;
      document.body.appendChild(overlay);

      const input = overlay.querySelector('#pwd-confirm-field');
      const btnOk = overlay.querySelector('#pwd-btn-ok');
      const btnCancel = overlay.querySelector('#pwd-btn-cancel');

      const cleanup = (val) => {
        document.removeEventListener('keydown', onKeydown);
        overlay.remove();
        resolve(val);
      };

      const submit = () => {
        const pwd = input.value;
        if (!pwd) {
          this.showToast('Vui lòng nhập mật khẩu xác nhận.', 'warning');
          input.focus();
          return;
        }
        cleanup(pwd);
      };

      const onKeydown = (e) => {
        if (e.key === 'Escape') cleanup(null);
        if (e.key === 'Enter') submit();
      };

      btnOk.addEventListener('click', submit);
      btnCancel.addEventListener('click', () => cleanup(null));
      overlay.addEventListener('click', (e) => { if (e.target === overlay) cleanup(null); });
      document.addEventListener('keydown', onKeydown);

      setTimeout(() => input.focus(), 50);
    });
  },

  startVietnamClock() {
    const update = () => {
      const now = new Date();
      const formatter = new Intl.DateTimeFormat('vi-VN', {
        timeZone: 'Asia/Ho_Chi_Minh',
        day: '2-digit', month: '2-digit', year: 'numeric',
        hour: '2-digit', minute: '2-digit', hour12: false
      });
      const parts = formatter.formatToParts(now).reduce((acc, p) => {
        acc[p.type] = p.value;
        return acc;
      }, {});
      const clockEl = document.getElementById('vn-clock');
      if (clockEl) {
        clockEl.textContent = `${parts.day}/${parts.month}/${parts.year} ${parts.hour}:${parts.minute}`;
      }
    };
    update();
    setInterval(update, 15000);
  },

  vnDateToISO(vnDate) {
    if (!vnDate) return '';
    const m = String(vnDate).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (!m) return '';
    return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  },

  isoToVNDate(isoDate) {
    if (!isoDate) return '';
    const m = String(isoDate).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return isoDate;
    return `${m[3]}/${m[2]}/${m[1]}`;
  },

  generateRandomPassword() {
    const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
    const digits = '23456789';
    const all = letters + digits;
    let pwd = [
      letters[Math.floor(Math.random() * letters.length)],
      digits[Math.floor(Math.random() * digits.length)]
    ];
    for (let i = 0; i < 6; i++) {
      pwd.push(all[Math.floor(Math.random() * all.length)]);
    }
    return pwd.sort(() => Math.random() - 0.5).join('');
  },

  validateEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email).trim());
  },

  escapeHTML(str) {
    return String(str || '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
};