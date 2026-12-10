const API = {
  _progressTimer: null,

  /**
   * Tạo fingerprint nhẹ của trình duyệt để gắn chặt với session
   */
  getClientFingerprint() {
    const raw = [
      navigator.userAgent,
      navigator.language,
      screen.width + 'x' + screen.height,
      Intl.DateTimeFormat().resolvedOptions().timeZone
    ].join('|');
    let hash = 0;
    for (let i = 0; i < raw.length; i++) {
      hash = ((hash << 5) - hash) + raw.charCodeAt(i);
      hash |= 0;
    }
    return 'FP_' + Math.abs(hash).toString(36);
  },

  showLoading(text = 'Đang xử lý dữ liệu...', useOverlay = false) {
    const bar = document.getElementById('top-progress-bar');
    const fill = document.getElementById('top-progress-fill');
    bar.classList.remove('hidden');
    fill.style.width = '15%';

    clearInterval(this._progressTimer);
    let pct = 15;
    this._progressTimer = setInterval(() => {
      pct = Math.min(pct + Math.random() * 12, 88);
      fill.style.width = pct + '%';
    }, 300);

    if (useOverlay) {
      document.getElementById('loading-text').textContent = text;
      document.getElementById('loading-overlay').classList.remove('hidden');
    }
  },

  hideLoading() {
    clearInterval(this._progressTimer);
    const bar = document.getElementById('top-progress-bar');
    const fill = document.getElementById('top-progress-fill');
    fill.style.width = '100%';
    setTimeout(() => {
      bar.classList.add('hidden');
      fill.style.width = '0%';
    }, 250);
    document.getElementById('loading-overlay').classList.add('hidden');
  },

  /**
   * Gọi Google Apps Script API kèm token & fingerprint
   */
  async call(action, payload = {}, options = { overlay: false, loadingText: 'Đang xử lý...' }) {
    this.showLoading(options.loadingText, options.overlay);
    try {
      const token = sessionStorage.getItem(APP_CONFIG.STORAGE_TOKEN_KEY) || '';
      const fingerprint = this.getClientFingerprint();

      const response = await fetch(APP_CONFIG.GAS_API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action, token, fingerprint, payload })
      });

      const res = await response.json();
      if (!res.success && res.message === 'UNAUTHORIZED') {
        if (action !== 'checkSession') {
          Utils.showToast('Phiên đăng nhập đã hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại.', 'error');
        }
        Auth.forceLogoutLocal();
        return null;
      }
      return res;
    } catch (err) {
      Utils.showToast('Lỗi kết nối máy chủ: ' + err.message, 'error');
      return null;
    } finally {
      this.hideLoading();
    }
  }
};