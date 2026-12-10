const Auth = {
  _idleTimer: null,

  init() {
    document.getElementById('login-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = document.getElementById('login-email').value.trim();
      const password = document.getElementById('login-password').value;

      const res = await API.call('login', { email, password }, {
        overlay: true,
        loadingText: 'Đang xác thực quyền Quản trị viên...'
      });

      if (res && res.success) {
        sessionStorage.setItem(APP_CONFIG.STORAGE_TOKEN_KEY, res.data.token);
        sessionStorage.setItem(APP_CONFIG.STORAGE_USER_KEY, JSON.stringify(res.data.user));
        Utils.showToast('Đăng nhập thành công!', 'success');
        this.startIdleWatcher();
        App.showAuthenticatedApp();
      } else if (res) {
        Utils.showToast(res.message, 'error');
      }
    });

    document.getElementById('btn-logout').addEventListener('click', async () => {
      if (!confirm('Bạn có chắc muốn thoát đăng nhập?')) return;
      await API.call('logout', {}, { overlay: true, loadingText: 'Đang đăng xuất an toàn...' });
      this.forceLogoutLocal();
    });
  },

  /**
   * Kiểm tra session trực tiếp với Google Apps Script khi tải lại trang
   */
  async verifySessionWithServer() {
    const token = sessionStorage.getItem(APP_CONFIG.STORAGE_TOKEN_KEY);
    if (!token) return false;

    const res = await API.call('checkSession', {}, {
      overlay: true,
      loadingText: 'Đang xác thực phiên làm việc...'
    });

    if (res && res.success && res.data && res.data.user) {
      sessionStorage.setItem(APP_CONFIG.STORAGE_USER_KEY, JSON.stringify(res.data.user));
      this.startIdleWatcher();
      return true;
    }
    return false;
  },

  /**
   * Tự động đăng xuất nếu không thao tác trong thời gian quy định (30 phút)
   */
  startIdleWatcher() {
    const resetTimer = () => {
      clearTimeout(this._idleTimer);
      this._idleTimer = setTimeout(async () => {
        if (sessionStorage.getItem(APP_CONFIG.STORAGE_TOKEN_KEY)) {
          Utils.showToast('Tự động đăng xuất do không thao tác trong 30 phút.', 'error');
          await API.call('logout');
          this.forceLogoutLocal();
        }
      }, APP_CONFIG.IDLE_TIMEOUT_MS);
    };

    ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'].forEach(evt => {
      window.addEventListener(evt, resetTimer, { passive: true });
    });
    resetTimer();
  },

  getCurrentUser() {
    try {
      return JSON.parse(sessionStorage.getItem(APP_CONFIG.STORAGE_USER_KEY) || '{}');
    } catch {
      return {};
    }
  },

  forceLogoutLocal() {
    clearTimeout(this._idleTimer);
    sessionStorage.removeItem(APP_CONFIG.STORAGE_TOKEN_KEY);
    sessionStorage.removeItem(APP_CONFIG.STORAGE_USER_KEY);
    document.getElementById('app-view').classList.add('hidden');
    document.getElementById('login-view').classList.remove('hidden');
    document.getElementById('login-password').value = '';
  }
};