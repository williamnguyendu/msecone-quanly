const App = {
  currentPage: null,

  async init() {
    Auth.init();
    Utils.startVietnamClock();
    this.bindNavigation();
    this.bindMobileSidebar();

    const isValidSession = await Auth.verifySessionWithServer();
    if (isValidSession) {
      this.showAuthenticatedApp();
    } else {
      Auth.forceLogoutLocal();
    }
  },

  showAuthenticatedApp() {
    const user = Auth.getCurrentUser();
    document.getElementById('header-username').textContent = user.HoTenNhanVien || 'Quản trị viên';
    const avatarBox = document.getElementById('header-avatar');
    if (user.HinhAnhDaiDien) {
      avatarBox.innerHTML = `<img src="${Utils.escapeHTML(user.HinhAnhDaiDien)}" alt="avatar" />`;
    } else {
      avatarBox.textContent = (user.HoTenNhanVien || 'A').charAt(0).toUpperCase();
    }

    if (typeof DashboardModule !== 'undefined') DashboardModule.clearCache();
    if (typeof UsersModule !== 'undefined') UsersModule.clearCache();
    if (typeof ContractsModule !== 'undefined') ContractsModule.clearCache();
    if (typeof LeaveCategoriesModule !== 'undefined') LeaveCategoriesModule.clearCache();
    if (typeof LeaveQuotasModule !== 'undefined') LeaveQuotasModule.clearCache();
    if (typeof LeaveRequestsModule !== 'undefined') LeaveRequestsModule.clearCache();
    if (typeof FiscalYearsModule !== 'undefined') FiscalYearsModule.clearCache();
    if (typeof ExpenseSettingsModule !== 'undefined') ExpenseSettingsModule.clearCache();
    if (typeof PaymentRequestsModule !== 'undefined') PaymentRequestsModule.clearCache();
    if (typeof EventsModule !== 'undefined') EventsModule.clearCache();
    if (typeof VersionsModule !== 'undefined') VersionsModule.clearCache();

    document.getElementById('login-view').classList.add('hidden');
    document.getElementById('app-view').classList.remove('hidden');

    this.navigate('dashboard');
  },

  bindNavigation() {
    document.querySelectorAll('.nav-item[data-page]').forEach(link => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        const page = link.dataset.page;
        if (page === this.currentPage) {
          this.closeMobileSidebar();
          return;
        }
        this.navigate(page);
        this.closeMobileSidebar();
      });
    });
  },

  navigate(page) {
    this.currentPage = page;

    document.querySelectorAll('.nav-item').forEach(el => {
      el.classList.toggle('active', el.dataset.page === page);
    });

    if (page === 'dashboard') {
      DashboardModule.render();
    } else if (page === 'users') {
      UsersModule.render();
    } else if (page === 'contracts') {
      ContractsModule.render();
    } else if (page === 'leave-categories') {
      LeaveCategoriesModule.render();
    } else if (page === 'leave-quotas') {
      LeaveQuotasModule.render();
    } else if (page === 'leave-requests') {
      LeaveRequestsModule.render();
    } else if (page === 'fiscal-year') {
      FiscalYearsModule.render();
    } else if (page === 'expense-settings') {
      ExpenseSettingsModule.render();
    } else if (page === 'expense-approval') {
      PaymentRequestsModule.render();
    } else if (page === 'events') {
      EventsModule.render();
    } else if (page === 'versions') {
      VersionsModule.render();
    }
  },

  bindMobileSidebar() {
    const sidebar = document.getElementById('sidebar');
    const backdrop = document.getElementById('sidebar-backdrop');
    const open = () => { sidebar.classList.add('open'); backdrop.classList.remove('hidden'); };
    const close = () => { sidebar.classList.remove('open'); backdrop.classList.add('hidden'); };

    document.getElementById('btn-toggle-sidebar').addEventListener('click', open);
    document.getElementById('btn-close-sidebar').addEventListener('click', close);
    backdrop.addEventListener('click', close);
    this.closeMobileSidebar = close;
  }
};

document.addEventListener('DOMContentLoaded', () => App.init());